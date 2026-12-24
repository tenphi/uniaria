import type { Styles } from '@tenphi/tasty';

import { fieldLabelStyles } from './field';

/**
 * Progress and Meter: the name and the value's text in a row over the bar, as
 * Slider's. The bar is Slider's rail at twice its height, since nothing rides
 * on it, and each component gives its fill a width from its own variable.
 */
export const gaugeStyles = {
  display: 'grid',
  gridColumns: 'minmax(0, 1fr) auto',
  alignItems: 'baseline',
  gap: '.5x 1x',

  Label: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldLabelStyles,
    gridColumn: '1',
  },
  ValueText: {
    gridColumn: '2',
    textAlign: 'end',
    color: { '': '#uni-text-soft', '@uni-forced-colors': 'CanvasText' },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '$uni-line-height',
    // The text keeps its width as the value changes.
    fontVariantNumeric: 'tabular-nums',
  },
  Track: {
    gridColumn: '1 / -1',
    overflow: 'hidden',
    blockSize: 'fixed 1x',
    radius: 'round',
    fill: { '': '#uni-border', '@uni-forced-colors': 'GrayText' },
    forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
  },
} satisfies Styles;

/** The filled part, under forced colors a system color, as backgrounds go. */
export const gaugeFillStyles = {
  blockSize: '100%',
  radius: 'round',
  fill: { '': '#uni-accent-fill', '@uni-forced-colors': 'Highlight' },
  transition: {
    '': 'inline-size $uni-transition',
    '@uni-reduced-motion': false,
  },
} satisfies Styles;
