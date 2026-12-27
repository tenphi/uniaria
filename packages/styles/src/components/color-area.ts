import type { Styles } from '@tenphi/tasty';

import { colorAreaThumbStyles, colorEdgeStyles } from '../shared/color';

/**
 * ColorArea: 160 pixels high and as wide as its place. Two gradients over each
 * other are every saturation and brightness of a hue: from white to
 * `--color-hue` with the reading direction, and black from the bottom. The
 * thumb is centered on `--area-x` and `--area-y` by logical insets and margins,
 * so a right-to-left page mirrors it.
 */
export const colorAreaStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- the shared edge
  ...colorEdgeStyles,
  position: 'relative',
  blockSize: '20x',
  radius: true,
  // A gradient has no logical direction.
  '$uni-area-way': { '': 'to right', ':dir(rtl)': 'to left' },
  image:
    // eslint-disable-next-line tasty/no-raw-color-values -- white and black are the area's colors, not the page's
    'linear-gradient(to top, rgb(0 0 0), rgb(0 0 0 / 0)), linear-gradient($uni-area-way, rgb(255 255 255), $color-hue)',
  // Forced colors drop a gradient, and here it is the content.
  forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
  opacity: { '': 1, disabled: 0.5 },
  cursor: { '': 'crosshair', 'disabled | readonly': 'default' },

  Thumb: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared thumb
    ...colorAreaThumbStyles,
    inlineInset: '$area-x start',
    blockInset: '$area-y start',
    inlineMargin: '-1.5x start',
    blockMargin: '-1.5x start',
  },
} satisfies Styles;
