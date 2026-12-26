/**
 * `@uniaria/elements/color-area` — registers `<uni-color-area>` on import.
 * From left to right the color gets more saturated, from bottom to top
 * brighter.
 *
 * ```html
 * <uni-color-area default-value="#7a4dbf">
 *   <div data-uni="color-area">
 *     <div data-element="Thumb">
 *       <input data-element="XInput" type="range" />
 *       <input data-element="YInput" type="range" />
 *     </div>
 *   </div>
 * </uni-color-area>
 * ```
 */

import { colorArea } from '@uniaria/core/color-area';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniColorAreaElement = UniElement<typeof colorArea>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniColorArea: UniElementConstructor<typeof colorArea> | undefined =
  defineElement(colorArea);

declare global {
  interface HTMLElementTagNameMap {
    'uni-color-area': UniColorAreaElement;
  }
}
