/**
 * `@uniaria/elements/tree` — registers `<uni-tree>` on import: a
 * hierarchical list whose rows open and close. Its rows are the consumer's
 * elements, keyed by `data-key`, every one a direct child of the tree;
 * without an `items` property it reads them from the markup, where a row
 * with a `data-level` deeper than the row before it is that row's child
 * (1 when it has none), and a link's address is in `data-href` (UniAria
 * writes the row's `href`). A branch whose children aren't loaded yet needs
 * the `items` property.
 *
 * ```html
 * <uni-tree default-expanded-keys='["docs"]' selection-mode="single">
 *   <div data-uni="tree" aria-label="Files">
 *     <div data-element="Item" data-key="docs" data-level="1">
 *       <span data-element="ItemToggle" data-key="docs"></span>
 *       <span data-element="ItemLabel" data-key="docs">Docs</span>
 *     </div>
 *     <div data-element="Item" data-key="guide" data-level="2">
 *       <span data-element="ItemLabel" data-key="guide">Guide</span>
 *     </div>
 *     <div data-element="Item" data-key="readme" data-level="1">
 *       <span data-element="ItemLabel" data-key="readme">Readme</span>
 *     </div>
 *   </div>
 * </uni-tree>
 * ```
 */

import { tree } from '@uniaria/core/tree';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniTreeElement = UniElement<typeof tree>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniTree: UniElementConstructor<typeof tree> | undefined =
  defineElement(tree);

declare global {
  interface HTMLElementTagNameMap {
    'uni-tree': UniTreeElement;
  }
}
