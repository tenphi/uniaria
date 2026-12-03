/** `@uniaria/react/combobox`: Combobox's named hooks. */

import { combobox } from '@uniaria/core/combobox';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useCombobox` returns. */
export type ComboboxHandle = BehaviorHandle<typeof combobox>;

/** `useBehavior(combobox, props)`: spread `ui.parts.<name>` onto each part. */
export const useCombobox: NamedHook<typeof combobox> = namedHook(
  'Combobox',
  combobox,
);

/** `useBehaviorState` for Combobox: one value of its state. */
export const useComboboxState: NamedStateHook<typeof combobox> =
  useBehaviorState;
