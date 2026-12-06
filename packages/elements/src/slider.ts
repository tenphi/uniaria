/**
 * `@uniaria/elements/slider` — registers `<uni-slider>` on import. Each
 * thumb holds a native range input; a range's value is JSON in the
 * attribute (`default-value="[20, 80]"`), and the element reads no value
 * from its markup.
 *
 * ```html
 * <uni-slider default-value="50" name="volume">
 *   <div data-uni="slider">
 *     <span data-element="Label">Volume</span>
 *     <output data-element="Output"></output>
 *     <div data-element="Track">
 *       <div data-element="Fill"></div>
 *       <div data-element="Thumb"><input data-element="Input" type="range" /></div>
 *     </div>
 *   </div>
 * </uni-slider>
 * ```
 */

import { slider } from '@uniaria/core/slider';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniSliderElement = UniElement<typeof slider>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniSlider: UniElementConstructor<typeof slider> | undefined =
  defineElement(slider);

declare global {
  interface HTMLElementTagNameMap {
    'uni-slider': UniSliderElement;
  }
}
