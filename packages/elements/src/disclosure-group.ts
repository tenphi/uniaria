/**
 * `@uniaria/elements/disclosure-group` — registers `<uni-disclosure-group>`
 * on import: an accordion. Its disclosures are `<uni-disclosure>` elements
 * (`@uniaria/elements/disclosure`) with a `value`; one without stays on its
 * own. `default-value` takes the expanded values as JSON, `multiple` lets
 * several stay expanded, and `collapsible="false"` keeps the expanded one
 * from collapsing.
 *
 * ```html
 * <uni-disclosure-group default-value='["shipping"]'>
 *   <div data-uni="disclosure-group">
 *     <uni-disclosure value="shipping">
 *       <div data-uni="disclosure">
 *         <h3><button data-element="Trigger">Shipping</button></h3>
 *         <div data-element="Panel">Ships in two days.</div>
 *       </div>
 *     </uni-disclosure>
 *     <uni-disclosure value="returns">
 *       <div data-uni="disclosure">
 *         <h3><button data-element="Trigger">Returns</button></h3>
 *         <div data-element="Panel">Free within 30 days.</div>
 *       </div>
 *     </uni-disclosure>
 *   </div>
 * </uni-disclosure-group>
 * ```
 */

import { disclosureGroup } from '@uniaria/core/disclosure-group';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniDisclosureGroupElement = UniElement<typeof disclosureGroup>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniDisclosureGroup:
  UniElementConstructor<typeof disclosureGroup> | undefined =
  defineElement(disclosureGroup);

declare global {
  interface HTMLElementTagNameMap {
    'uni-disclosure-group': UniDisclosureGroupElement;
  }
}
