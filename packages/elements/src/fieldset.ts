/**
 * `@uniaria/elements/fieldset` — registers `<uni-fieldset>` on import. It
 * groups fields under a legend in a `<fieldset>`, and disables them
 * together.
 *
 * ```html
 * <uni-fieldset disabled>
 *   <fieldset data-uni="fieldset">
 *     <legend data-element="Legend">Billing address</legend>
 *     <p data-element="Description">Where we send the invoice</p>
 *     <uni-text-field name="billing-street">…</uni-text-field>
 *   </fieldset>
 * </uni-fieldset>
 * ```
 */

import { fieldset } from '@uniaria/core/fieldset';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniFieldsetElement = UniElement<typeof fieldset>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniFieldset: UniElementConstructor<typeof fieldset> | undefined =
  defineElement(fieldset);

declare global {
  interface HTMLElementTagNameMap {
    'uni-fieldset': UniFieldsetElement;
  }
}
