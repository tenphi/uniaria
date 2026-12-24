/**
 * The styles of the code's input over its slots (spec, Hiding the text), part
 * props that yield to the consumer's inline styles
 * (`../../dom/inline-styles.ts`). The input stays the one the person types in,
 * so the browser draws its text, its caret, its selection, an input method's
 * mark and the color of an autofilled field.
 *
 * - **In the first HTML** goes `LAYOUT`: the input lies over the slots and shows
 *   its own text, so nothing moves once the page is interactive, and a code
 *   typed before that can be seen.
 * - **Once live** comes `COVER`: a mask that lets nothing of it through, whatever
 *   the page's `::selection` or the browser's `!important` autofill color says.
 *   The transparent colors under it are for a browser without `mask`.
 *
 * Not `opacity: 0`: iOS then offers no paste menu, says `input-otp`'s source.
 */

export const LAYOUT: Readonly<Record<string, string>> = {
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
  color: 'inherit',
  // iOS zooms into a field with smaller text.
  'font-size': '16px',
};

export const COVER: Readonly<Record<string, string>> = {
  'mask-image': 'linear-gradient(transparent, transparent)',
  color: 'transparent',
  '-webkit-text-fill-color': 'transparent',
  'caret-color': 'transparent',
  outline: 'none',
};
