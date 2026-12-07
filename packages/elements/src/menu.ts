/**
 * `@uniaria/elements/menu` — registers `<uni-menu>` on import: a button
 * that opens a menu. Its items and groups are the consumer's elements
 * inside the popup, keyed by `data-key`; without an `items` property it
 * reads them from the markup, as `<uni-menu-list>`. A press outside the
 * open menu only closes it, unless `block-outside-press="false"` lets it
 * act. `trigger-mode="longPress"` keeps the button's own press and opens
 * the menu on a long press. `close-on-select` closes it after every item;
 * keeping it open after every item takes the `shouldCloseOnSelect = false`
 * property, since without the attribute the menu follows its rules.
 *
 * ```html
 * <uni-menu>
 *   <button data-uni-part="menu-trigger">Actions</button>
 *   <div data-uni="menu">
 *     <div data-element="List">
 *       <div data-element="Item" data-key="rename">Rename</div>
 *       <div data-element="Item" data-key="duplicate">Duplicate</div>
 *       <hr />
 *       <div data-element="Item" data-key="delete">Delete</div>
 *     </div>
 *   </div>
 * </uni-menu>
 * ```
 */

import { menu } from '@uniaria/core/menu';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniMenuElement = UniElement<typeof menu>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniMenu: UniElementConstructor<typeof menu> | undefined =
  defineElement(menu);

declare global {
  interface HTMLElementTagNameMap {
    'uni-menu': UniMenuElement;
  }
}
