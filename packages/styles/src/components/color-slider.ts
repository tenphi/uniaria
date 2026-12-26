import type { Styles } from '@tenphi/tasty';

import {
  colorEdgeStyles,
  colorSurface,
  colorThumbStyles,
} from '../shared/color';
import { sliderStyles } from './slider';

/**
 * ColorSlider: Slider's label, value and 24-pixel track, with a rail of 12
 * pixels in the colors along the channel (`--color-stops`), over a checkerboard
 * that shows an alpha. Vertical it runs from the bottom, as Slider's.
 */
export const colorSliderStyles = {
  display: 'grid',
  gridColumns: 'minmax(0, 1fr) auto',
  alignItems: 'baseline',
  gap: '.5x 1x',

  Label: {
    // eslint-disable-next-line tasty/no-style-spread -- Slider's label
    ...sliderStyles.Label,
  },
  Output: {
    // eslint-disable-next-line tasty/no-style-spread -- Slider's value
    ...sliderStyles.Output,
  },
  Track: {
    position: 'relative',
    gridColumn: '1 / -1',
    justifySelf: { '': 'stretch', 'orientation=vertical': 'start' },
    inlineMargin: { '': '1.5x', 'orientation=vertical': '0' },
    blockMargin: { '': '0', 'orientation=vertical': '1.5x' },
    inlineSize: { '': 'auto', 'orientation=vertical': 'fixed 3x' },
    blockSize: { '': 'fixed 3x', 'orientation=vertical': 'fixed 20x' },
    opacity: { '': 1, disabled: 0.5 },
    cursor: { '': 'pointer', 'disabled | readonly': 'default' },
    // A gradient has no logical direction.
    '$uni-rail-way': {
      '': 'to right',
      '@own(:dir(rtl))': 'to left',
      'orientation=vertical': 'to top',
    },

    // The rail reaches past the track's ends, so a thumb there covers it.
    '&::before': {
      // eslint-disable-next-line tasty/no-style-spread -- the shared color surface
      ...colorSurface('linear-gradient($uni-rail-way, $color-stops)'),
      // eslint-disable-next-line tasty/no-style-spread -- the shared edge
      ...colorEdgeStyles,
      content: '""',
      position: 'absolute',
      inset: { '': '.75x -1x', 'orientation=vertical': '-1x .75x' },
      radius: 'round',
    },
  },
  Thumb: {
    // eslint-disable-next-line tasty/no-style-spread -- every color thumb's look
    ...colorThumbStyles,
    inlineInset: {
      '': '$slider-position start',
      'orientation=vertical': '0 start',
    },
    blockInset: {
      '': '0 start',
      'orientation=vertical': '$slider-position end',
    },
    inlineMargin: { '': '-1.5x start', 'orientation=vertical': '0' },
    blockMargin: { '': '0', 'orientation=vertical': '-1.5x end' },
  },
} satisfies Styles;
