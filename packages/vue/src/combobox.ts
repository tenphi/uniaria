/** `@uniaria/vue/combobox`: Combobox's named composables, for `setup()`. */

import { combobox } from '@uniaria/core/combobox';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useCombobox` returns. */
export type ComboboxHandle = BehaviorHandle<typeof combobox>;

/** `useBehavior(combobox, props)`: bind `ui.parts.<name>` onto each part. */
export const useCombobox: NamedCollectionHook<typeof combobox> = namedHook(
  'Combobox',
  combobox,
  { items: itemSupport, owners: ownerSupport },
) as NamedCollectionHook<typeof combobox>;

/** `useBehaviorState` for Combobox: one value of its state, as a ref. */
export const useComboboxState: NamedStateHook<typeof combobox> =
  useBehaviorState;
