/** `@uniaria/react/listbox`: Listbox's named hooks. */

import { listbox } from '@uniaria/core/listbox';

import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useListbox` returns. */
export type ListboxHandle = BehaviorHandle<typeof listbox>;

/** `useBehavior(listbox, props)`: spread `ui.parts.<name>` onto each part. */
export const useListbox: NamedCollectionHook<typeof listbox> = namedHook(
  'Listbox',
  listbox,
) as NamedCollectionHook<typeof listbox>;

/** `useBehaviorState` for Listbox: one value of its state. */
export const useListboxState: NamedStateHook<typeof listbox> = useBehaviorState;
