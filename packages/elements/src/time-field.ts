/**
 * `@uniaria/elements/time-field` — registers `<uni-time-field>` on import.
 * The markup has a time's fixed places, keyed by position: three segments,
 * or four with `granularity="second"`, and what the language puts after
 * each. The element writes which part of the time each holds, and hides the
 * one for AM and PM in a language with 24 hours.
 *
 * ```html
 * <uni-time-field name="start">
 *   <div data-uni="time-field">
 *     <span data-element="Label">Starts at</span>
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
 * </uni-time-field>
 * ```
 */

import { timeField } from '@uniaria/core/time-field';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniTimeFieldElement = UniElement<typeof timeField>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniTimeField: UniElementConstructor<typeof timeField> | undefined =
  defineElement(timeField);

declare global {
  interface HTMLElementTagNameMap {
    'uni-time-field': UniTimeFieldElement;
  }
}
