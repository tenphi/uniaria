/** `@uniaria/react/time-field`: TimeField's named hooks. */

import { timeField } from '@uniaria/core/time-field';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useTimeField` returns. */
export type TimeFieldHandle = BehaviorHandle<typeof timeField>;

/** `useBehavior(timeField, props)`: spread `ui.parts.<name>` onto each part. */
export const useTimeField: NamedHook<typeof timeField> = namedHook(
  'TimeField',
  timeField,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for TimeField: one value of its state. */
export const useTimeFieldState: NamedStateHook<typeof timeField> =
  useBehaviorState;
