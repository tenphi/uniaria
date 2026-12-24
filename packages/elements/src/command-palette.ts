/**
 * `@uniaria/elements/command-palette` — registers `<uni-command-palette>` on
 * import: a command list in a dialog, opened by its button, by its
 * `shortcut` or with `open()`. Its commands are read from the markup as
 * `<uni-command-list>`'s are.
 *
 * ```html
 * <uni-command-palette shortcut="mod+k">
 *   <button data-uni-part="command-palette-trigger">Search</button>
 *   <dialog data-uni="command-palette">
 *     <h2 data-element="Title">Commands</h2>
 *     <input data-element="Input" type="search" />
 *     <div data-element="List">
 *       <div data-element="Item" data-key="new-file">New file</div>
 *       <a data-element="Item" data-key="docs" data-href="/docs">Docs</a>
 *     </div>
 *     <p data-element="Empty">No commands match.</p>
 *   </dialog>
 * </uni-command-palette>
 * ```
 */

import { commandPalette } from '@uniaria/core/command-palette';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniCommandPaletteElement = UniElement<typeof commandPalette>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniCommandPalette:
  UniElementConstructor<typeof commandPalette> | undefined =
  defineElement(commandPalette);

declare global {
  interface HTMLElementTagNameMap {
    'uni-command-palette': UniCommandPaletteElement;
  }
}
