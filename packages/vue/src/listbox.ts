/** `@uniaria/vue/listbox`: Listbox's named composables, for `setup()`. */

import { listbox } from '@uniaria/core/listbox';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useListbox` returns. */
export type ListboxHandle = BehaviorHandle<typeof listbox>;

/** `useBehavior(listbox, props)`: bind `ui.parts.<name>` onto each part. */
export const useListbox: NamedCollectionHook<typeof listbox> = namedHook(
  'Listbox',
  listbox,
  { items: itemSupport },
) as NamedCollectionHook<typeof listbox>;

/** `useBehaviorState` for Listbox: one value of its state, as a ref. */
export const useListboxState: NamedStateHook<typeof listbox> = useBehaviorState;
