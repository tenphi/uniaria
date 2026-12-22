/** `@uniaria/vue/checkbox-group`: CheckboxGroup's named composables, for `setup()`. */

import { checkboxGroup } from '@uniaria/core/checkbox-group';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useCheckboxGroup` returns. */
export type CheckboxGroupHandle = BehaviorHandle<typeof checkboxGroup>;

/** `useBehavior(checkboxGroup, props)`: bind `ui.parts.<name>` onto each part. */
export const useCheckboxGroup: NamedHook<typeof checkboxGroup> = namedHook(
  'CheckboxGroup',
  checkboxGroup,
  { owners: ownerSupport },
);

/** `useBehaviorState` for CheckboxGroup: one value of its state, as a ref. */
export const useCheckboxGroupState: NamedStateHook<typeof checkboxGroup> =
  useBehaviorState;
