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
 * A click at the target's centre, sent the way Playwright's own
 * `mouse.click()` sends it: the press and the release go to the browser back
 * to back, before either is handled. Sent as `uniPointerDown` and then
 * `uniPointerUp`, the release waited for the press's result to reach the
 * page and the next command to reach the runner; awaited one after the
 * other in a command, it still waited for the runner in between. On a
 * loaded runner either wait could outlast the 400ms a held stepper waits
 * before it repeats, so one click stepped twice.
 */
export const uniPointerClick: BrowserCommand<
  [selector: string, button: MouseButton]
> = async (context, selector, button) => {
  const box = await boxOf(context, selector);
  await context.page.mouse.click(
    box.x + box.width / 2,
    box.y + box.height / 2,
    { button },
  );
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
 * A finger down at the target's centre and lifted at once, both sent before
 * either is handled, as Playwright's own `touchscreen.tap()` sends them, for
 * the reason `uniPointerClick` gives: a held stepper repeats after 600ms of
 * touch.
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

/** Media features Playwright emulates; `null` ends a feature's emulation. */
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
  await context.page.emulateMedia(features);
};

export { screenReaderCommands } from './screen-reader-commands';

export const uniCommands = {
  uniTouchSupported,
  uniTouch,
  uniTouchTap,
  uniPointerDown,
  uniPointerMove,
  uniPointerUp,
  uniPointerClick,
  uniWheel,
  uniKeyDown,
  uniKeyUp,
  uniEmulateMedia,
};
