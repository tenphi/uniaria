/** `@uniaria/react/checkbox-group`: CheckboxGroup's named hooks. */

import { checkboxGroup } from '@uniaria/core/checkbox-group';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useCheckboxGroup` returns. */
export type CheckboxGroupHandle = BehaviorHandle<typeof checkboxGroup>;

/** `useBehavior(checkboxGroup, props)`: spread `ui.parts.<name>` onto each part. */
export const useCheckboxGroup: NamedHook<typeof checkboxGroup> = namedHook(
  'CheckboxGroup',
  checkboxGroup,
  { owners: ownerSupport },
);

/** `useBehaviorState` for CheckboxGroup: one value of its state. */
export const useCheckboxGroupState: NamedStateHook<typeof checkboxGroup> =
  useBehaviorState;
