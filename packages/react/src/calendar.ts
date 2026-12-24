/** `@uniaria/react/calendar`: Calendar's named hooks. */

import { calendar } from '@uniaria/core/calendar';
import type {
  CalendarSelectionMode,
  CalendarValueOf,
} from '@uniaria/core/calendar';

import { itemSupport } from './items';
import type { NamedStateHook, ReportingProps } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle, BehaviorProps } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useCalendar` returns. */
export type CalendarHandle = BehaviorHandle<typeof calendar>;

/** What `useCalendar` takes: `selectionMode` says what `onValueChange` gets. */
type Props<M extends CalendarSelectionMode> = Omit<
  ReportingProps<BehaviorProps<typeof calendar>, CalendarValueOf<M>>,
  'selectionMode'
> & { readonly selectionMode?: M | undefined };

/** `useBehavior(calendar, props)`: spread `ui.parts.<name>` onto each part. */
export const useCalendar: <M extends CalendarSelectionMode = 'single'>(
  props?: Props<M>,
) => CalendarHandle = namedHook('Calendar', calendar, {
  items: itemSupport,
  owners: ownerSupport,
}) as (props?: object) => CalendarHandle;

/** `useBehaviorState` for Calendar: one value of its state. */
export const useCalendarState: NamedStateHook<typeof calendar> =
  useBehaviorState;
