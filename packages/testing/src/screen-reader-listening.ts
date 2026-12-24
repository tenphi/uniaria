/**
 * Hearing what a real screen reader says on its own: a toast read while the
 * user is elsewhere, or a command told a second after focus came in.
 * Guidepup records speech only while one of its commands runs, and with NVDA
 * a key's recording ends one second after the last words, so without this
 * the log misses it.
 *
 * - **NVDA** sends every phrase to Guidepup's client, which emits it whether
 *   it records or not: `hearNvda()` hooks into that. Keeping a recording
 *   open instead loses speech, since opening one presses Control, which
 *   stops what NVDA is saying, and takes over a second each time.
 * - **VoiceOver** only gives its last phrase, whenever asked. It is asked
 *   when a scenario wants to hear it, and may give what it said before.
 *   After a key Guidepup asks it, and `askWithoutPauses()` makes it ask all
 *   the time.
 */

/** What this needs of Guidepup's VoiceOver. */
export interface CapturingReader {
  capture(
    action: () => unknown,
    options: { readonly capture: true },
  ): Promise<{ readonly spokenPhrase: string }>;
}

/** Guidepup's NVDA client, a Node event emitter. */
export interface SpeakingClient {
  emit(type: string | symbol, ...details: unknown[]): boolean;
}

export interface Listening {
  /** What was said since it started, or since the last call. */
  heard(): Promise<readonly string[]>;
}

/**
 * How NVDA reads a web page. In browse mode its own cursor moves through the
 * page; in focus mode, as in a text field, keys go to the page.
 */
export type NvdaMode = 'browse' | 'focus';

/** What NVDA says of its mode, once it is asked for words, not a sound. */
export const nvdaModeOf = (phrase: string): NvdaMode | undefined =>
  /^browse mode$/i.test(phrase.trim())
    ? 'browse'
    : /^focus mode$/i.test(phrase.trim())
      ? 'focus'
      : undefined;

/**
 * Runs `onPhrase` with each phrase NVDA says, for every client made from
 * `prototype` (Guidepup's own `NVDAClient`, which it keeps private).
 * `onMode` has what it says of its mode, which goes no further: a person
 * hears a sound for it.
 */
export function hearNvda(
  prototype: SpeakingClient,
  onPhrase: (phrase: string) => void,
  onMode: (mode: NvdaMode) => void,
): void {
  const { emit } = prototype;
  prototype.emit = function (type, ...details) {
    const [phrase] = details;
    // NVDA also sends pauses and changes of voice, with no text in them.
    if (type === 'speak' && typeof phrase === 'string' && phrase.trim()) {
      const mode = nvdaModeOf(phrase);
      if (mode) {
        onMode(mode);
        return true;
      }
      onPhrase(phrase);
    }
    return emit.call(this, type, ...details);
  };
}

/** What this needs of the constants in Guidepup's VoiceOver folder. */
export interface VoiceOverPace {
  APPROX_WORDS_PER_SECOND: number;
}

/**
 * Makes Guidepup ask VoiceOver for its last phrase all the time after a key,
 * by its own (private) constants. By itself it stops asking for as long as
 * each phrase takes to say, up to a second. But VoiceOver's last phrase is the
 * newest one it was given, not the one it is saying: three came within 220 ms,
 * so the log missed any but the first and the last (#550).
 */
export function askWithoutPauses(pace: VoiceOverPace): void {
  if (typeof pace.APPROX_WORDS_PER_SECOND !== 'number') {
    throw new Error(
      '[@uniaria/testing] Guidepup has no APPROX_WORDS_PER_SECOND any more: look at how its VoiceOverClient.js waits between two questions.',
    );
  }
  pace.APPROX_WORDS_PER_SECOND = Infinity;
}

/** Something listening heard, once the log had `at` entries. */
export interface Heard {
  readonly at: number;
  readonly phrase: string;
}

/**
 * What was said from the log's entry `from` on, in order: Guidepup's log
 * without its `hidden` entries, and what listening heard between them.
 */
export function inOrder(
  log: readonly string[],
  from: number,
  hidden: ReadonlySet<number>,
  heard: readonly Heard[],
): string[] {
  const phrases: string[] = [];
  for (let index = from; index <= log.length; index++) {
    for (const { at, phrase } of heard) if (at === index) phrases.push(phrase);
    const entry = log[index];
    if (entry !== undefined && !hidden.has(index)) phrases.push(entry);
  }
  return phrases;
}

/** The phrases `hearNvda()` adds to `phrases`, from now on. */
export function listenToNvda(phrases: readonly string[]): Listening {
  let from = phrases.length;
  return {
    heard() {
      const heard = phrases.slice(from);
      from = phrases.length;
      return Promise.resolve(heard);
    },
  };
}

/**
 * What NVDA `said` while it was asked for its `report` of the focus, without
 * that report: Guidepup stops what is being said before it asks, which takes
 * over half a second, and records only the first phrase after.
 */
export function withoutReport(
  said: readonly string[],
  report: string,
): string[] {
  const place = said.lastIndexOf(report);
  return said.filter((_, index) => index !== place);
}

/** Asks VoiceOver for its last phrase; `last` is the one it said before. */
export function listenToVoiceOver(
  reader: CapturingReader,
  last: string,
): Listening {
  let before = last;
  return {
    async heard() {
      const { spokenPhrase } = await reader.capture(() => undefined, {
        capture: true,
      });
      if (spokenPhrase === '' || before.endsWith(spokenPhrase)) return [];
      before = spokenPhrase;
      return [spokenPhrase];
    },
  };
}
