/**
 * `@uniaria/elements/tabs` — registers `<uni-tabs>` on import. Its tabs and
 * panels are the consumer's elements, keyed by `data-key`; without an
 * `items` property it reads the tabs from the markup, in document order, and
 * again when the markup changes, so tabs a script adds join them. Disabled
 * tabs go in `disabled-keys`. A panel whose key has no tab is left alone, so
 * it shows until its tab exists.
 *
 * ```html
 * <uni-tabs default-value="pnpm">
 *   <div data-uni="tabs">
 *     <div data-element="List" aria-label="Installation">
 *       <button data-element="Tab" data-key="npm">npm</button>
 *       <button data-element="Tab" data-key="pnpm">pnpm</button>
 *     </div>
 *     <div data-element="Panel" data-key="npm">Run <code>npm install</code>.</div>
 *     <div data-element="Panel" data-key="pnpm">Run <code>pnpm add</code>.</div>
 *   </div>
 * </uni-tabs>
 * ```
 */

import { tabs } from '@uniaria/core/tabs';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniTabsElement = UniElement<typeof tabs>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniTabs: UniElementConstructor<typeof tabs> | undefined =
  defineElement(tabs);

declare global {
  interface HTMLElementTagNameMap {
    'uni-tabs': UniTabsElement;
  }
}
