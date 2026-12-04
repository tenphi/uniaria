/** `@uniaria/react/combobox`: Combobox's named hooks. */

import { combobox } from '@uniaria/core/combobox';

import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useCombobox` returns. */
export type ComboboxHandle = BehaviorHandle<typeof combobox>;

/** `useBehavior(combobox, props)`: spread `ui.parts.<name>` onto each part. */
export const useCombobox: NamedCollectionHook<typeof combobox> = namedHook(
  'Combobox',
  combobox,
) as NamedCollectionHook<typeof combobox>;

/** `useBehaviorState` for Combobox: one value of its state. */
export const useComboboxState: NamedStateHook<typeof combobox> =
  useBehaviorState;
