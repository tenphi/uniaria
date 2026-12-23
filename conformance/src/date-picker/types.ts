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
}
