import type { Styles } from '@tenphi/tasty';

import {
  fieldDescriptionStyles,
  fieldErrorStyles,
  fieldLabelStyles,
} from '../shared/field';

/**
 * A thumb, any of them: 16 pixels round, centered on `--slider-position`
 * by logical insets and margins, so a right-to-left page mirrors it with
 * no rule of its own. It is darker hovered and dragged, takes the danger
 * fill while invalid and the disabled one disabled, and shows the focus
 * ring on itself, by its own state: the root's says only that a thumb has
 * focus. The ring is 2 pixels off it, as the spec's focus ring is drawn
 * with an offset to sit on the page (Tokens: the ring isn't checked
 * against a fill); a pixel off, it read at 1.07 to 1.73:1 against the
 * accent fill. Under forced colors the gap lets it be `Highlight`, as
 * every other ring, beside the `Highlight` thumb. The input inside it lies
 * invisibly over it, as UniAria lays it.
 */
const sliderThumbStyles = {
  position: 'absolute',
  boxSizing: 'border-box',
  inlineSize: 'fixed 2x',
  blockSize: 'fixed 2x',
  inlineInset: {
    '': '$slider-position start',
    'orientation=vertical': '.5x start',
  },
  blockInset: {
    '': '.5x start',
    'orientation=vertical': '$slider-position end',
  },
  inlineMargin: { '': '-1x start', 'orientation=vertical': '0' },
  blockMargin: { '': '0', 'orientation=vertical': '-1x end' },
  radius: 'round',
  fill: {
    '': '#uni-accent-fill',
    '@own(hovered) & !readonly': '#uni-accent-fill-hover',
    '@own(dragging)': '#uni-accent-fill-pressed',
    invalid: '#uni-danger-fill',
    'invalid & @own(hovered) & !readonly': '#uni-danger-fill-hover',
    'invalid & @own(dragging)': '#uni-danger-fill-pressed',
    disabled: '#uni-disabled-fill',
    '@uni-forced-colors': 'Highlight',
    '(@uni-forced-colors & disabled)': 'GrayText',
  },
  // Two pixels off the thumb, so the page's background lies between the
  // ring and the fill, against which the ring has no contrast of its own.
  outline: {
    '': '0 #clear / 2bw',
    '@own(focus-visible)': '1ow #uni-accent-outline / 2bw',
    '@own(focus-visible) & invalid': '1ow #uni-danger-outline / 2bw',
    '@own(focus-visible) & @uni-forced-colors': '1ow Highlight / 2bw',
  },
  forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
  cursor: {
    '': 'grab',
    '@own(dragging)': 'grabbing',
    'disabled | readonly': 'default',
  },
  transition: {
    '': 'fill $uni-transition',
    '@uni-reduced-motion': false,
  },
} satisfies Styles;

/**
 * Slider, after UI Kit's: the label and the value text in a row over the
 * track, the description and error under it. The track is a 24-pixel row,
 * the pointer's target (WCAG 2.5.8), with room for a thumb at either end.
 * It holds a 4-pixel rail in the border color and the fill in the accent
 * between `--slider-start` and `--slider-end`, which UniAria writes on the
 * root. Vertical, the track is a 160-pixel column that runs from the
 * bottom.
 */
export const sliderStyles = {
  display: 'grid',
  gridColumns: 'minmax(0, 1fr) auto',
  alignItems: 'baseline',
  gap: '.5x 1x',

  Label: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldLabelStyles,
    gridColumn: '1',
  },
  Output: {
    gridColumn: '2',
    textAlign: 'end',
    color: {
      '': '#uni-text-soft',
      disabled: '#uni-disabled-text',
      '@uni-forced-colors': 'CanvasText',
      '(@uni-forced-colors & disabled)': 'GrayText',
    },
    // eslint-disable-next-line tasty/prefer-shorthand-property -- no presets
    fontSize: '$uni-font-size',
    lineHeight: '$uni-line-height',
    // The value keeps its width as it changes.
    fontVariantNumeric: 'tabular-nums',
  },
  Track: {
    position: 'relative',
    gridColumn: '1 / -1',
    justifySelf: { '': 'stretch', 'orientation=vertical': 'start' },
    inlineMargin: { '': '1x', 'orientation=vertical': '0' },
    blockMargin: { '': '0', 'orientation=vertical': '1x' },
    inlineSize: { '': 'auto', 'orientation=vertical': 'fixed 3x' },
    blockSize: { '': 'fixed 3x', 'orientation=vertical': 'fixed 20x' },
    cursor: { '': 'pointer', 'disabled | readonly': 'default' },

    // The rail, under the fill and the thumbs.
    '&::before': {
      content: '""',
      position: 'absolute',
      inset: { '': '1.25x 0', 'orientation=vertical': '0 1.25x' },
      radius: 'round',
      fill: {
        '': '#uni-border',
        disabled: '#uni-disabled-border',
        '@uni-forced-colors': 'GrayText',
      },
      forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
    },
  },
  Fill: {
    position: 'absolute',
    inlineInset: {
      '': '$slider-start (100% - $slider-end)',
      'orientation=vertical': '1.25x',
    },
    blockInset: {
      '': '1.25x',
      'orientation=vertical': '(100% - $slider-end) $slider-start',
    },
    radius: 'round',
    fill: {
      '': '#uni-accent-fill',
      invalid: '#uni-danger-fill',
      disabled: '#uni-disabled-fill',
      '@uni-forced-colors': 'Highlight',
      '(@uni-forced-colors & disabled)': 'GrayText',
    },
    forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
  },
  Thumb: {
    // eslint-disable-next-line tasty/no-style-spread -- every thumb's look
    ...sliderThumbStyles,
  },
  EndThumb: {
    // eslint-disable-next-line tasty/no-style-spread -- every thumb's look
    ...sliderThumbStyles,
  },
  // Any number of thumbs, keyed by index.
  IndexedThumb: {
    // eslint-disable-next-line tasty/no-style-spread -- every thumb's look
    ...sliderThumbStyles,
  },
  Description: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldDescriptionStyles,
    gridColumn: '1 / -1',
  },
  Error: {
    // eslint-disable-next-line tasty/no-style-spread -- the shared field text
    ...fieldErrorStyles,
    gridColumn: '1 / -1',
  },
} satisfies Styles;
