import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from './field';
import { inputTextStyles, segmentsBoxStyles } from './input';

/**
 * DateField and TimeField: TextField's box (`./input.ts`) around the segments,
 * which sit together at its start as one text, in digits of one width. The
 * segment with focus takes the accent fill, empty or not, as in UI Kit: its
 * text is always selected whole, so there is no caret and no selection of
 * its own to see. What stands between the segments is soft while the
 * segment before it is empty, as its placeholder is.
 *
 * Typed `Styles`, not inferred: its declaration would name types the package
 * doesn't export.
 */
export const segmentFieldStyles: Styles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column, the same as TextField's
  ...fieldStackStyles,

  Wrapper: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared input box
    ...segmentsBoxStyles,
    display: 'flex',
    alignItems: 'center',
    // Left to right in a right-to-left page (UniAria's `dir`), the segments
    // still sit at the page's start.
    justifyContent: { '': 'start', ':dir(rtl) & @own([dir="ltr"])': 'end' },
    padding: '0 (1x - 1bw)',
    cursor: { '': 'text', disabled: 'default' },
    fontVariantNumeric: 'tabular-nums',
  },

  Segment: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared input text
    ...inputTextStyles,
    boxSizing: 'content-box',
    // A digit's width each, since an input doesn't shrink to its text.
    // eslint-disable-next-line tasty/consistent-token-usage -- counted in digits
    inlineSize: {
      '': 'fixed 2ch',
      '@own(type=year)': 'fixed 4ch',
      // Letters: "PM", "오후", "p. m.".
      '@own(type=dayPeriod)': 'fixed 2.25em',
    },
    // eslint-disable-next-line tasty/consistent-token-usage -- WCAG 2.5.8 counts CSS pixels, whatever the root font size
    blockSize: 'min max(24px, $uni-line-height)',
    padding: '0 2bw',
    border: '0 #clear',
    radius: '.5r',
    // Its words differ in width, and stay beside the number.
    textAlign: { '': 'center', '@own(type=dayPeriod)': 'start' },
    caretColor: '#clear',
    fontVariantNumeric: 'tabular-nums',
    fill: {
      '': '#clear',
      '@own(focused)': '#uni-accent-fill',
      '@own(focused) & @uni-forced-colors': 'Highlight',
    },
    color: {
      '': 'inherit',
      // Its placeholder, which takes the segment's color.
      '@own(empty)': '#uni-text-soft',
      disabled: 'inherit',
      '@uni-forced-colors': 'inherit',
      '@own(focused)': '#uni-accent-fill-text',
      '@own(focused) & @uni-forced-colors': 'HighlightText',
    },
    forcedColorAdjust: {
      '': 'auto',
      '@own(focused) & @uni-forced-colors': 'none',
    },
    // The box shows focus.
    outline: '0 #clear',

    '&::placeholder': {
      color: 'inherit',
      opacity: '1',
    },
    '&::selection': {
      fill: '#clear',
      color: 'inherit',
    },
  },

  Separator: {
    // A space in it (". ") keeps its width.
    whiteSpace: 'pre',
    color: {
      '': 'inherit',
      '@own(empty)': '#uni-text-soft',
      disabled: 'inherit',
      '@uni-forced-colors': 'inherit',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '$uni-line-height',
  },
};
