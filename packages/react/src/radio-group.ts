/** `@uniaria/react/radio-group`: RadioGroup's named hooks. */

import { radioGroup } from '@uniaria/core/radio-group';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useRadioGroup` returns. */
export type RadioGroupHandle = BehaviorHandle<typeof radioGroup>;

/** `useBehavior(radioGroup, props)`: spread `ui.parts.<name>` onto each part. */
export const useRadioGroup: NamedHook<typeof radioGroup> = namedHook(
  'RadioGroup',
  radioGroup,
  { owners: ownerSupport },
);

/** `useBehaviorState` for RadioGroup: one value of its state. */
export const useRadioGroupState: NamedStateHook<typeof radioGroup> =
  useBehaviorState;
