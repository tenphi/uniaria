/**
 * `@uniaria/elements/color-field` — registers `<uni-color-field>` on import. In
 * a `<uni-color-picker>` it needs neither a name nor a hidden input.
 *
 * ```html
 * <uni-color-field name="accent" default-value="#7a4dbf">
 *   <div data-uni="color-field">
 *     <label data-element="Label">Accent color</label>
 *     <input data-element="Input" />
 *     <input data-element="HiddenInput" type="hidden" />
 *   </div>
 * </uni-color-field>
 * ```
 */

import { colorField } from '@uniaria/core/color-field';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniColorFieldElement = UniElement<typeof colorField>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniColorField:
  UniElementConstructor<typeof colorField> | undefined =
  defineElement(colorField);

declare global {
  interface HTMLElementTagNameMap {
    'uni-color-field': UniColorFieldElement;
  }
}
