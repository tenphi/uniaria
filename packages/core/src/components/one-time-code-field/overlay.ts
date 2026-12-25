/**
 * The styles of the code's input over its slots (spec, Hiding the text),
 * inline and under the consumer's own (`PartProps.baseStyle`). The input stays
 * the one the person types in, so the browser draws its text, its caret, its
 * selection, an input method's mark and the color of an autofilled field.
 *
 * They never change, so nothing writes them over the consumer's. What does is
 * in the variables of `COVERED`:
 *
 * - **In the first HTML** none is set: the input lies over the slots and shows
 *   its own text, so nothing moves once the page is interactive, and a code
 *   typed before that can be seen.
 * - **Once live** they cover it: a mask that lets nothing of it through,
 *   whatever the page's `::selection` or the browser's `!important` autofill
 *   color says. The transparent colors under it are for a browser without
 *   `mask`.
 *
 * Not `opacity: 0`: iOS then offers no paste menu, says `input-otp`'s source.
 */

import { createBaseStyle } from '../../dom/base-style';

const INK = '--one-time-code-ink';
const MASK = '--one-time-code-mask';
const OUTLINE = '--one-time-code-outline';

/** Without it the input would cover the page, and take every press. */
export const WRAPPER_BASE = createBaseStyle({ position: 'relative' });

export const INPUT_BASE = createBaseStyle({
  position: 'absolute',
  inset: '0px',
  // Whatever a page says of every input.
  'box-sizing': 'border-box',
  width: '100%',
  'min-width': '0px',
  'max-width': 'none',
  height: '100%',
  'min-height': '0px',
  'max-height': 'none',
  margin: '0px',
  padding: '0px',
  border: '0px',
  'box-shadow': 'none',
  appearance: 'none',
  background: 'transparent',
  // The page's: an input's own is black, on a dark page too.
  color: `var(${INK}, inherit)`,
  '-webkit-text-fill-color': `var(${INK}, currentcolor)`,
  'caret-color': `var(${INK}, auto)`,
  'mask-image': `var(${MASK}, none)`,
  // Until it is covered, what the page's own CSS says.
  outline: `var(${OUTLINE}, revert-layer)`,
  // iOS zooms into a field with smaller text.
  'font-size': '16px',
});

export const COVERED: Readonly<Record<string, string>> = {
  [INK]: 'transparent',
  [MASK]: 'linear-gradient(transparent, transparent)',
  [OUTLINE]: 'none',
};
