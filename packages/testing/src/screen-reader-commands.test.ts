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
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /**
   * Guidepup with its own client, and a model where NVDA and Chrome would
   * be. `stops` is what F6 goes through, starting where Chrome's focus is.
   */
  function withNvda(focus: string, stops: ('page' | 'tab')[] = ['page']) {
    // As NVDA is: turned to focus mode by hand, it stays there.
    const reader = { mode: 'browse', isForced: false, isSilent: false };
    const window = new EventTarget();
    vi.stubGlobal('window', window);
    const isInPage = () => stops[0] === 'page';
    const change = (mode: 'browse' | 'focus', isForced: boolean) => {
      if (!isInPage() || reader.isSilent) return;
      reader.mode = mode;
      reader.isForced = isForced;
      says(mode === 'browse' ? 'Browse mode' : 'Focus mode');
    };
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
        if (command === NVDAKeyCodeCommands.toggleBetweenBrowseAndFocusMode) {
          const isFocus = reader.mode === 'browse';
          change(isFocus ? 'focus' : 'browse', isFocus);
        }
        if (command === NVDAKeyCodeCommands.exitFocusMode) {
          if (reader.mode === 'focus' && !reader.isForced) {
            change('browse', false);
          }
        }
      }, options as Options),
    );
    const keys = new Map<string, () => void>();
    vi.spyOn(nvda, 'press').mockImplementation((key, options) =>
      run(() => {
        if (key === 'F6' && stops.length > 1) stops.shift();
        if (isInPage()) window.dispatchEvent(new Event('keydown'));
        keys.get(key)?.();
      }, options as Options),
    );
    vi.spyOn(nvda, 'next').mockImplementation((options) =>
      run(() => keys.get('next')?.(), options as Options),
    );
    const nothing = () => Promise.resolve();
    const context = {
      context: { browser: () => null },
      page: {
        title: () => Promise.resolve('UniAria'),
        bringToFront: nothing,
        frames: () => [
          {
            evaluate: (run: (name: string) => unknown, name: string) =>
              Promise.resolve(run(name)),
          },
        ],
        locator: () => ({ focus: nothing, click: nothing, blur: nothing }),
      },
    } as unknown as BrowserCommandContext;
    const soon = async <Result>(result: Promise<Result>) => {
      await vi.advanceTimersByTimeAsync(60_000);
      return result;
    };
    return {
      context,
      reader,
      change,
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

  /** The commands and keys NVDA got, but for Shift, which asks the page. */
  const pressed = () => [
    ...vi.mocked(nvda.perform).mock.calls.map(([command]) => command),
    ...vi
      .mocked(nvda.press)
      .mock.calls.map(([key]) => key)
      .filter((key) => key !== 'Shift'),
  ];

  it('starts in browse mode, with nothing forced', async () => {
    const { context, reader, start } = withNvda('');
    await start();
    expect(reader).toMatchObject({ mode: 'browse', isForced: false });
    expect(pressed()).not.toContain('F6');
    await screenReaderCommands.uniScreenReaderStop(context);
  });

  it('leaves a focus mode that was set by hand, where Escape does nothing', async () => {
    const { context, reader, start } = withNvda('');
    Object.assign(reader, { mode: 'focus', isForced: true });
    await start();
    expect(reader).toMatchObject({ mode: 'browse', isForced: false });
    await screenReaderCommands.uniScreenReaderStop(context);
  });

  // Its name holds the page's title, so what NVDA says of it is no proof.
  it("goes on from the browser's tab into the page", async () => {
    const { context, reader, start } = withNvda('', ['tab', 'tab', 'page']);
    Object.assign(reader, { mode: 'focus', isForced: true });
    await start();
    expect(pressed().filter((key) => key === 'F6')).toHaveLength(2);
    expect(reader).toMatchObject({ mode: 'browse', isForced: false });
    await screenReaderCommands.uniScreenReaderStop(context);
  });

  // Five in a row open Windows' Sticky Keys, which takes the focus.
  it('never presses Shift twice in a row while it looks for the page', async () => {
    const { context, soon } = withNvda('', ['tab']);
    await soon(
      screenReaderCommands.uniScreenReaderStart(context).catch(() => undefined),
    );
    const keys = vi.mocked(nvda.press).mock.calls.map(([key]) => key);
    expect(keys.join(' ')).toMatch(/^(Shift F6 ?)+$/);
  });

  it("fails when the focus stays in the browser's tab", async () => {
    const { context, soon } = withNvda('', ['tab']);
    await expect(
      soon(
        screenReaderCommands.uniScreenReaderStart(context).catch(
          // Caught at once: it rejects while the clock still runs.
          (error: Error) => error.message,
        ),
      ),
    ).resolves.toContain(
      'NVDA could not enter the page in browse mode. Its mode: none said. Its focus: UniAria document.',
    );
  });

  it('fails when NVDA says nothing of its mode', async () => {
    const { context, reader, soon } = withNvda('');
    reader.isSilent = true;
    await expect(
      soon(
        screenReaderCommands
          .uniScreenReaderStart(context)
          .catch((error: Error) => error.message),
      ),
    ).resolves.toContain('Its mode: none said');
  });

  it('moves its cursor out of a text field, and says nothing of the mode', async () => {
    const { context, change, says, keys, soon, start } = withNvda('');
    await start();
    // As NVDA does by itself when a field gets focus.
    change('focus', false);
    await vi.advanceTimersByTimeAsync(100);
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
    const { context, soon, start } = withNvda('');
    await start();
    const performed = vi.mocked(nvda.perform);
    performed.mockClear();
    await soon(screenReaderCommands.uniScreenReaderNext(context));
    expect(performed).not.toHaveBeenCalled();
    await screenReaderCommands.uniScreenReaderStop(context);
  });

  it('says so when its cursor cannot move', async () => {
    const { context, change, soon, start } = withNvda('');
    await start();
    change('focus', true);
    await vi.advanceTimersByTimeAsync(100);
    await expect(
      soon(
        screenReaderCommands
          .uniScreenReaderNext(context)
          .catch((error: Error) => error.message),
      ),
    ).resolves.toContain('NVDA stays in focus mode');
    await screenReaderCommands.uniScreenReaderStop(context);
  });
});
