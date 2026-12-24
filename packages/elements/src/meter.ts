/**
 * `@uniaria/elements/meter` — registers `<uni-meter>` on import: a measurement in
 * a known range. UniAria writes
 * the value's text, and `--meter-value` on the root, which the fill follows.
 * `element.setValue(40)` moves it.
 *
 * ```html
 * <uni-meter default-value="37">
 *   <div data-uni="meter">
 *     <span data-element="Label">Storage</span>
 *     <span data-element="ValueText"></span>
 *     <div data-element="Track"><div data-element="Fill"></div></div>
 *   </div>
 * </uni-meter>
 * ```
 */

import { meter } from '@uniaria/core/meter';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniMeterElement = UniElement<typeof meter>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniMeter: UniElementConstructor<typeof meter> | undefined =
  defineElement(meter);

declare global {
  interface HTMLElementTagNameMap {
    'uni-meter': UniMeterElement;
  }
}
