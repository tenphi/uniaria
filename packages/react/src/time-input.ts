/** `@uniaria/react/time-input`: TimeInput's named hooks. */

import { timeInput } from '@uniaria/core/time-input';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useTimeInput` returns. */
export type TimeInputHandle = BehaviorHandle<typeof timeInput>;

/** `useBehavior(timeInput, props)`: spread `ui.parts.<name>` onto each part. */
export const useTimeInput: NamedHook<typeof timeInput> = namedHook(
  'TimeInput',
  timeInput,
  {
    items: itemSupport,
  },
);

/** `useBehaviorState` for TimeInput: one value of its state. */
export const useTimeInputState: NamedStateHook<typeof timeInput> =
  useBehaviorState;
