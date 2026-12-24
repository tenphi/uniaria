/** `@uniaria/vue/time-input`: TimeInput's named composables, for `setup()`. */

import { timeInput } from '@uniaria/core/time-input';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useTimeInput` returns. */
export type TimeInputHandle = BehaviorHandle<typeof timeInput>;

/** `useBehavior(timeInput, props)`: bind `ui.parts.<name>` onto each part. */
export const useTimeInput: NamedHook<typeof timeInput> = namedHook(
  'TimeInput',
  timeInput,
  {
    items: itemSupport,
  },
);

/** `useBehaviorState` for TimeInput: one value of its state, as a ref. */
export const useTimeInputState: NamedStateHook<typeof timeInput> =
  useBehaviorState;
