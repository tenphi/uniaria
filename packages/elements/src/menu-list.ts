/**
 * `@uniaria/elements/menu-list` — registers `<uni-menu-list>` on import: a
 * menu with no popup. Its items and groups are the consumer's elements,
 * keyed by `data-key`; without an `items` property it reads them from the
 * markup, as `<uni-listbox>`, with a link's address in `data-href` (UniAria
 * writes the item's `href`) and a shortcut in `data-shortcut`. A group's
 * own selection mode needs the `items` property; the markup gives every
 * group the list's `selection-mode`.
 *
 * ```html
 * <uni-menu-list>
 *   <div data-uni="menu-list" aria-label="Actions">
 *     <div data-element="Item" data-key="rename" data-shortcut="F2">
 *       <span data-element="ItemLabel" data-key="rename">Rename</span>
 *       <kbd data-element="ItemShortcut" data-key="rename">F2</kbd>
 *     </div>
 *     <div data-element="Item" data-key="duplicate">Duplicate</div>
 *     <a data-element="Item" data-key="docs" data-href="/docs">Docs</a>
 *   </div>
 * </uni-menu-list>
 * ```
 */

import { menuList } from '@uniaria/core/menu-list';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniMenuListElement = UniElement<typeof menuList>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniMenuList: UniElementConstructor<typeof menuList> | undefined =
  defineElement(menuList);

declare global {
  interface HTMLElementTagNameMap {
    'uni-menu-list': UniMenuListElement;
  }
}
