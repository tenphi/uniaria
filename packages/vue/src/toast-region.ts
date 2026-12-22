/** `@uniaria/vue/toast-region`: ToastRegion's named composables, for `setup()`. */

import { toastRegion } from '@uniaria/core/toast-region';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useToastRegion` returns. */
export type ToastRegionHandle = BehaviorHandle<typeof toastRegion>;

/**
 * `useBehavior(toastRegion, props)`: bind `ui.parts.root` onto the region,
 * which is always rendered, and `ui.getItemProps(part, toast.id)` onto each
 * toast of the `toasts` state and what is in it.
 */
export const useToastRegion: NamedCollectionHook<typeof toastRegion> =
  namedHook('ToastRegion', toastRegion, {
    items: itemSupport,
  }) as NamedCollectionHook<typeof toastRegion>;

/** `useBehaviorState` for ToastRegion: one value of its state, as a
 * ref. */
export const useToastRegionState: NamedStateHook<typeof toastRegion> =
  useBehaviorState;
