import type { Styles } from '@tenphi/tasty';

/**
 * The focus ring: a 2-pixel outline a pixel outside the part, on
 * `focus-visible` only, in `#uni-accent-outline` (spec: Components, Cases).
 * A disabled part that keeps focus keeps its ring. In forced colors it is
 * the system's `Highlight`.
 */
export const focusRingStyles = {
  outline: {
    '': '0 #clear / 1bw',
    'focus-visible': '1ow #uni-accent-outline / 1bw',
    'focus-visible & @uni-forced-colors': '1ow Highlight / 1bw',
  },
} satisfies Styles;

/**
 * The focus ring of a field's control, which can be invalid: in
 * `#uni-danger-outline` while it is. Only fields write `invalid`, so a
 * button keeps the ring above.
 */
export const fieldFocusRingStyles = {
  outline: {
    '': '0 #clear / 1bw',
    'focus-visible': '1ow #uni-accent-outline / 1bw',
    'focus-visible & invalid': '1ow #uni-danger-outline / 1bw',
    'focus-visible & @uni-forced-colors': '1ow Highlight / 1bw',
  },
} satisfies Styles;
