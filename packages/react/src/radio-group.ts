/** `@uniaria/react/radio-group`: RadioGroup's named hooks. */

import { radioGroup } from '@uniaria/core/radio-group';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useRadioGroup` returns. */
export type RadioGroupHandle = BehaviorHandle<typeof radioGroup>;

/** `useBehavior(radioGroup, props)`: spread `ui.parts.<name>` onto each part. */
export const useRadioGroup: NamedHook<typeof radioGroup> = namedHook(
  'RadioGroup',
  radioGroup,
);

/** `useBehaviorState` for RadioGroup: one value of its state. */
export const useRadioGroupState: NamedStateHook<typeof radioGroup> =
  useBehaviorState;
