/**
 * `@uniaria/core/calendar` — the Calendar definition. Render it with
 * `useBehavior(calendar, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-calendar>` element from
 * `@uniaria/elements/calendar`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { calendar } from './calendar';

export { calendar } from './calendar';
export type {
  CalendarSelectionMode,
  CalendarValue,
  CalendarValueOf,
} from './calendar';
export type { WeekdayFormat } from './names';
export type { DateMatcher, UnavailableDates } from '../../collections';

export type CalendarProps = PropsOf<typeof calendar>;
export type CalendarState = StateOf<typeof calendar>;
