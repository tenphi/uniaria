/** `@uniaria/vue/combobox`: Combobox's named composables, for `setup()`. */

import { combobox } from '@uniaria/core/combobox';

import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useCombobox` returns. */
export type ComboboxHandle = BehaviorHandle<typeof combobox>;

/** `useBehavior(combobox, props)`: bind `ui.parts.<name>` onto each part. */
export const useCombobox: NamedCollectionHook<typeof combobox> = namedHook(
  'Combobox',
  combobox,
) as NamedCollectionHook<typeof combobox>;

/** `useBehaviorState` for Combobox: one value of its state, as a ref. */
export const useComboboxState: NamedStateHook<typeof combobox> =
  useBehaviorState;
