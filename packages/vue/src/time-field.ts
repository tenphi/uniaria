/** `@uniaria/vue/time-field`: TimeField's named composables, for `setup()`. */

import { timeField } from '@uniaria/core/time-field';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useTimeField` returns. */
export type TimeFieldHandle = BehaviorHandle<typeof timeField>;

/** `useBehavior(timeField, props)`: bind `ui.parts.<name>` onto each part. */
export const useTimeField: NamedHook<typeof timeField> = namedHook(
  'TimeField',
  timeField,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for TimeField: one value of its state, as a ref. */
export const useTimeFieldState: NamedStateHook<typeof timeField> =
  useBehaviorState;
