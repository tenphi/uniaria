/** `@uniaria/react/checkbox`: Checkbox's named hooks. */

import { checkbox } from '@uniaria/core/checkbox';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useCheckbox` returns. */
export type CheckboxHandle = BehaviorHandle<typeof checkbox>;

/** `useBehavior(checkbox, props)`: spread `ui.parts.<name>` onto each part. */
export const useCheckbox: NamedHook<typeof checkbox> = namedHook(
  'Checkbox',
  checkbox,
);

/** `useBehaviorState` for Checkbox: one value of its state. */
export const useCheckboxState: NamedStateHook<typeof checkbox> =
  useBehaviorState;
