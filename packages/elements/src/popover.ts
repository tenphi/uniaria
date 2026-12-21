/**
 * `@uniaria/elements/popover` — registers `<uni-popover>` on import. It
 * wraps the trigger and the popover. `non-modal` keeps the page exposed and
 * lets a press outside act; `dismissable="false"`, `restore-focus="false"`
 * and `block-outside-press="false"` turn off what is on by default;
 * `position-area` and `position-try-fallbacks` take CSS values and place it
 * in script mode, the default (`configure` in `@uniaria/core/dom`; in CSS
 * mode the page's CSS places it). `shouldCloseOnInteractOutside` is a
 * property only, and the `shouldBlockOutsidePress` property also takes a
 * function. `inline` makes the root plain content, as a responsive drawer
 * on wide screens. Native markup works before the element is defined and
 * through UniAria after: the root's `popover` is `manual` while it runs,
 * and buttons whose `popovertarget` names the root act through the state.
 *
 * ```html
 * <uni-popover position-area="bottom span-right">
 *   <button data-uni-part="popover-trigger">Size</button>
 *   <div data-uni="popover">
 *     <div data-element="Arrow"></div>
 *     <label>Width <input /></label>
 *     <button data-element="Close">Apply</button>
 *   </div>
 * </uni-popover>
 * ```
 */

import { popover } from '@uniaria/core/popover';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniPopoverElement = UniElement<typeof popover>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniPopover: UniElementConstructor<typeof popover> | undefined =
  defineElement(popover);

declare global {
  interface HTMLElementTagNameMap {
    'uni-popover': UniPopoverElement;
  }
}
