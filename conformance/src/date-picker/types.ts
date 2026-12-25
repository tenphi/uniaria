/**
 * DatePicker's props and public state, as the approved specs
 * (`packages/core/src/components/date-picker/spec.md` and `../dates.md`)
 * define them for one date. Ranges, times and presets come with step B.
 */

import type { CalendarProps, CalendarState } from '../calendar/types';
import type { DateFieldProps, DateFieldState } from '../date-field/types';

export interface DatePickerProps
  extends
    // Times are step B's.
    Omit<DateFieldProps, 'granularity' | 'hourCycle'>,
    Pick<
      CalendarProps,
      | 'month'
      | 'defaultMonth'
      | 'visibleMonths'
      | 'shouldPageByMonth'
      | 'allowsEmpty'
      | 'weekStartsOn'
      | 'weekdayFormat'
      | 'hasAdjacentDays'
      | 'hasFixedWeeks'
      | 'today'
      | 'timeZone'
      | 'previousLabel'
      | 'nextLabel'
      | 'monthLabel'
      | 'yearLabel'
      | 'selectedLabel'
    > {
  isOpen: boolean | undefined;
  defaultOpen: boolean;
  /** A press on the segments, or typing in them, opens the calendar too. */
  shouldOpenOnPress: boolean;
  shouldCloseOnSelect: boolean;
  /** The button's name, before the date. */
  buttonLabel: string;
  positionArea: string;
  positionTryFallbacks: string;
  shouldCloseOnInteractOutside: ((target: Element) => boolean) | undefined;
  shouldBlockOutsidePress: boolean | ((target: Element) => boolean);
}

export interface DatePickerState
  extends
    DateFieldState,
    Pick<
      CalendarState,
      'month' | 'heading' | 'dates' | 'canGoPrevious' | 'canGoNext'
    > {
  isOpen: boolean;
  isExiting: boolean;
}

/**
 * A date, with a time when `granularity` asks for one; a range's two ends,
 * start first, with `null` for a missing one; or `null` for none.
 */
export type DatePickerRangeValue =
  string | readonly [start: string | null, end: string | null] | null;

export interface DatePreset {
  readonly key: string;
  readonly value:
    DatePickerRangeValue | ((today: string) => DatePickerRangeValue);
}

/** Step B's: ranges, a date with a time, the clear button and presets. */
export interface FullDatePickerProps
  extends
    Omit<
      DatePickerProps,
      'value' | 'defaultValue' | 'onValueChange' | 'shouldCloseOnSelect'
    >,
    Pick<DateFieldProps, 'granularity' | 'hourCycle'>,
    Pick<
      CalendarProps,
      'minDays' | 'maxDays' | 'allowsUnavailableInRange' | 'rangeEndPrompt'
    > {
  selectionMode: 'single' | 'range';
  value: DatePickerRangeValue | undefined;
  defaultValue: DatePickerRangeValue;
  /** Unset: `true`, and `false` with a time. */
  shouldCloseOnSelect: boolean | undefined;
  defaultTime: string | readonly [string, string];
  presets: readonly DatePreset[];
  startLabel: string;
  endLabel: string;
  clearLabel: string;
}

export interface FullDatePickerState extends Omit<
  DatePickerState,
  'value' | 'problem'
> {
  value: DatePickerRangeValue;
  problem:
    DatePickerState['problem'] | 'rangeReversed' | 'tooShort' | 'tooLong';
}
