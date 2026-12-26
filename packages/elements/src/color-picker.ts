/**
 * `@uniaria/elements/color-picker` — registers `<uni-color-picker>` on import.
 * Put the sliders and the area inside: each edits the picker's color.
 *
 * ```html
 * <uni-color-picker name="accent" default-value="#7a4dbf">
 *   <div data-uni="color-picker">
 *     <span data-element="Label">Accent color</span>
 *     <uni-color-slider channel="hue">…</uni-color-slider>
 *     <input data-element="HiddenInput" type="hidden" />
 *   </div>
 * </uni-color-picker>
 * ```
 */

import { colorPicker } from '@uniaria/core/color-picker';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniColorPickerElement = UniElement<typeof colorPicker>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniColorPicker:
  UniElementConstructor<typeof colorPicker> | undefined =
  defineElement(colorPicker);

declare global {
  interface HTMLElementTagNameMap {
    'uni-color-picker': UniColorPickerElement;
  }
}
