import type { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

import { nvda, NVDAKeyCodeCommands } from '@guidepup/guidepup';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BrowserCommandContext } from 'vitest/node';

import { plainError, screenReaderCommands } from './screen-reader-commands';

/** What Node throws for a timed-out `execFileSync`: it holds itself. */
function timedOut(): Error {
  const error = new Error('spawnSync /usr/bin/osascript ETIMEDOUT');
  return Object.assign(error, { code: 'ETIMEDOUT', error });
}

describe('plainError', () => {
  it('lists the causes in a plain error that holds nothing else', () => {
    const error = plainError(
      new Error('VoiceOver cannot be started', {
        cause: new Error('VoiceOver cannot be started', { cause: timedOut() }),
      }),
    );
    expect(error.message).toBe(
      'VoiceOver cannot be started\n' +
        'Caused by: VoiceOver cannot be started\n' +
        'Caused by: spawnSync /usr/bin/osascript ETIMEDOUT',
    );
    expect(error.cause).toBeUndefined();
    expect(Object.getOwnPropertyNames(error).sort()).toEqual([
      'message',
      'stack',
    ]);
  });

  it('stops at a cause met before', () => {
    const first = new Error('first');
    const second = new Error('second', { cause: first });
    first.cause = second;
    expect(plainError(first).message).toBe('first\nCaused by: second');
  });

  it('takes a thrown value that is not an error', () => {
    expect(plainError('gone').message).toBe('gone');
  });
});

describe('screenReaderCommands', () => {
  it('reject with plain errors', async () => {
    const context = {} as BrowserCommandContext;
    await expect(
      screenReaderCommands.uniScreenReaderSettle(context),
    ).rejects.toThrow('No screen reader is running');
  });
});

describe('with NVDA', () => {
  const { platform } = process;

  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: platform });
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  /** Guidepup with its own client, and a script where NVDA would be. */
  function withNvda(focus: string, isTyping = false) {
    Object.defineProperty(process, 'platform', { value: 'win32' });
    vi.useFakeTimers();
    interface Options {
      capture?: boolean | 'initial';
    }
    const { NVDAClient } = createRequire(import.meta.url)(
      '@guidepup/guidepup/lib/windows/NVDA/NVDAClient.js',
    ) as {
      NVDAClient: new () => EventEmitter & {
        enqueueAndTap(
          action: () => Promise<void>,
          options: Options,
        ): Promise<unknown>;
        spokenPhraseLog(): Promise<string[]>;
        clearSpokenPhraseLog(): Promise<void>;
      };
    };
    const client = new NVDAClient();
    const says = (phrase: string, ms = 20) =>
      void setTimeout(() => client.emit('speak', phrase), ms);
    const answers = new Map<unknown, string>([
      [NVDAKeyCodeCommands.reportTitle, 'UniAria'],
      [NVDAKeyCodeCommands.reportCurrentFocus, 'UniAria document'],
    ]);
    const run = async (action: () => void, options: Options = {}) => {
      await client.enqueueAndTap(() => Promise.resolve(action()), {
        capture: 'initial',
        ...options,
      });
    };
    vi.spyOn(nvda, 'start').mockResolvedValue();
    vi.spyOn(nvda, 'stop').mockResolvedValue();
    vi.spyOn(nvda, 'spokenPhraseLog').mockImplementation(() =>
      client.spokenPhraseLog(),
    );
    vi.spyOn(nvda, 'clearSpokenPhraseLog').mockImplementation(() =>
      client.clearSpokenPhraseLog(),
    );
    vi.spyOn(nvda, 'lastSpokenPhrase').mockImplementation(
      async () => (await client.spokenPhraseLog()).at(-1) ?? '',
    );
    vi.spyOn(nvda, 'perform').mockImplementation((command, options) =>
      run(() => {
        const answer = answers.get(command);
        if (answer) says(answer);
      }, options as Options),
    );
    const keys = new Map<string, () => void>();
    vi.spyOn(nvda, 'press').mockImplementation((key, options) =>
      run(() => keys.get(key)?.(), options as Options),
    );
    vi.spyOn(nvda, 'next').mockImplementation((options) =>
      run(() => keys.get('next')?.(), options as Options),
    );
    const nothing = () => Promise.resolve();
    const context = {
      frame: () => Promise.resolve({ evaluate: async () => isTyping }),
      context: { browser: () => null },
      page: {
        title: () => Promise.resolve('UniAria'),
        bringToFront: nothing,
        locator: () => ({ focus: nothing, click: nothing, blur: nothing }),
      },
    } as unknown as BrowserCommandContext;
    const soon = async <Result>(result: Promise<Result>) => {
      await vi.advanceTimersByTimeAsync(60_000);
      return result;
    };
    return {
      context,
      answers,
      says,
      keys,
      soon,
      async start() {
        await soon(screenReaderCommands.uniScreenReaderStart(context));
        await soon(screenReaderCommands.uniScreenReaderSettle(context));
        answers.set(NVDAKeyCodeCommands.reportCurrentFocus, focus);
      },
    };
  }

  it('misses nothing where the recording of a key ends', async () => {
    const { context, says, keys, soon, start } = withNvda('');
    await start();
    // The recording ends 1000 ms after the first words: around that moment.
    for (const ms of [1019, 1020, 1021]) {
      keys.set('Tab', () => {
        says('Search commands, edit');
        says('New file, 1 of 6', ms);
      });
      await soon(screenReaderCommands.uniScreenReaderPress(context, 'Tab'));
      const spoken = (await soon(
        screenReaderCommands.uniScreenReaderSpoken(context),
      )) as string[];
      expect(spoken.join('. '), `${ms} ms`).toBe(
        'Search commands, edit. New file, 1 of 6',
      );
    }
    await screenReaderCommands.uniScreenReaderStop(context);
  });

  it('hears what the page says while NVDA is asked for the focus', async () => {
    const { context, says, keys, soon, start } = withNvda(
      'New file, menu item, focused',
    );
    await start();
    keys.set('Tab', () => {
      says('Search commands, edit');
      // 10 ms after the key's recording has ended.
      says('New file, 1 of 6', 1030);
    });
    const focus = await soon(
      screenReaderCommands
        .uniScreenReaderPress(context, 'Tab')
        .then(() => screenReaderCommands.uniScreenReaderReadFocus(context)),
    );
    expect(focus).toBe('New file, menu item, focused');
    expect(
      await soon(screenReaderCommands.uniScreenReaderSpoken(context)),
    ).toEqual(['Search commands, edit', 'New file, 1 of 6']);
    // It goes on listening after the report.
    says('6 commands');
    await vi.advanceTimersByTimeAsync(100);
    expect(
      await soon(screenReaderCommands.uniScreenReaderSpoken(context)),
    ).toEqual(['6 commands']);
    await screenReaderCommands.uniScreenReaderStop(context);
  });

  it('moves its cursor out of a text field, and says nothing of the mode', async () => {
    const { context, answers, says, keys, soon, start } = withNvda('', true);
    await start();
    answers.set(NVDAKeyCodeCommands.exitFocusMode, 'Browse mode');
    keys.set('next', () => says('Storage, progress bar, 37 percent'));
    const performed = vi.mocked(nvda.perform);
    performed.mockClear();
    await soon(screenReaderCommands.uniScreenReaderNext(context));
    expect(performed.mock.calls.map(([command]) => command)).toEqual([
      NVDAKeyCodeCommands.exitFocusMode,
    ]);
    expect(
      await soon(screenReaderCommands.uniScreenReaderSpoken(context)),
    ).toEqual(['Storage, progress bar, 37 percent']);
    await screenReaderCommands.uniScreenReaderStop(context);
  });

  it('presses no Escape where it can move already', async () => {
    const { context, soon, start } = withNvda('', false);
    await start();
    const performed = vi.mocked(nvda.perform);
    performed.mockClear();
    await soon(screenReaderCommands.uniScreenReaderNext(context));
    expect(performed).not.toHaveBeenCalled();
    await screenReaderCommands.uniScreenReaderStop(context);
  });
});
