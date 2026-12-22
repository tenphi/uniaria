/** `@uniaria/vue/radio-group`: RadioGroup's named composables, for `setup()`. */

import { radioGroup } from '@uniaria/core/radio-group';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useRadioGroup` returns. */
export type RadioGroupHandle = BehaviorHandle<typeof radioGroup>;

/** `useBehavior(radioGroup, props)`: bind `ui.parts.<name>` onto each part. */
export const useRadioGroup: NamedHook<typeof radioGroup> = namedHook(
  'RadioGroup',
  radioGroup,
  { owners: ownerSupport },
);

/** `useBehaviorState` for RadioGroup: one value of its state, as a ref. */
export const useRadioGroupState: NamedStateHook<typeof radioGroup> =
  useBehaviorState;
