/**
 * `@uniaria/core/date-input` — the DateInput definition: a date typed in
 * segments, without a label. DateField is Field around it. Compose it with
 * `ctx.use()`, or render it with `useBehavior(dateInput, props)`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { dateInput } from './date-input';

export { dateInput } from './date-input';
export type { DateProblem, DateSegment, SegmentTexts } from './control';
export type { Granularity, HourCycle, SegmentType } from './segments';
export type { DateMatcher, UnavailableDates } from '../../collections';

export type DateInputProps = PropsOf<typeof dateInput>;
export type DateInputState = StateOf<typeof dateInput>;
