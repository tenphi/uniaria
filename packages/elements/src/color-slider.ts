/**
 * `@uniaria/elements/color-slider` — registers `<uni-color-slider>` on import.
 * `channel` is what it moves: `hue`, `saturation`, `alpha`, `red`, …
 *
 * ```html
 * <uni-color-slider channel="hue" default-value="#7a4dbf">
 *   <div data-uni="color-slider">
 *     <span data-element="Label">Hue</span>
 *     <output data-element="Output"></output>
 *     <div data-element="Track">
 *       <div data-element="Thumb"><input data-element="Input" type="range" /></div>
 *     </div>
 *   </div>
 * </uni-color-slider>
 * ```
 */

import { colorSlider } from '@uniaria/core/color-slider';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniColorSliderElement = UniElement<typeof colorSlider>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniColorSlider:
  UniElementConstructor<typeof colorSlider> | undefined =
  defineElement(colorSlider);

declare global {
  interface HTMLElementTagNameMap {
    'uni-color-slider': UniColorSliderElement;
  }
}
