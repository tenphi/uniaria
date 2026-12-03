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
