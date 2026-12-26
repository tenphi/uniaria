/**
 * The `picker` link (ColorPicker spec, How a piece finds its picker): how an
 * area, a slider, a field or a group of swatches finds the color it shares. It
 * is inherited, as Form's `form` is, so a piece finds its picker through a
 * popover too, and React's server HTML has the color. The pieces import this
 * and never the picker, so a slider on its own bundles no popover.
 */

import type { LinkKey } from '../../runtime';
import type { ColorHolder } from './holder';

/** The link to the picker around a piece: `picker` in React, Vue and elements. */
export const colorPickerLink: LinkKey<'picker', ColorHolder> = {
  name: 'picker',
  isInherited: true,
};
