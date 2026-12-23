/**
 * `@uniaria/elements/date-field` — registers `<uni-date-field>` on import.
 * The markup has a date's fixed places, keyed by position: three segments
 * and what the language puts after each. The element writes which part of
 * the date each holds, so the same markup works in every language.
 *
 * ```html
 * <uni-date-field name="due">
 *   <div data-uni="date-field">
 *     <span data-element="Label">Due date</span>
 *     <div data-element="Wrapper">
 *       <input data-element="Segment" data-key="0" />
 *       <span data-element="Separator" data-key="0"></span>
 *       <input data-element="Segment" data-key="1" />
 *       <span data-element="Separator" data-key="1"></span>
 *       <input data-element="Segment" data-key="2" />
 *       <span data-element="Separator" data-key="2"></span>
 *     </div>
 *     <input type="hidden" data-element="HiddenInput" />
 *   </div>
 * </uni-date-field>
 * ```
 */

import { dateField } from '@uniaria/core/date-field';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniDateFieldElement = UniElement<typeof dateField>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniDateField: UniElementConstructor<typeof dateField> | undefined =
  defineElement(dateField);

declare global {
  interface HTMLElementTagNameMap {
    'uni-date-field': UniDateFieldElement;
  }
}
