/**
 * `@uniaria/elements/color-swatch-group` — registers `<uni-color-swatch-group>`
 * on import. A swatch's `data-key` is its color, and `data-text-value` its name,
 * which is the color's own without it.
 *
 * ```html
 * <uni-color-swatch-group name="accent" default-value="#7a4dbf">
 *   <div data-uni="color-swatch-group">
 *     <span data-element="Label">Accent color</span>
 *     <span data-element="Swatch" data-key="#7a4dbf" data-text-value="Brand">
 *       <input data-element="Input" data-key="#7a4dbf" type="radio" />
 *     </span>
 *     <span data-element="Swatch" data-key="#0b8043">
 *       <input data-element="Input" data-key="#0b8043" type="radio" />
 *     </span>
 *   </div>
 * </uni-color-swatch-group>
 * ```
 */

import { colorSwatchGroup } from '@uniaria/core/color-swatch-group';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniColorSwatchGroupElement = UniElement<typeof colorSwatchGroup>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniColorSwatchGroup:
  UniElementConstructor<typeof colorSwatchGroup> | undefined =
  defineElement(colorSwatchGroup);

declare global {
  interface HTMLElementTagNameMap {
    'uni-color-swatch-group': UniColorSwatchGroupElement;
  }
}
