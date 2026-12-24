/**
 * Node-side commands that drive a real screen reader through Guidepup
 * (`@guidepup/guidepup`, an optional peer): VoiceOver on macOS and NVDA on
 * Windows, for the scenarios that need one (design doc, Testing and
 * accessibility: real screen readers, nightly). Register them beside
 * `uniCommands` in a browser project that runs headed, one file at a time,
 * on a machine prepared with `@guidepup/setup` (`setup --ci`, then
 * `install`).
 *
 * Keys go through the operating system, as a user's would, so the browser
 * window has to be in front and the screen reader inside the page: starting
 * does what `@guidepup/playwright` does (MIT), ported because that package
 * needs `@playwright/test`.
 */

import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

import type * as GuidepupModule from '@guidepup/guidepup';
import type {} from '@vitest/browser-playwright';
import type { BrowserCommand, BrowserCommandContext } from 'vitest/node';

import type { ScreenReaderName } from './conformance/scenario';
import {
  askWithoutPauses,
  hearNvda,
  inOrder,
  listenToNvda,
  listenToVoiceOver,
  withoutReport,
} from './screen-reader-listening';
import type {
  Heard,
  Listening,
  SpeakingClient,
  VoiceOverPace,
} from './screen-reader-listening';

type Guidepup = typeof GuidepupModule;
type Reader = Guidepup['voiceOver'] | Guidepup['nvda'];

interface Running {
  readonly name: ScreenReaderName;
  readonly reader: Reader;
  readonly guidepup: Guidepup;
  /** How much of the spoken phrase log `spoken` has returned. */
  read: number;
  /**
   * Log entries `spoken` leaves out: focus reports while discovering, and
   * what listening heard, which it returns itself.
   */
  readonly hidden: Set<number>;
  /** Hearing what it says on its own, until the next key. */
  listening?: Listening | undefined;
  /** What it heard, until `spoken` returns it. */
  heard: Heard[];
  /** When NVDA last reported the focus. */
  reportedAt: number;
}

let running: Running | undefined;

/**
 * A file Guidepup keeps to itself. The package has no `exports`, so its files
 * can be reached; `^0.40.0` keeps to one minor.
 */
const guidepupFile = (path: string): unknown =>
  createRequire(import.meta.url)(`@guidepup/guidepup/lib/${path}`);

/** Everything NVDA has said since it was first started. */
let nvdaPhrases: string[] | undefined;

/** Hooks into the NVDA client Guidepup keeps to itself. */
function phrasesOfNvda(): string[] {
  if (nvdaPhrases) return nvdaPhrases;
  const { NVDAClient } = guidepupFile('windows/NVDA/NVDAClient.js') as {
    NVDAClient: { prototype: SpeakingClient };
  };
  const phrases: string[] = [];
  hearNvda(NVDAClient.prototype, (phrase) => {
    phrases.push(phrase);
    if (!isDiscovering()) return;
    // eslint-disable-next-line no-console
    console.log(
      `[nvda] ${new Date().toISOString()} says ${JSON.stringify(phrase)}`,
    );
  });
  return (nvdaPhrases = phrases);
}

/** Logs more, for writing a new scenario. */
const isDiscovering = () => process.env.UNIARIA_SCREEN_READERS === 'discover';

/**
 * VoiceOver without its hints ("Speak instructions for using the item"),
 * which it speaks a moment after an item and full capture would record:
 * they say how to use VoiceOver, not what the page is.
 */
const VOICEOVER_SETTINGS = {
  settings: { SCRShouldOutputVOInstructions: false },
};

/** Where Guidepup says how long it waits between two questions. */
const VOICEOVER_PACE = 'macOS/VoiceOver/constants.js';

const delay = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Playwright's browsers as macOS knows them, most likely first. */
const MAC_BUNDLE_IDS: Readonly<Record<string, readonly string[]>> = {
  chromium: ['com.google.chrome.for.testing', 'org.chromium.Chromium'],
  firefox: ['org.mozilla.nightlyunofficial', 'org.mozilla.nightly'],
  webkit: ['org.webkit.Playwright'],
};

/** Playwright's browsers as their Windows window titles end. */
const WINDOWS_NAMES: Readonly<Record<string, readonly string[]>> = {
  chromium: ['Google Chrome for Testing', 'Chromium'],
  firefox: ['Nightly', 'Firefox'],
  webkit: ['Playwright'],
};

function browserName(context: BrowserCommandContext): string {
  return context.context.browser()?.browserType().name() ?? 'chromium';
}

function active(): Running {
  if (!running) {
    throw new Error(
      '[@uniaria/testing] No screen reader is running: the screen-reader project starts one for each file.',
    );
  }
  return running;
}

/** Lower case, punctuation as spaces: how window titles are compared. */
const clean = (text: string) =>
  text
    .toLowerCase()
    .replace(/[|¦:;'"`\-‐–—·_()[\]{}\\^~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Brings the browser in front by its bundle id, trying each in turn. */
async function activateMac(ids: readonly string[]): Promise<void> {
  const run = promisify(execFile);
  for (const id of ids) {
    try {
      await run('osascript', ['-e', `tell application id "${id}" to activate`]);
      return;
    } catch {
      // Not this build; try the next id.
    }
  }
  throw new Error(
    `[@uniaria/testing] Could not bring the browser in front (${ids.join(', ')}).`,
  );
}

/**
 * Brings the browser in front and moves VoiceOver into its web content
 * through the item chooser, as `@guidepup/playwright` does.
 */
async function enterPageWithVoiceOver(
  guidepup: Guidepup,
  context: BrowserCommandContext,
): Promise<void> {
  const { voiceOver, MacOSKeyCodes, voiceOverKeyCodeCommands } = guidepup;
  const silence = () =>
    voiceOver.perform({ keyCode: MacOSKeyCodes.Control }, { capture: false });
  await activateMac(MAC_BUNDLE_IDS[browserName(context)] ?? []);
  await silence();
  await context.page.bringToFront();
  // Something the item chooser can find as "web content".
  await context.page.evaluate(() => {
    const marker = document.createElement('input');
    marker.id = '__uniaria_screen_reader_marker__';
    marker.readOnly = true;
    marker.tabIndex = -1;
    marker.setAttribute('aria-label', 'Start');
    marker.style.cssText =
      'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
    document.body.prepend(marker);
  });
  try {
    for (let attempt = 0; ; attempt++) {
      await silence();
      await delay(100);
      await voiceOver.perform(
        { keyCode: MacOSKeyCodes.Escape },
        { capture: false },
      );
      await delay(100);
      await voiceOver.perform(voiceOverKeyCodeCommands.openItemChooser);
      if (
        (await voiceOver.lastSpokenPhrase())
          .toLowerCase()
          .includes('item chooser')
      ) {
        break;
      }
      if (attempt === 10) {
        throw new Error(
          '[@uniaria/testing] VoiceOver did not open its item chooser.',
        );
      }
    }
    let isFound = false;
    for (const character of 'web content') {
      await silence();
      await delay(100);
      await voiceOver.type(character, { capture: 'initial' });
      if (
        (await voiceOver.lastSpokenPhrase())
          .toLowerCase()
          .includes('web content')
      ) {
        isFound = true;
        break;
      }
    }
    if (!isFound) {
      throw new Error(
        '[@uniaria/testing] VoiceOver found no "web content" in its item chooser.',
      );
    }
    await voiceOver.perform(
      { keyCode: MacOSKeyCodes.Enter },
      { capture: false },
    );
    await voiceOver.interact({ capture: false });
    await delay(100);
  } finally {
    await context.page.evaluate(() =>
      document.getElementById('__uniaria_screen_reader_marker__')?.remove(),
    );
  }
}

/**
 * Switches windows until NVDA reports the browser's title, then puts NVDA
 * in browse mode at the top of the page, as `@guidepup/playwright` does.
 */
async function enterPageWithNvda(
  guidepup: Guidepup,
  context: BrowserCommandContext,
): Promise<void> {
  const { nvda, NVDAKeyCodeCommands, WindowsKeyCodes, WindowsModifiers } =
    guidepup;
  const title = clean(await context.page.title());
  const names = (WINDOWS_NAMES[browserName(context)] ?? []).map(clean);
  const isBrowser = (window: string) =>
    (title.length > 0 && window.startsWith(title)) ||
    names.some((name) => window.includes(name));
  await nvda.perform(NVDAKeyCodeCommands.exitFocusMode, { capture: false });
  await delay(100);
  for (let attempt = 0; ; attempt++) {
    await nvda.perform(NVDAKeyCodeCommands.reportTitle);
    if (isBrowser(clean(await nvda.lastSpokenPhrase()))) break;
    if (attempt === 10) {
      throw new Error(
        '[@uniaria/testing] NVDA could not bring the browser in front.',
      );
    }
    await nvda.perform(
      {
        keyCode: [WindowsKeyCodes.Escape],
        modifiers: [WindowsModifiers.Alt],
      },
      { capture: false },
    );
    await delay(500);
  }
  await context.page.bringToFront();
  const body = context.page.locator('body');
  await body.focus();
  await body.click();
  await body.blur();
  // Firefox can leave NVDA on the whole browser after switching windows;
  // moving to a focusable item and toggling the mode twice brings browse
  // mode back (nvaccess/nvda#5758).
  for (const command of [
    NVDAKeyCodeCommands.readNextFocusableItem,
    NVDAKeyCodeCommands.toggleBetweenBrowseAndFocusMode,
    NVDAKeyCodeCommands.toggleBetweenBrowseAndFocusMode,
    NVDAKeyCodeCommands.exitFocusMode,
  ]) {
    await nvda.perform(command, { capture: false });
    await delay(100);
  }
  // Keys go where Chrome's own focus is, which can stay in its toolbar
  // whatever the page focuses; F6 moves it on, back to the page.
  for (let attempt = 0; ; attempt++) {
    await nvda.perform(NVDAKeyCodeCommands.reportCurrentFocus);
    const focus = clean(await nvda.lastSpokenPhrase());
    if (focus.includes('document') || (title && focus.includes(title))) break;
    if (attempt === 6) {
      throw new Error(
        `[@uniaria/testing] NVDA could not move Chrome's focus into the page: ${focus}.`,
      );
    }
    await nvda.press('F6', { capture: false });
    await delay(300);
  }
}

/** How many times `startReader` starts the screen reader before it fails. */
const START_ATTEMPTS = 3;

/**
 * Starts the screen reader, again after a pause when it fails. Guidepup asks
 * VoiceOver to start with an `osascript` it gives 5 seconds, and on the
 * nightly runners that request sometimes times out on both of Guidepup's
 * own attempts, on a file's start as on the next file's (#258).
 */
async function startReader(name: ScreenReaderName, reader: Reader) {
  for (let attempt = 1; ; attempt++) {
    try {
      await reader.start(name === 'voiceover' ? VOICEOVER_SETTINGS : undefined);
      return;
    } catch (error) {
      if (attempt === START_ATTEMPTS) throw error;
      // The nightly log is the record of how often it happens.
      // eslint-disable-next-line no-console
      console.warn(
        `[@uniaria/testing] ${name} did not start (attempt ${attempt} of ${START_ATTEMPTS}), trying again in 10 seconds: ${plainError(error).message}`,
      );
      await delay(10_000);
    }
  }
}

/**
 * Starts the operating system's screen reader and moves it into the page.
 * Returns which one runs; a second call while it runs returns the same.
 */
export const uniScreenReaderStart: BrowserCommand<[]> = async (context) => {
  if (running) return running.name;
  const name: ScreenReaderName | undefined =
    process.platform === 'darwin'
      ? 'voiceover'
      : process.platform === 'win32'
        ? 'nvda'
        : undefined;
  if (!name) {
    throw new Error(
      `[@uniaria/testing] No screen reader to drive on ${process.platform}: VoiceOver needs macOS, NVDA needs Windows.`,
    );
  }
  const guidepup = await import('@guidepup/guidepup');
  const reader = name === 'voiceover' ? guidepup.voiceOver : guidepup.nvda;
  if (name === 'nvda') phrasesOfNvda();
  else askWithoutPauses(guidepupFile(VOICEOVER_PACE) as VoiceOverPace);
  await startReader(name, reader);
  try {
    if (name === 'voiceover') await enterPageWithVoiceOver(guidepup, context);
    else await enterPageWithNvda(guidepup, context);
    await reader.clearSpokenPhraseLog();
  } catch (error) {
    await reader.stop().catch(() => undefined);
    throw error;
  }
  running = {
    name,
    reader,
    guidepup,
    read: 0,
    hidden: new Set(),
    heard: [],
    reportedAt: -Infinity,
  };
  return name;
};

/** Listens from now on, `last` being what the screen reader just said. */
function listen(current: Running, last: string): Listening {
  return current.name === 'nvda'
    ? listenToNvda(phrasesOfNvda())
    : listenToVoiceOver(current.reader, last);
}

/** Keeps what listening heard for `spoken`, which returns it. */
async function hear(current: Running): Promise<void> {
  const { listening, reader, heard, hidden } = current;
  if (!listening) return;
  const from = (await reader.spokenPhraseLog()).length;
  for (const phrase of await listening.heard())
    heard.push({ at: from, phrase });
  // Asking VoiceOver puts its answer in the log as well.
  const { length } = await reader.spokenPhraseLog();
  for (let index = from; index < length; index++) hidden.add(index);
}

/**
 * Stops listening, before a key: what it sets off is in the log. NVDA has
 * said the rest by itself; VoiceOver isn't asked, since that takes a while.
 */
async function stopListening(current: Running): Promise<void> {
  if (current.name === 'nvda') await hear(current);
  current.listening = undefined;
}

/** Stops the screen reader, if one runs. */
export const uniScreenReaderStop: BrowserCommand<[]> = async () => {
  const current = running;
  running = undefined;
  await current?.reader.stop().catch(() => undefined);
};

/**
 * Records what the screen reader is saying now, then forgets everything it
 * has said: the next key's phrases are its own. Shift is the key it presses,
 * which neither screen reader speaks. From here until the next key it
 * listens, for what the page has read out with no key at all.
 */
export const uniScreenReaderSettle: BrowserCommand<[]> = async () => {
  const current = active();
  current.listening = undefined;
  await delay(500);
  await current.reader.press('Shift');
  const last = (await current.reader.spokenPhraseLog()).at(-1) ?? '';
  await current.reader.clearSpokenPhraseLog();
  current.read = 0;
  current.hidden.clear();
  current.heard = [];
  current.listening = listen(current, last);
};

/** NVDA spells the focus out when asked twice within half a second. */
const REPORT_INTERVAL = 700;

/**
 * What the screen reader holds for the element with keyboard focus: NVDA
 * reads it again (NVDA+Tab), VoiceOver gives the text of the item in its
 * cursor, which follows keyboard focus (a key to describe it would turn
 * that tracking off). `spoken` leaves NVDA's report out, not what the page
 * says while NVDA is asked: that is still the last key's.
 */
async function readFocus(current: Running): Promise<string> {
  const { guidepup, listening } = current;
  if (current.name === 'voiceover') {
    await stopListening(current);
    return guidepup.voiceOver.itemText();
  }
  await delay(
    Math.max(0, current.reportedAt + REPORT_INTERVAL - performance.now()),
  );
  const from = (await current.reader.spokenPhraseLog()).length;
  await guidepup.nvda.perform(guidepup.NVDAKeyCodeCommands.reportCurrentFocus);
  current.reportedAt = performance.now();
  const log = await current.reader.spokenPhraseLog();
  for (let index = from; index < log.length; index++) current.hidden.add(index);
  const report = log.slice(from).join(' / ');
  const said = (await listening?.heard()) ?? [];
  for (const phrase of withoutReport(said, report))
    current.heard.push({ at: from, phrase });
  return report;
}

/**
 * With `UNIARIA_SCREEN_READERS=discover`, logs what the screen reader holds
 * for the focused element after each key, to tell a focus that went astray
 * from one it didn't announce.
 */
async function reportFocus(current: Running, after: string): Promise<void> {
  if (!isDiscovering()) return;
  // eslint-disable-next-line no-console
  console.log(
    `[${current.name}] focus after ${after}: ${JSON.stringify(await readFocus(current))}`,
  );
}

/**
 * Full capture, until the screen reader stops speaking. Guidepup's default
 * (`initial`) keeps only the first phrase after a key: NVDA's next command
 * then cuts off the rest, and VoiceOver's is a single look 50 ms after the
 * key. A live region read after the key's own speech (an option count after
 * a typed letter's echo) was lost.
 */
const UNTIL_SILENT = { capture: true } as const;

/**
 * Listens on after a key. NVDA's recording ends a second after its last
 * words, and what a component tells later is still that key's: CommandList
 * tells its highlighted command a second after focus. VoiceOver isn't asked
 * again, since that takes a while.
 */
function listenOn(current: Running): void {
  if (current.name === 'nvda') current.listening = listen(current, '');
}

/**
 * Presses a key through the screen reader, waits until it stops speaking and
 * goes on listening to NVDA.
 */
export const uniScreenReaderPress: BrowserCommand<[key: string]> = async (
  _context,
  key,
) => {
  const current = active();
  await stopListening(current);
  await current.reader.press(key, UNTIL_SILENT);
  listenOn(current);
  await reportFocus(current, key);
};

/**
 * Types text through the screen reader, a key per character, each waiting
 * until it stops speaking.
 */
export const uniScreenReaderType: BrowserCommand<[text: string]> = async (
  _context,
  text,
) => {
  const current = active();
  await stopListening(current);
  await current.reader.type(text, UNTIL_SILENT);
  listenOn(current);
  await reportFocus(current, JSON.stringify(text));
};

/** What the screen reader holds for the element with keyboard focus. */
export const uniScreenReaderReadFocus: BrowserCommand<[]> = () =>
  readFocus(active());

/** Whether the page's focus is where a person types, in the tests' iframe. */
async function isTyping(context: BrowserCommandContext): Promise<boolean> {
  const frame = await context.frame();
  return frame.evaluate(() => {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) {
      element = element.shadowRoot.activeElement;
    }
    if (!(element instanceof HTMLElement)) return false;
    return (
      element.isContentEditable ||
      element.matches(
        'textarea, input:not([type="button"], [type="checkbox"], [type="color"], [type="file"], [type="image"], [type="radio"], [type="range"], [type="reset"], [type="submit"])',
      )
    );
  });
}

/**
 * NVDA's own cursor moves only in browse mode. In a text field it is in focus
 * mode, where its Arrow Down goes to the page and it says "blank". Only from
 * there: in browse mode NVDA hands the Escape to the page, where it would close
 * a dialog. What it says of the mode is no part of what the scenario hears.
 */
async function leaveFocusMode(current: Running): Promise<void> {
  const { nvda, NVDAKeyCodeCommands } = current.guidepup;
  const from = (await nvda.spokenPhraseLog()).length;
  await nvda.perform(NVDAKeyCodeCommands.exitFocusMode);
  const { length } = await nvda.spokenPhraseLog();
  for (let index = from; index < length; index++) current.hidden.add(index);
}

/** Moves the screen reader's cursor to the next item. */
export const uniScreenReaderNext: BrowserCommand<[]> = async (context) => {
  const current = active();
  await stopListening(current);
  if (current.name === 'nvda' && (await isTyping(context))) {
    await leaveFocusMode(current);
  }
  await current.reader.next();
};

/**
 * The phrases spoken since the last call, in order. It goes on listening for
 * more: after `uniScreenReaderSettle` until a key, and with NVDA after a
 * key too.
 */
export const uniScreenReaderSpoken: BrowserCommand<[]> = async () => {
  const current = active();
  await hear(current);
  const log = await current.reader.spokenPhraseLog();
  const from = current.read;
  current.read = log.length;
  return inOrder(log, from, current.hidden, current.heard.splice(0));
};

/**
 * A command's failure as Vitest can send it to the page: a plain `Error`
 * whose message lists the error's causes. Vitest copies each `Error` it
 * meets into a new object, so it never recognizes one it has met before,
 * and an error that leads back to itself is copied until Node runs out of
 * memory. Node's error for a timed-out `execFileSync` holds itself as its
 * `error`, and Guidepup's "VoiceOver cannot be started" has one as its cause
 * when VoiceOver's start request times out: the nightly run crashed instead
 * of reporting it (#258).
 */
export function plainError(error: unknown): Error {
  const messages: string[] = [];
  const seen = new Set<unknown>();
  for (
    let current = error;
    current !== undefined && !seen.has(current);
    current = current instanceof Error ? current.cause : undefined
  ) {
    seen.add(current);
    messages.push(current instanceof Error ? current.message : String(current));
  }
  return new Error(messages.join('\nCaused by: '));
}

function withPlainErrors<Payload extends unknown[]>(
  command: BrowserCommand<Payload>,
): BrowserCommand<Payload> {
  return async (context, ...payload) => {
    try {
      return await command(context, ...payload);
    } catch (error) {
      throw plainError(error);
    }
  };
}

export const screenReaderCommands = {
  uniScreenReaderStart: withPlainErrors(uniScreenReaderStart),
  uniScreenReaderStop: withPlainErrors(uniScreenReaderStop),
  uniScreenReaderSettle: withPlainErrors(uniScreenReaderSettle),
  uniScreenReaderPress: withPlainErrors(uniScreenReaderPress),
  uniScreenReaderType: withPlainErrors(uniScreenReaderType),
  uniScreenReaderNext: withPlainErrors(uniScreenReaderNext),
  uniScreenReaderReadFocus: withPlainErrors(uniScreenReaderReadFocus),
  uniScreenReaderSpoken: withPlainErrors(uniScreenReaderSpoken),
};
