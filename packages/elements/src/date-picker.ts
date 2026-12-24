/**
 * `@uniaria/elements/date-picker` — registers `<uni-date-picker>` on import:
 * a date field with a button that opens a calendar. The markup has a date's
 * fixed places and a month's, keyed by position: three segments, and 42 days
 * in 6 weeks. The element writes what each one holds.
 *
 * ```html
 * <uni-date-picker name="due">
 *   <div data-uni="date-picker">
 *     <span data-element="Label">Due date</span>
 *     <div data-element="Wrapper">
 *       <div data-element="StartInput">
 *         <input data-element="Segment" data-key="0" />
 *         <span data-element="Separator" data-key="0"></span>
 *         <!-- … to 2, as a date field's -->
 *       </div>
 *       <button data-element="Trigger">▾</button>
 *     </div>
 *     <input type="hidden" data-element="HiddenInput" />
 *     <div data-element="Popover">
 *       <div data-element="Calendar">
 *         <!-- as <uni-calendar>'s: Previous, Heading, Next and the Grid -->
 *       </div>
 *       <button data-element="Close" class="visually-hidden">Close</button>
 *     </div>
 *   </div>
 * </uni-date-picker>
 * ```
 */

import { datePicker } from '@uniaria/core/date-picker';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniDatePickerElement = UniElement<typeof datePicker>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniDatePicker:
  UniElementConstructor<typeof datePicker> | undefined =
  defineElement(datePicker);

declare global {
  interface HTMLElementTagNameMap {
    'uni-date-picker': UniDatePickerElement;
  }
}
