/**
 * `@uniaria/core/time-field` — the TimeField definition. Render it with
 * `useBehavior(timeField, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-time-field>` element from
 * `@uniaria/elements/time-field`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { timeField } from './time-field';

export { timeField } from './time-field';
export type { DateSegment, SegmentTexts } from '../date-input/control';
export type { HourCycle, SegmentType } from '../date-input/segments';

export type TimeFieldProps = PropsOf<typeof timeField>;
export type TimeFieldState = StateOf<typeof timeField>;
