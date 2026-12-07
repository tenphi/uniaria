/**
 * `@uniaria/elements/disclosure` — registers `<uni-disclosure>` on import: a
 * section whose panel shows and hides under its trigger. The trigger goes in
 * the page's heading, as the Accordion pattern asks; the panel is always in
 * the markup, hidden while closed (`hidden="until-found"` where the browser
 * has it, so find in page opens it). In a `<uni-disclosure-group>`
 * (`@uniaria/elements/disclosure-group`), give it a `value`; outside the
 * group's markup, name the group by its id with the `group` attribute.
 *
 * ```html
 * <uni-disclosure>
 *   <div data-uni="disclosure">
 *     <h3><button data-element="Trigger">Shipping details</button></h3>
 *     <div data-element="Panel">Ships in two days.</div>
 *   </div>
 * </uni-disclosure>
 * ```
 */

import { disclosure } from '@uniaria/core/disclosure';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniDisclosureElement = UniElement<typeof disclosure>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniDisclosure:
  UniElementConstructor<typeof disclosure> | undefined =
  defineElement(disclosure);

declare global {
  interface HTMLElementTagNameMap {
    'uni-disclosure': UniDisclosureElement;
  }
}
