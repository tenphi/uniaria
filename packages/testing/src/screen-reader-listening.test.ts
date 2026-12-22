import { describe, expect, it } from 'vitest';

import { listen } from './screen-reader-listening';
import type { CapturingReader } from './screen-reader-listening';

/** Guidepup's NVDA: it hears only what is said while a capture is open. */
function fakeNvda() {
  let heard: string[] | null = null;
  const reader: CapturingReader = {
    async capture(action) {
      // It stops what NVDA is saying before it records.
      await new Promise((resolve) => setTimeout(resolve, 5));
      const phrases: string[] = (heard = []);
      await action();
      heard = null;
      return { spokenPhrase: phrases.join('. ') };
    },
  };
  return { reader, say: (phrase: string) => heard?.push(phrase) };
}

describe('listen', () => {
  it('hears what NVDA says on its own, from the moment it resolves', async () => {
    const { reader, say } = fakeNvda();
    say('before');
    const listening = await listen('nvda', reader);
    say('Message deleted');
    expect(await listening.stop()).toBe('Message deleted');
    say('after');
    const again = await listen('nvda', reader);
    expect(await again.stop()).toBe('');
  });

  it('rejects when NVDA is gone, rather than wait', async () => {
    const reader: CapturingReader = {
      capture: () => Promise.reject(new Error('NVDA not running')),
    };
    await expect(listen('nvda', reader)).rejects.toThrow('NVDA not running');
  });

  it('asks VoiceOver for its last phrase only when it should be heard', async () => {
    let asked = 0;
    const reader: CapturingReader = {
      async capture(action) {
        await action();
        asked += 1;
        return { spokenPhrase: 'Saved' };
      },
    };
    const listening = await listen('voiceover', reader);
    expect(await listening.stop()).toBeNull();
    expect(asked).toBe(0);
    expect(await listening.stop({ shouldHear: true })).toBe('Saved');
  });
});
