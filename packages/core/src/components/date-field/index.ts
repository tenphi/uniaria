/**
 * `@uniaria/core/date-field` — the DateField definition. Render it with
 * `useBehavior(dateField, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-date-field>` element from
 * `@uniaria/elements/date-field`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { dateField } from './date-field';

export { dateField } from './date-field';
export type {
  DateProblem,
  DateSegment,
  SegmentTexts,
} from '../date-input/control';
export type {
  Granularity,
  HourCycle,
  SegmentType,
} from '../date-input/segments';
export type { DateMatcher, UnavailableDates } from '../../collections';

export type DateFieldProps = PropsOf<typeof dateField>;
export type DateFieldState = StateOf<typeof dateField>;
