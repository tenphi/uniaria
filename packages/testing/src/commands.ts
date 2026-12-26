/**
 * Node-side Playwright commands behind the conformance input helpers. Vitest's
 * `userEvent` cannot hold a mouse button while the pointer moves, which press
 * scenarios need (press, leave, come back), so these drive Playwright's mouse
 * and keyboard directly. Register them in the browser test project:
 * `browser: { commands: uniCommands }`.
 *
 * Targets arrive as CSS selectors because elements cannot cross from the
 * browser to Node. Coordinates come from the test frame's locator, so they
 * account for the iframe Vitest runs tests in.
 *
 * `screenReaderCommands` drive the machine's real screen reader through
 * Guidepup, for a project that runs scenarios with `screenReader: true`:
 * `commands: { ...uniCommands, ...screenReaderCommands }`.
 */

import type {} from '@vitest/browser-playwright';
import type { BrowserCommand, BrowserCommandContext } from 'vitest/node';

type MouseButton = 'left' | 'right' | 'middle';

/** How far below a target `moveOutside` puts the pointer. */
const OUTSIDE_OFFSET = 24;

/**
 * The target's box, scrolled into view only when a person couldn't press it
 * where it is: its centre is off screen or covered. Playwright's own check
 * also scrolls a target that is only partly shown, such as a tab cut short
 * by a list that scrolls, which a person presses where it is.
 */
async function boxOf(context: BrowserCommandContext, selector: string) {
  const locator = (await context.frame()).locator(selector);
  const isPressable = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const hit = element.ownerDocument.elementFromPoint(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
    );
    return hit !== null && element.contains(hit);
  });
  if (!isPressable) await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Conformance input: "${selector}" has no box.`);
  return box;
}

export const uniPointerDown: BrowserCommand<
  [selector: string, button: MouseButton]
> = async (context, selector, button) => {
  const box = await boxOf(context, selector);
  await context.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await context.page.mouse.down({ button });
};

/**
 * Moves to the target's centre, presses a button and releases it, all in one
 * command. Two commands, `uniPointerDown` then `uniPointerUp`, put a round
 * trip through the test page between the press and the release, and on a
 * loaded runner that gap can last long enough to count as a hold, so a
 * stepper repeats (#443). Both go to the browser before either is handled,
 * as Playwright's own `mouse.click()` sends them: a release sent after the
 * press waits for a page that is slow to handle it. Playwright's Firefox
 * takes them one at a time anyway, so a page that needs 400 ms for a press
 * still repeats there.
 */
export const uniPointerClick: BrowserCommand<
  [selector: string, button: MouseButton]
> = async (context, selector, button) => {
  const box = await boxOf(context, selector);
  const { mouse } = context.page;
  await mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await Promise.all([mouse.down({ button }), mouse.up({ button })]);
};

export const uniPointerMove: BrowserCommand<
  [selector: string, where: 'center' | 'outside']
> = async (context, selector, where) => {
  const box = await boxOf(context, selector);
  const y =
    where === 'center'
      ? box.y + box.height / 2
      : box.y + box.height + OUTSIDE_OFFSET;
  await context.page.mouse.move(box.x + box.width / 2, y, { steps: 2 });
};

export const uniPointerUp: BrowserCommand<[button: MouseButton]> = async (
  context,
  button,
) => {
  await context.page.mouse.up({ button });
};

/**
 * Moves the pointer to the page's corner, where nothing rests. The page
 * keeps it where the scenario or the test file before left it, and what
 * opens there counts as hovered.
 */
export const uniPointerReset: BrowserCommand<[]> = async (context) => {
  await context.page.mouse.move(0, 0);
};

/** Turns the wheel wherever the pointer is. */
export const uniWheel: BrowserCommand<
  [deltaX: number, deltaY: number]
> = async (context, deltaX, deltaY) => {
  await context.page.mouse.wheel(deltaX, deltaY);
};

export const uniKeyDown: BrowserCommand<[key: string]> = async (
  context,
  key,
) => {
  await context.page.keyboard.down(key);
};

export const uniKeyUp: BrowserCommand<[key: string]> = async (context, key) => {
  await context.page.keyboard.up(key);
};

/**
 * Presses and releases keys one after another, all in one command: with a
 * round trip through the test page between two letters, a loaded runner can
 * take longer than the second that joins them in a typeahead.
 */
export const uniKeyPress: BrowserCommand<[keys: readonly string[]]> = async (
  context,
  keys,
) => {
  const { keyboard } = context.page;
  for (const key of keys) {
    await keyboard.down(key);
    await keyboard.up(key);
  }
};

type TouchPhase = 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel';

type CDPSession = Awaited<
  ReturnType<BrowserCommandContext['context']['newCDPSession']>
>;

/** One DevTools session per page, for touch input. */
const sessions = new WeakMap<object, Promise<CDPSession>>();

function isChromium(context: BrowserCommandContext): boolean {
  return context.context.browser()?.browserType().name() === 'chromium';
}

/**
 * Whether `uniTouch` works in this browser. Only Chromium takes real touch
 * input through DevTools (`Input.dispatchTouchEvent`); Playwright's own
 * touchscreen needs `hasTouch` on the whole context, which would make every
 * other test run as if on a touch device.
 */
export const uniTouchSupported: BrowserCommand<[]> = (context) =>
  isChromium(context);

/**
 * A finger at the target's centre (or 24px below it, `outside`) for
 * `touchStart` and `touchMove`; lifted for `touchEnd` and `touchCancel`.
 */
export const uniTouch: BrowserCommand<
  [phase: TouchPhase, selector?: string, where?: 'center' | 'outside']
> = async (context, phase, selector, where = 'center') => {
  const session = await touchSession(context);
  const touchPoints = [];
  if (selector !== undefined) {
    const box = await boxOf(context, selector);
    const y =
      where === 'center'
        ? box.y + box.height / 2
        : box.y + box.height + OUTSIDE_OFFSET;
    touchPoints.push({ x: box.x + box.width / 2, y, id: 0 });
  }
  await session.send('Input.dispatchTouchEvent', { type: phase, touchPoints });
};

/**
 * A finger down at the target's centre and lifted at once, in one command
 * for the reason `uniPointerClick` gives: a touch held for 500 ms is a long
 * press, and a stepper held for 600 ms repeats. Both go to the browser
 * before either is handled, as Playwright's own `touchscreen.tap()` sends
 * them.
 */
export const uniTouchTap: BrowserCommand<[selector: string]> = async (
  context,
  selector,
) => {
  const session = await touchSession(context);
  const box = await boxOf(context, selector);
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 0 };
  await Promise.all([
    session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [point],
    }),
    session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    }),
  ]);
};

function touchSession(context: BrowserCommandContext): Promise<CDPSession> {
  if (!isChromium(context)) {
    throw new Error('Conformance input: touch needs Chromium.');
  }
  let session = sessions.get(context.page);
  if (!session) {
    session = context.context.newCDPSession(context.page);
    sessions.set(context.page, session);
  }
  return session;
}

/**
 * Media features Playwright emulates; `null` ends a feature's emulation.
 * Reduced motion goes back to `no-preference`, as Playwright starts a page.
 */
export interface MediaFeatures {
  readonly forcedColors?: 'active' | 'none' | null;
  readonly contrast?: 'more' | 'no-preference' | null;
  readonly reducedMotion?: 'reduce' | 'no-preference' | null;
  readonly colorScheme?: 'light' | 'dark' | 'no-preference' | null;
}

/**
 * Emulates media features for the whole page, frames included. Forced
 * colors work in Chromium only.
 */
export const uniEmulateMedia: BrowserCommand<
  [features: MediaFeatures]
> = async (context, features) => {
  // In WebKit on Linux, `null` leaves a page in reduced motion, for every
  // test file that runs on it later.
  const { reducedMotion } = features;
  await context.page.emulateMedia({
    ...features,
    ...(reducedMotion === null && { reducedMotion: 'no-preference' }),
  });
};

export { screenReaderCommands } from './screen-reader-commands';

export const uniCommands = {
  uniTouchSupported,
  uniTouch,
  uniTouchTap,
  uniPointerDown,
  uniPointerClick,
  uniPointerMove,
  uniPointerUp,
  uniPointerReset,
  uniWheel,
  uniKeyDown,
  uniKeyUp,
  uniKeyPress,
  uniEmulateMedia,
};
