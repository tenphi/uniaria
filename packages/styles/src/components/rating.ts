import type { Styles } from '@tenphi/tasty';

import { fieldStackStyles } from '../shared/field';
import { boxButtonStyles } from '../shared/input';

/** A star, and the same star with a smaller one cut out of it. */
const STAR =
  '50% 2.5%, 64.1% 35.1%, 99.5% 38.4%, 72.7% 61.9%, 80.6% 96.6%, 50% 78.4%, 19.4% 96.6%, 27.3% 61.9%, 0.5% 38.4%, 35.9% 35.1%';
const LINE = `${STAR}, 50% 2.5%, 50% 18.3%, 59.8% 41%, 84.4% 43.3%, 65.8% 59.6%, 71.3% 83.8%, 50% 71.2%, 28.7% 83.8%, 34.2% 59.6%, 15.6% 43.3%, 40.2% 41%, 50% 18.3%`;

const starShape = {
  content: '""',
  gridArea: '1 / 1',
  inlineSize: '3x',
  blockSize: '3x',
} as const;

/**
 * Rating: stars of 24 pixels, each in a cell as large as a control, so the
 * preview never drops between two, where no space stands between them. A star is a line, and over it the same star
 * filled up to `--rating-fill`: what is lit is told by more than its color.
 * The cells sit in the line of the box around them, since a wrapper of the
 * stars is the consumer's.
 */
export const ratingStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column
  ...fieldStackStyles,

  Star: {
    position: 'relative',
    // The radios lie over the star, and under what lies over the page.
    isolation: 'isolate',
    // Not a star above `maxValue`.
    display: { '': false, '!@own([hidden])': 'inline-grid' },
    placeItems: 'center',
    placeContent: 'center',
    verticalAlign: 'middle',
    inlineSize: '$uni-control-height',
    blockSize: '$uni-control-height',
    radius: true,
    // The line's color; what is lit takes the text's.
    '$uni-star-line': {
      '': 'var(--uni-text-soft-color)',
      invalid: 'var(--uni-danger-text-color)',
      disabled: 'var(--uni-disabled-text-color)',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & disabled)': 'GrayText',
    },
    color: {
      '': '#uni-accent-fill',
      disabled: '#uni-disabled-text',
      '@uni-forced-colors': 'Highlight',
      '(@uni-forced-colors & disabled)': 'GrayText',
    },
    // A gradient has no logical direction.
    '$uni-star-way': { '': 'to right', '@own(:dir(rtl))': 'to left' },
    // Its own system colors: the browser would drop the gradient.
    forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
    outline: {
      '': '0 #clear / (-1bw)',
      '@own(focus-visible)': '1ow #uni-accent-outline / (-1bw)',
      '@own(focus-visible) & invalid': '1ow #uni-danger-outline / (-1bw)',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / (-1bw)',
    },

    '&::before': {
      // eslint-disable-next-line tasty/no-style-spread -- both stars have one shape
      ...starShape,
      clipPath: `polygon(evenodd, ${LINE})`,
      image: 'linear-gradient($uni-star-line, $uni-star-line)',
    },
    '&::after': {
      // eslint-disable-next-line tasty/no-style-spread -- both stars have one shape
      ...starShape,
      clipPath: `polygon(${STAR})`,
      image:
        'linear-gradient($uni-star-way, #current calc($rating-fill * 100%), #clear 0)',
    },
  },
  // The layout UniAria writes inline once it runs, for custom elements before
  // that: a press then picks the whole star, also of one with halves.
  Input: {
    position: 'absolute',
    inset: 0,
    zIndex: 1,
    inlineSize: '100%',
    blockSize: '100%',
    margin: 0,
    opacity: 0,
    // Chromium hits a native radio only in its ellipse.
    appearance: 'none',
    radius: 0,
  },
  Clear: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared small button
    ...boxButtonStyles,
    display: { '': false, '!@own([hidden])': 'inline-grid' },
    verticalAlign: 'middle',
    inlineMargin: 0,
  },
} satisfies Styles;
