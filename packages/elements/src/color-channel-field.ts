/**
 * `@uniaria/elements/color-channel-field` — registers
 * `<uni-color-channel-field>` on import. `channel` is the number it shows: `hue`,
 * `red`, `alpha`, …
 *
 * ```html
 * <uni-color-channel-field channel="red" default-value="#7a4dbf">
 *   <div data-uni="color-channel-field">
 *     <label data-element="Label">Red</label>
 *     <div data-element="Wrapper">
 *       <input data-element="Input" />
 *       <button data-element="Increment" type="button">+</button>
 *       <button data-element="Decrement" type="button">−</button>
 *     </div>
 *   </div>
 * </uni-color-channel-field>
 * ```
 */

import { colorChannelField } from '@uniaria/core/color-channel-field';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniColorChannelFieldElement = UniElement<typeof colorChannelField>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniColorChannelField:
  UniElementConstructor<typeof colorChannelField> | undefined =
  defineElement(colorChannelField);

declare global {
  interface HTMLElementTagNameMap {
    'uni-color-channel-field': UniColorChannelFieldElement;
  }
}
