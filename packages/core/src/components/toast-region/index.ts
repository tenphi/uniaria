/**
 * `@uniaria/core/toast-region` — the ToastRegion definition and the queue it
 * shows. Create a queue with `createToastQueue()` and add toasts to it from
 * anywhere; render the region with `useBehavior(toastRegion, { queue })` and
 * `getItemProps(part, id)` from `@uniaria/react`, or the
 * `<uni-toast-region>` element from `@uniaria/elements/toast-region`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { toastRegion } from './toast-region';

export { createToastQueue } from './queue';
export type { Toast, ToastAction, ToastOptions, ToastQueue } from './queue';
export type { ToastSwipeDirection } from './swipes';
export { toastRegion } from './toast-region';
export type { ToastDismissal, ToastDismissReason } from './toast-region';

export type ToastRegionProps = PropsOf<typeof toastRegion>;
export type ToastRegionState = StateOf<typeof toastRegion>;
