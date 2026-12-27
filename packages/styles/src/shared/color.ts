import type { Styles } from '@tenphi/tasty';

/**
 * What shows through a color with alpha: a checkerboard of 8 pixels, light in
 * every scheme, as in every design tool. It stands for no color of the page.
 */
const CHECKS =
  'repeating-conic-gradient(rgb(204 204 204) 0 25%, rgb(255 255 255) 0 50%)';

/** A surface of colors, `image` over the checkerboard. */
export const colorSurface = (image: string) =>
  ({
    image: `${image}, ${CHECKS}`,
    backgroundSize: 'auto, 1x 1x',
    // Forced colors drop a gradient, and here it is the content.
    forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
  }) satisfies Styles;

/** The line around a surface, so its white or black end isn't the page's. */
export const colorEdgeStyles = {
  shadow: {
    '': 'inset 0 0 0 1bw #uni-border',
    '@uni-forced-colors': 'inset 0 0 0 1bw CanvasText',
  },
} satisfies Styles;

/**
 * A thumb's lines and focus ring, `focused` being the state that shows it. A
 * thumb lies on any color, the ring's own too. So it has a white ring with a
 * dark line around it, one of which always shows, and the focus ring has a
 * white line on its other side. These take no token for that reason; under
 * forced colors they are the page's two colors.
 */
const thumbLines = (focused: string) =>
  ({
    border: {
      // eslint-disable-next-line tasty/no-raw-color-values -- shows on any color a person picks
      '': '3bw rgb(255 255 255)',
      '@uni-forced-colors': '3bw Canvas',
    },
    shadow: {
      // eslint-disable-next-line tasty/no-raw-color-values -- as above
      '': '0 0 0 1bw rgb(0 0 0 / .6)',
      // eslint-disable-next-line tasty/no-raw-color-values -- as above
      [focused]:
        '0 0 0 1bw rgb(0 0 0 / .6), 0 0 0 (1ow + 3bw) rgb(255 255 255)',
      '@uni-forced-colors': '0 0 0 1bw CanvasText',
      [`${focused} & @uni-forced-colors`]:
        '0 0 0 1bw CanvasText, 0 0 0 (1ow + 3bw) Canvas',
    },
    outline: {
      '': '0 #clear / 1bw',
      [focused]: '1ow #uni-accent-outline / 1bw',
      [`${focused} & @uni-forced-colors`]: '1ow Highlight / 1bw',
    },
  }) satisfies Styles;

/** The thumb of an area or a color slider, in its own color. */
export const colorThumbStyles = {
  position: 'absolute',
  boxSizing: 'border-box',
  inlineSize: 'fixed 3x',
  blockSize: 'fixed 3x',
  radius: 'round',
  // eslint-disable-next-line tasty/no-style-spread -- the lines above
  ...thumbLines('@own(focus-visible)'),
  // `--thumb-color`, which UniAria writes.
  image: colorSurface('linear-gradient(#thumb, #thumb)').image,
  backgroundSize: 'auto, 1x 1x',
  // Under its own border only the color shows.
  backgroundClip: 'padding-box',
  forcedColorAdjust: { '': 'auto', '@uni-forced-colors': 'none' },
  cursor: {
    '': 'grab',
    '@own(dragging)': 'grabbing',
    'disabled | readonly': 'default',
  },
} satisfies Styles;

/** The area's thumb: the area says that it has focus, and its thumb shows it. */
export const colorAreaThumbStyles = {
  // eslint-disable-next-line tasty/no-style-spread -- every color thumb's look
  ...colorThumbStyles,
  ...thumbLines('focus-visible'),
} satisfies Styles;
