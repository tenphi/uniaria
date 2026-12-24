/** `@uniaria/vue/calendar`: Calendar's named composables, for `setup()`. */

import type { PropsOf } from '@uniaria/core';
import { calendar } from '@uniaria/core/calendar';
import type {
  CalendarSelectionMode,
  CalendarValueOf,
} from '@uniaria/core/calendar';
import type { MaybeRefOrGetter } from 'vue';

import { itemSupport } from './items';
import type { NamedStateHook, ReportingProps } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useCalendar` returns. */
export type CalendarHandle = BehaviorHandle<typeof calendar>;

/** What `useCalendar` takes: `selectionMode` says what `onValueChange` gets. */
type Props<M extends CalendarSelectionMode> = Omit<
  ReportingProps<PropsOf<typeof calendar, Event>, CalendarValueOf<M>>,
  'selectionMode'
> & { readonly selectionMode?: M | undefined };

/** `useBehavior(calendar, props)`: bind `ui.parts.<name>` onto each part. */
export const useCalendar: <M extends CalendarSelectionMode = 'single'>(
  props?: MaybeRefOrGetter<Props<M>>,
) => CalendarHandle = namedHook('Calendar', calendar, {
  items: itemSupport,
  owners: ownerSupport,
}) as (props?: object) => CalendarHandle;

/** `useBehaviorState` for Calendar: one value of its state, as a ref. */
export const useCalendarState: NamedStateHook<typeof calendar> =
  useBehaviorState;
