/**
 * Which way an arrow key moves through a list (public behaviors spec, issue
 * #92): one rule for Listbox, RadioGroup and the roving focus a custom
 * composite uses. The vertical arrows move along a vertical list, the
 * horizontal ones along a horizontal list, and both along a list that takes
 * either (a radio group). Right to left, Left and Right swap, as in React
 * Aria.
 *
 * DOM-free: the caller reads the reading direction from its element.
 */

/** The arrows that move: Up and Down, Left and Right, or all four. */
export type ArrowAxis = 'vertical' | 'horizontal' | 'both';

export interface ArrowOptions {
  readonly axis: ArrowAxis;
  /** Right to left: Left and Right swap. */
  readonly isRtl?: boolean;
}

/** `1` for an arrow that moves forward, `-1` backward, `null` for others. */
export function arrowDirection(
  key: string,
  { axis, isRtl = false }: ArrowOptions,
): 1 | -1 | null {
  if (axis !== 'horizontal') {
    if (key === 'ArrowDown') return 1;
    if (key === 'ArrowUp') return -1;
  }
  if (axis !== 'vertical') {
    if (key === 'ArrowRight') return isRtl ? -1 : 1;
    if (key === 'ArrowLeft') return isRtl ? 1 : -1;
  }
  return null;
}

/** The parts of a key event a navigation key reads; a `KeyboardEvent` fits. */
export interface NavigationKeyInput {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

/**
 * What the modifiers held with an arrow, Home, End or a Page key ask of a
 * collection that selects, as React Aria's selectable collections read them.
 */
export interface NavigationIntent {
  /** Shift: extend the selection to where focus lands. */
  readonly isExtending: boolean;
  /**
   * Ctrl, or Alt on Apple devices: move focus and leave the selection
   * alone, to pick items apart from each other.
   */
  readonly isFocusOnly: boolean;
}

export interface NavigationIntentOptions {
  /** An Apple device, where Alt moves focus alone and Ctrl is the system's. */
  readonly isApple?: boolean;
}

/**
 * What a navigation key's modifiers ask (React Aria's `withShiftSel`), or
 * `undefined` for a combination the page keeps:
 *
 * - Shift extends, and Ctrl (Alt on Apple devices) moves focus alone; both
 *   together extend from where focus moved alone.
 * - Home and End also take Ctrl or Meta, which go to a grid's corners
 *   (`gridMove`).
 * - Left alone: Alt off Apple devices, where Alt with Left and Right goes
 *   back and forward; Meta with an arrow or a Page key, which goes back or
 *   scrolls on a Mac and is the Windows key elsewhere; Ctrl with an arrow on
 *   a Mac, which switches desktops; Ctrl with a Page key everywhere, which
 *   switches browser tabs (and moves them with Shift) off Apple devices,
 *   where React Aria takes it to move focus alone.
 *
 * DOM-free: the caller says whether the device is Apple's (`isApple()` in
 * `dom/`).
 */
export function navigationIntent(
  input: NavigationKeyInput,
  options: NavigationIntentOptions = {},
): NavigationIntent | undefined {
  const isApple = options.isApple ?? false;
  if (input.altKey && !isApple) return undefined;
  const isEnd = input.key === 'Home' || input.key === 'End';
  const isPage = input.key === 'PageUp' || input.key === 'PageDown';
  if (isPage && input.ctrlKey) return undefined;
  if (!isEnd && (input.metaKey || (isApple && input.ctrlKey))) {
    return undefined;
  }
  return {
    isExtending: input.shiftKey,
    // Ctrl with Home or End off Apple goes to the corners and selects there,
    // as React Aria's does.
    isFocusOnly: isApple ? input.altKey : input.ctrlKey && !isEnd,
  };
}
