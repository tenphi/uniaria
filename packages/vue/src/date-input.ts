/** `@uniaria/vue/date-input`: DateInput's named composables, for `setup()`. */

import { dateInput } from '@uniaria/core/date-input';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useDateInput` returns. */
export type DateInputHandle = BehaviorHandle<typeof dateInput>;

/** `useBehavior(dateInput, props)`: bind `ui.parts.<name>` onto each part. */
export const useDateInput: NamedHook<typeof dateInput> = namedHook(
  'DateInput',
  dateInput,
  {
    items: itemSupport,
  },
);

/** `useBehaviorState` for DateInput: one value of its state, as a ref. */
export const useDateInputState: NamedStateHook<typeof dateInput> =
  useBehaviorState;
