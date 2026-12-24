/**
 * `@uniaria/elements/drawer` — registers `<uni-drawer>` on import. It wraps the
 * trigger and the `<dialog>`, as `<uni-dialog>` does. `side` is the edge it
 * comes from (`bottom` without one, `none` for a plain dialog), and
 * `drag-disabled` turns off dragging. `snap-points` are the sizes it rests at,
 * with spaces between: `50% full`. Name its handle then: it is a slider.
 *
 * ```html
 * <uni-drawer>
 *   <button data-uni-part="drawer-trigger">Filters</button>
 *   <dialog data-uni="drawer">
 *     <div data-element="Handle"></div>
 *     <h2 data-element="Title">Filters</h2>
 *     <button data-element="Close">Done</button>
 *   </dialog>
 * </uni-drawer>
 * ```
 */

import { drawer } from '@uniaria/core/drawer';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniDrawerElement = UniElement<typeof drawer>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniDrawer: UniElementConstructor<typeof drawer> | undefined =
  defineElement(drawer);

declare global {
  interface HTMLElementTagNameMap {
    'uni-drawer': UniDrawerElement;
  }
}
