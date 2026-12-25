/**
 * `@uniaria/elements/one-time-code-field` — registers
 * `<uni-one-time-code-field>` on import. The input's markup text, or a code
 * typed before upgrade, becomes the default. Write a slot for each character,
 * keyed by its index from `0`: UniAria writes the characters.
 *
 * ```html
 * <uni-one-time-code-field length="4">
 *   <div data-uni="one-time-code-field">
 *     <label data-element="Label">Security code</label>
 *     <div data-element="Wrapper">
 *       <span data-element="Slot" data-key="0"></span>
 *       <span data-element="Slot" data-key="1"></span>
 *       <span data-element="Slot" data-key="2"></span>
 *       <span data-element="Slot" data-key="3"></span>
 *       <input data-element="Input" name="code" />
 *     </div>
 *   </div>
 * </uni-one-time-code-field>
 * ```
 */

import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniOneTimeCodeFieldElement = UniElement<typeof oneTimeCodeField>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniOneTimeCodeField:
  UniElementConstructor<typeof oneTimeCodeField> | undefined =
  defineElement(oneTimeCodeField);

declare global {
  interface HTMLElementTagNameMap {
    'uni-one-time-code-field': UniOneTimeCodeFieldElement;
  }
}
