/** `@uniaria/vue/calendar`: Calendar's named composables, for `setup()`. */

import { calendar } from '@uniaria/core/calendar';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useCalendar` returns. */
export type CalendarHandle = BehaviorHandle<typeof calendar>;

/** `useBehavior(calendar, props)`: bind `ui.parts.<name>` onto each part. */
export const useCalendar: NamedHook<typeof calendar> = namedHook(
  'Calendar',
  calendar,
  {
    items: itemSupport,
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for Calendar: one value of its state, as a ref. */
export const useCalendarState: NamedStateHook<typeof calendar> =
  useBehaviorState;
