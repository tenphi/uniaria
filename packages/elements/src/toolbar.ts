/**
 * `@uniaria/elements/toolbar` — registers `<uni-toolbar>` on import. Its
 * controls are the consumer's elements, in any markup inside the root,
 * UniAria elements included: Tab enters at one of them and the arrow keys
 * move between them. A `<uni-toolbar>` inside another becomes a group of
 * it. `focus()` on the host moves focus into the toolbar, as Tab does.
 *
 * ```html
 * <uni-toolbar>
 *   <div data-uni="toolbar" aria-label="Text formatting">
 *     <uni-toggle-button>
 *       <button data-uni="toggle-button">Bold</button>
 *     </uni-toggle-button>
 *     <uni-toggle-button>
 *       <button data-uni="toggle-button">Italic</button>
 *     </uni-toggle-button>
 *     <div role="separator" aria-orientation="vertical"></div>
 *     <uni-button><button data-uni="button">Copy</button></uni-button>
 *   </div>
 * </uni-toolbar>
 * ```
 */

import { toolbar } from '@uniaria/core/toolbar';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniToolbarElement = UniElement<typeof toolbar>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniToolbar: UniElementConstructor<typeof toolbar> | undefined =
  defineElement(toolbar);

declare global {
  interface HTMLElementTagNameMap {
    'uni-toolbar': UniToolbarElement;
  }
}
