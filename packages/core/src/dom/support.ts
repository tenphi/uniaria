/**
 * Detection for the platform features UniAria uses only where they exist
 * (AGENTS.md: newer than Baseline widely available means detection and a
 * fallback), and the development switch that forces a fallback in browsers
 * that have the feature, so tests can run both paths (Popover spec, Resolved
 * questions 2): a window property under
 * `Symbol.for('@uniaria/fallbacks/v1')`, `{ popover: false }`,
 * `{ anchorPositioning: false }`, `{ hiddenUntilFound: false }`,
 * `{ fieldSizing: false }` or `{ pointerLock: false }`.
 * Components read it when they start; a drag that locks the pointer reads
 * it as it starts.
 * Positioning doesn't detect: the page picks its mode (`./settings.ts`), and
 * CSS mode only warns without anchor positioning.
 */

const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');

interface Fallbacks {
  readonly popover?: boolean;
  readonly anchorPositioning?: boolean;
  readonly hiddenUntilFound?: boolean;
  readonly fieldSizing?: boolean;
  readonly pointerLock?: boolean;
}

function forced(view: Window): Fallbacks {
  return (Reflect.get(view, FALLBACKS) as Fallbacks | undefined) ?? {};
}

/** The Popover API (Baseline 2025-01). */
export function supportsPopover(view: Window & typeof globalThis): boolean {
  if (forced(view).popover === false) return false;
  return typeof view.HTMLElement.prototype.showPopover === 'function';
}

/**
 * CSS anchor positioning on a popover (Baseline 2026-01). No engine has it
 * without the Popover API, so a forced popover fallback turns it off too.
 */
export function supportsAnchorPositioning(
  view: Window & typeof globalThis,
): boolean {
  if (!supportsPopover(view) || forced(view).anchorPositioning === false) {
    return false;
  }
  const css = view.CSS as typeof CSS | undefined;
  return (
    typeof css?.supports === 'function' &&
    css.supports('anchor-name: --uni') &&
    css.supports('position-area: bottom span-right') &&
    css.supports('position-try-fallbacks: flip-block')
  );
}

/**
 * `hidden="until-found"`, which find in page can open (not Baseline: no
 * Safari yet). Without it a closed panel is plain `hidden`.
 */
export function supportsHiddenUntilFound(
  view: Window & typeof globalThis,
): boolean {
  if (forced(view).hiddenUntilFound === false) return false;
  return 'onbeforematch' in view.HTMLElement.prototype;
}

/**
 * `field-sizing: content`, which sizes a textarea to its text (not
 * Baseline: Chrome 123, Firefox 152, Safari 26.2). Without it a growing
 * textarea measures a mirror (`./auto-resize.ts`).
 */
export function supportsFieldSizing(view: Window & typeof globalThis): boolean {
  if (forced(view).fieldSizing === false) return false;
  const css = view.CSS as typeof CSS | undefined;
  return (
    typeof css?.supports === 'function' &&
    css.supports('field-sizing', 'content')
  );
}

/**
 * Pointer lock (not Baseline: no Safari on iOS, Chrome on Android only
 * since 144), which keeps a drag going past the screen's edges (`./drag.ts`).
 */
export function supportsPointerLock(view: Window & typeof globalThis): boolean {
  if (forced(view).pointerLock === false) return false;
  return typeof view.Element.prototype.requestPointerLock === 'function';
}
