/**
 * `@uniaria/elements/command-list` — registers `<uni-command-list>` on
 * import: a search field over a list of commands. The commands and groups
 * are the consumer's elements, keyed by `data-key`; without an `items`
 * property it reads them from the markup, as `<uni-menu-list>` does, with a
 * link's address in `data-href` (UniAria writes the command's `href`) and a
 * shortcut in `data-shortcut`. Typing filters by a command's `ItemLabel`,
 * else by its text without the description, the shortcut and the extras, or
 * by its `data-text-value`. A `Page` part with a command's key holds the
 * commands of the page that command opens.
 *
 * ```html
 * <uni-command-list>
 *   <label data-element="Label">Search commands</label>
 *   <input data-element="Input" type="search" />
 *   <div data-element="List">
 *     <div data-element="Item" data-key="new-file" data-shortcut="mod+n">
 *       New file
 *       <kbd data-element="ItemShortcut" data-key="new-file">⌘N</kbd>
 *     </div>
 *     <a data-element="Item" data-key="docs" data-href="/docs">Docs</a>
 *   </div>
 *   <p data-element="Empty">No commands match.</p>
 * </uni-command-list>
 * ```
 */

import { commandList } from '@uniaria/core/command-list';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniCommandListElement = UniElement<typeof commandList>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniCommandList:
  UniElementConstructor<typeof commandList> | undefined =
  defineElement(commandList);

declare global {
  interface HTMLElementTagNameMap {
    'uni-command-list': UniCommandListElement;
  }
}
