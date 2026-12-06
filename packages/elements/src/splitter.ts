/**
 * `@uniaria/elements/splitter` — registers `<uni-splitter>` on import. Its
 * panels and handles are the consumer's elements, keyed by `data-key`, each
 * handle by the panel before it. Without a `panels` property it reads the
 * panels from the markup, in document order, and again when the markup
 * changes: the sizes from `data-default-size`, `data-min-size`,
 * `data-max-size` and `data-collapsed-size` (`"30"` is 30 percent,
 * `"240px"` and `"16rem"` keep their unit), and `data-collapsible` and
 * `data-keep-size`.
 *
 * ```html
 * <uni-splitter>
 *   <div data-uni="splitter">
 *     <nav data-element="Panel" data-key="files" data-default-size="240px"
 *       data-min-size="160px" data-collapsible data-keep-size>…</nav>
 *     <div data-element="Handle" data-key="files" aria-label="Files"></div>
 *     <main data-element="Panel" data-key="editor" data-min-size="30">…</main>
 *   </div>
 * </uni-splitter>
 * ```
 */

import { splitter } from '@uniaria/core/splitter';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniSplitterElement = UniElement<typeof splitter>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniSplitter: UniElementConstructor<typeof splitter> | undefined =
  defineElement(splitter);

declare global {
  interface HTMLElementTagNameMap {
    'uni-splitter': UniSplitterElement;
  }
}
