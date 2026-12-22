/**
 * Hearing what a real screen reader says on its own, with no key pressed: a
 * toast read while the user is elsewhere. Guidepup records speech only while
 * one of its commands runs, so without this the log stays empty.
 *
 * - **NVDA** sends its speech as it speaks, so a recording has to be open
 *   when it does. It opens once NVDA is silent, since opening one stops
 *   what NVDA is saying, and closing one takes a second of silence.
 * - **VoiceOver** only gives its last phrase, whenever asked. It is asked
 *   when a scenario wants to hear it, and may give what it said before.
 */

import type { ScreenReaderName } from './conformance/scenario';

/** What this needs of Guidepup's screen readers. */
export interface CapturingReader {
  capture(
    action: () => unknown,
    options: { readonly capture: true },
  ): Promise<{ readonly spokenPhrase: string }>;
}

export interface Listening {
  /**
   * Ends it and resolves with what was said. It is in the reader's log too,
   * as the last entry, unless VoiceOver wasn't asked: `null`.
   */
  stop(options?: { readonly shouldHear?: boolean }): Promise<string | null>;
}

const UNTIL_SILENT = { capture: true } as const;

/** Starts listening; resolves once speech is heard. */
export async function listen(
  name: ScreenReaderName,
  reader: CapturingReader,
): Promise<Listening> {
  if (name === 'voiceover') {
    return {
      async stop({ shouldHear = false } = {}) {
        if (!shouldHear) return null;
        const heard = await reader.capture(() => undefined, UNTIL_SILENT);
        return heard.spokenPhrase;
      },
    };
  }
  let end!: () => void;
  const ended = new Promise<void>((resolve) => {
    end = resolve;
  });
  let recording!: Promise<{ readonly spokenPhrase: string }>;
  await new Promise<void>((resolve, reject) => {
    recording = reader.capture(() => {
      resolve();
      return ended;
    }, UNTIL_SILENT);
    // One that fails to open would leave the promise above waiting.
    recording.catch(reject);
  });
  return {
    async stop() {
      end();
      return (await recording).spokenPhrase;
    },
  };
}
