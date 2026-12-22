/**
 * `@uniaria/elements/toast-region` — registers `<uni-toast-region>` on
 * import: the region that shows the toasts of a queue
 * (`createToastQueue()`). The toasts are the consumer's elements, keyed by
 * `data-key` with the toast's id: render them on each `toastschange` event,
 * whose `detail` holds them, and keep the element of a toast that stays, so
 * its animation and the focus in it go on.
 *
 * ```html
 * <uni-toast-region>
 *   <div data-uni="toast-region"></div>
 * </uni-toast-region>
 * ```
 */

import { toastRegion } from '@uniaria/core/toast-region';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniToastRegionElement = UniElement<typeof toastRegion>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniToastRegion:
  UniElementConstructor<typeof toastRegion> | undefined =
  defineElement(toastRegion);

declare global {
  interface HTMLElementTagNameMap {
    'uni-toast-region': UniToastRegionElement;
  }
}
