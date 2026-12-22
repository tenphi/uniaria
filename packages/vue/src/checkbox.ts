/** `@uniaria/vue/checkbox`: Checkbox's named composables, for `setup()`. */

import { checkbox } from '@uniaria/core/checkbox';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useCheckbox` returns. */
export type CheckboxHandle = BehaviorHandle<typeof checkbox>;

/** `useBehavior(checkbox, props)`: bind `ui.parts.<name>` onto each part. */
export const useCheckbox: NamedHook<typeof checkbox> = namedHook(
  'Checkbox',
  checkbox,
  { owners: ownerSupport },
);

/** `useBehaviorState` for Checkbox: one value of its state, as a ref. */
export const useCheckboxState: NamedStateHook<typeof checkbox> =
  useBehaviorState;
