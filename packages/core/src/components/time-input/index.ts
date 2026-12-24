/**
 * `@uniaria/core/time-input` — the TimeInput definition: a time of day typed
 * in segments, without a label. TimeField is Field around it. Compose it
 * with `ctx.use()`, or render it with `useBehavior(timeInput, props)`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { timeInput } from './time-input';

export { timeInput } from './time-input';
export type { DateSegment, SegmentTexts } from '../date-input/control';
export type { HourCycle, SegmentType } from '../date-input/segments';

export type TimeInputProps = PropsOf<typeof timeInput>;
export type TimeInputState = StateOf<typeof timeInput>;
