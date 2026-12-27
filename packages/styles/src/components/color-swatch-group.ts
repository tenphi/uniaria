import type { Styles } from '@tenphi/tasty';

import { colorSurface } from '../shared/color';
import { fieldStackStyles } from '../shared/field';

/**
 * ColorSwatchGroup: round swatches of 24 pixels, each in a cell as large as a
 * control, which is its target. The chosen one has a ring in the text's color,
 * so it is told by more than its own. The cells sit in the line of the box
 * around them, since a wrapper of the swatches is the consumer's.
 */
export const colorSwatchGroupStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared field column
  ...fieldStackStyles,

  Swatch: {
    position: 'relative',
    // The radio lies over the swatch, and under what lies over the page.
    isolation: 'isolate',
    display: 'inline-grid',
    placeItems: 'center',
    placeContent: 'center',
    verticalAlign: 'middle',
    inlineSize: '$uni-control-height',
    blockSize: '$uni-control-height',
    radius: true,
    // The chosen swatch is smaller, and the ring around it has the text's
    // color, off it by a line of the page: it shows whatever the color.
    '$uni-swatch-ring': { '': '0px', '@own(selected)': '3bw' },
    '$uni-swatch-scale': { '': 1, '@own(selected)': 0.75 },
    '$uni-swatch-opacity': { '': 1, '@own(disabled)': 0.5 },
    color: {
      '': '#uni-text',
      invalid: '#uni-danger-text',
      '@own(disabled)': '#uni-disabled-text',
      '@uni-forced-colors': 'Highlight',
      '(@uni-forced-colors & @own(disabled))': 'GrayText',
    },
    // Its own system colors: the browser would drop the swatch's.
    forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
    outline: {
      '': '0 #clear / (-1bw)',
      '@own(focus-visible)': '1ow #uni-accent-outline / (-1bw)',
      '@own(focus-visible) & invalid': '1ow #uni-danger-outline / (-1bw)',
      '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / (-1bw)',
    },

    '&::before': {
      // `--swatch-color`, which UniAria writes.
      // eslint-disable-next-line tasty/no-style-spread -- the shared color surface
      ...colorSurface('linear-gradient(#swatch, #swatch)'),
      content: '""',
      boxSizing: 'border-box',
      inlineSize: '3x',
      blockSize: '3x',
      radius: 'round',
      // A swatch in the page's own color still has an edge.
      border: {
        '': '1bw #uni-border',
        '@uni-forced-colors': '1bw CanvasText',
      },
      scale: '$uni-swatch-scale',
      outline: '$uni-swatch-ring solid #current / 3bw',
      opacity: '$uni-swatch-opacity',
    },
  },
  // The layout UniAria writes inline once it runs, for custom elements before
  // that.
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
} satisfies Styles;
