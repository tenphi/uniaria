/** `@uniaria/vue/combobox`: Combobox's named composables, for `setup()`. */

import { combobox } from '@uniaria/core/combobox';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useCombobox` returns. */
export type ComboboxHandle = BehaviorHandle<typeof combobox>;

/** `useBehavior(combobox, props)`: bind `ui.parts.<name>` onto each part. */
export const useCombobox: NamedHook<typeof combobox> = namedHook(
  'Combobox',
  combobox,
);

/** `useBehaviorState` for Combobox: one value of its state, as a ref. */
export const useComboboxState: NamedStateHook<typeof combobox> =
  useBehaviorState;
