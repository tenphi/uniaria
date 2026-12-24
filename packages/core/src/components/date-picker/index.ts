/**
 * `@uniaria/core/date-picker` — the DatePicker definition. Render it with
 * `useBehavior(datePicker, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-date-picker>` element from
 * `@uniaria/elements/date-picker`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { datePicker } from './date-picker';

export { datePicker } from './date-picker';
export type {
  DatePickerProblem,
  DatePickerSelectionMode,
  DatePickerValue,
  DatePickerValueOf,
  DatePreset,
} from './date-picker';
export type {
  DateProblem,
  DateSegment,
  SegmentTexts,
} from '../date-input/control';
export type { SegmentType } from '../date-input/segments';
export type { DateMatcher, UnavailableDates } from '../../collections';

export type DatePickerProps = PropsOf<typeof datePicker>;
export type DatePickerState = StateOf<typeof datePicker>;
