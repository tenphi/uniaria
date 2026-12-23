/**
 * `@uniaria/elements/calendar` — registers `<uni-calendar>` on import. The
 * markup has a month's fixed places, keyed by position: 7 weekdays, 6 weeks
 * and 42 days. The element writes their text, so nothing renders when the
 * month changes. A date is plain text in the attribute
 * (`default-value="2026-12-23"`), and a list of dates is JSON.
 *
 * ```html
 * <uni-calendar default-value="2026-12-23">
 *   <div data-uni="calendar" aria-label="Departure">
 *     <button data-element="Previous">‹</button>
 *     <h2 data-element="Heading"></h2>
 *     <button data-element="Next">›</button>
 *     <table data-element="Grid" data-key="0">
 *       <thead>
 *         <tr><th data-element="Weekday" data-key="0"></th>…</tr>
 *       </thead>
 *       <tbody>
 *         <tr data-element="Week" data-key="0">
 *           <td data-element="Day" data-key="0">
 *             <span data-element="DayNumber" data-key="0"></span>
 *           </td>…
 *         </tr>…
 *       </tbody>
 *     </table>
 *   </div>
 * </uni-calendar>
 * ```
 */

import { calendar } from '@uniaria/core/calendar';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniCalendarElement = UniElement<typeof calendar>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniCalendar: UniElementConstructor<typeof calendar> | undefined =
  defineElement(calendar);

declare global {
  interface HTMLElementTagNameMap {
    'uni-calendar': UniCalendarElement;
  }
}
