/**
 * Public API of `@uniaria/core/colors`: reading, writing, comparing and naming
 * colors, and the shape of a color space of your own (ColorPicker spec, The
 * module for colors). DOM-free.
 *
 * It holds what an app needs too, such as a swatch's name. What the picker
 * keeps while a person moves a color stays inside.
 */

export { colorName, contrastRatio } from '../collections/colors/name';
export type { ColorNameOptions } from '../collections/colors/name';
export {
  formatColor,
  isSameColor,
  parseColor,
} from '../collections/colors/text';
export type {
  Color,
  ColorChannel,
  ColorFormat,
  ColorGamut,
  ColorSpace,
  ColorTextSpace,
} from '../collections/colors/types';
