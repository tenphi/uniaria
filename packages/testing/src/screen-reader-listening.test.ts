import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  askWithoutPauses,
  hearNvda,
  inOrder,
  listenToNvda,
  listenToVoiceOver,
  withoutReport,
} from './screen-reader-listening';
import type { VoiceOverPace } from './screen-reader-listening';

describe('hearNvda', () => {
  /** Guidepup's client: it emits what NVDA says from inside the class. */
  function nvda() {
    class Client extends EventEmitter {
      say(phrase: string) {
        this.emit('speak', phrase);
      }
    }
    const phrases: string[] = [];
    const modes: string[] = [];
    hearNvda(
      Client.prototype,
      (phrase) => phrases.push(phrase),
      (mode) => modes.push(mode),
    );
    return { client: new Client(), phrases, modes };
  }

  it('hears every phrase, and Guidepup still gets it', () => {
    const { client, phrases } = nvda();
    const recorded: string[] = [];
    client.on('speak', (phrase: string) => recorded.push(phrase));
    client.say('Saved');
    client.say('');
    client.emit('cancel');
    expect(phrases).toEqual(['Saved']);
    expect(recorded).toEqual(['Saved', '']);
  });

  it('keeps what NVDA says of its mode to itself', () => {
    const { client, phrases, modes } = nvda();
    const recorded: string[] = [];
    client.on('speak', (phrase: string) => recorded.push(phrase));
    client.say('Focus mode');
    client.say('Name, edit, blank');
    client.say('Browse mode  ');
    client.say('Browse mode settings, button');
    expect(modes).toEqual(['focus', 'browse']);
    expect(phrases).toEqual([
      'Name, edit, blank',
      'Browse mode settings, button',
    ]);
    expect(recorded).toEqual(phrases);
  });

  it('gives each phrase once, from the moment it listens', async () => {
    const { client, phrases } = nvda();
    client.say('before');
    const listening = listenToNvda(phrases);
    expect(await listening.heard()).toEqual([]);
    client.say('Message deleted');
    client.say('Undo available, press F8');
    expect(await listening.heard()).toEqual([
      'Message deleted',
      'Undo available, press F8',
    ]);
    expect(await listening.heard()).toEqual([]);
  });
});

describe('withoutReport', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps what the page says while NVDA is asked for the focus', async () => {
    vi.useFakeTimers();
    // Guidepup's own client, with no NVDA behind it: the test speaks.
    const { NVDAClient } = createRequire(import.meta.url)(
      '@guidepup/guidepup/lib/windows/NVDA/NVDAClient.js',
    ) as {
      NVDAClient: new () => EventEmitter & {
        enqueueAndTap(
          action: () => Promise<void>,
          options: { capture: 'initial' },
        ): Promise<{ spokenPhrase: string }>;
      };
    };
    const phrases: string[] = [];
    hearNvda(
      NVDAClient.prototype,
      (phrase) => phrases.push(phrase),
      () => undefined,
    );
    const client = new NVDAClient();
    const says = (phrase: string, ms: number) =>
      setTimeout(() => client.emit('speak', phrase), ms);
    const listening = listenToNvda(phrases);
    const report = client.enqueueAndTap(
      () => {
        says('New file, menu item, focused', 20);
        says('6 commands', 40);
        return Promise.resolve();
      },
      { capture: 'initial' },
    );
    // 10 ms after a key's recording ended, as it was on Windows.
    says('New file, 1 of 6', 10);
    await vi.advanceTimersByTimeAsync(10_000);
    const { spokenPhrase } = await report;
    expect(spokenPhrase).toBe('New file, menu item, focused');
    expect(withoutReport(await listening.heard(), spokenPhrase)).toEqual([
      'New file, 1 of 6',
      '6 commands',
    ]);
  });

  it('leaves out one report, and nothing when there was none', () => {
    expect(withoutReport(['Saved', 'Save', 'Save'], 'Save')).toEqual([
      'Saved',
      'Save',
    ]);
    expect(withoutReport(['Saved'], '')).toEqual(['Saved']);
  });
});

describe('askWithoutPauses', () => {
  const file = (name: string): unknown =>
    createRequire(import.meta.url)(
      `@guidepup/guidepup/lib/macOS/VoiceOver/${name}.js`,
    );

  afterEach(() => {
    vi.useRealTimers();
  });

  it('makes Guidepup’s own client record phrases that follow fast', async () => {
    vi.useFakeTimers();
    // Guidepup's client, with a VoiceOver that gets a phrase every 110 ms, as
    // measured on macOS.
    const said = [
      'Search commands',
      'Change theme, 3 options',
      'Light (1 of 3)',
    ];
    let from = 0;
    const answer = () =>
      Promise.resolve(said[Math.floor((Date.now() - from) / 110)] ?? said[2]!);
    Object.assign(file('lastSpokenPhrase') as object, {
      lastSpokenPhrase: answer,
    });
    Object.assign(file('itemText') as object, { itemText: answer });
    const { VoiceOverClient } = file('VoiceOverClient') as {
      VoiceOverClient: new () => {
        enqueueAndTap(
          action: () => void,
          options: { capture: true },
        ): Promise<{ spokenPhrase: string }>;
      };
    };
    askWithoutPauses(file('constants') as VoiceOverPace);
    const recording = new VoiceOverClient().enqueueAndTap(
      () => {
        from = Date.now();
      },
      { capture: true },
    );
    await vi.advanceTimersByTimeAsync(10_000);
    const { spokenPhrase } = await recording;
    expect(spokenPhrase).toBe(said.join('. '));
  });

  it('says so when Guidepup no longer has what it changes', () => {
    expect(() => askWithoutPauses({} as VoiceOverPace)).toThrow(
      /APPROX_WORDS_PER_SECOND/,
    );
  });
});

describe('inOrder', () => {
  it('puts what was heard after a key between that key and the next', () => {
    const heard = [
      { at: 0, phrase: 'Saved' },
      { at: 1, phrase: 'New file, 1 of 6' },
      { at: 3, phrase: 'Print, 5 of 6' },
    ];
    const log = ['Search commands, edit', 'the focus, asked for', 'New folder'];
    expect(inOrder(log, 0, new Set([1]), heard)).toEqual([
      'Saved',
      'Search commands, edit',
      'New file, 1 of 6',
      'New folder',
      'Print, 5 of 6',
    ]);
  });

  it('leaves out what was given before', () => {
    expect(
      inOrder(['before'], 1, new Set(), [{ at: 1, phrase: 'New file' }]),
    ).toEqual(['New file']);
  });
});

describe('listenToVoiceOver', () => {
  it('leaves out what it said before', async () => {
    let last = 'Field edit text';
    const listening = listenToVoiceOver(
      {
        async capture(action) {
          await action();
          return { spokenPhrase: last };
        },
      },
      'Email. Field edit text',
    );
    expect(await listening.heard()).toEqual([]);
    last = 'Saved';
    expect(await listening.heard()).toEqual(['Saved']);
    expect(await listening.heard()).toEqual([]);
  });
});
