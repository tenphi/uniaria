/**
 * Calendar's props and public state, as the approved specs
 * (`packages/core/src/components/calendar/spec.md` and `../dates.md`) define
 * them: one date, several or a range, one month or more, limits and
 * unavailable dates.
 */

/**
 * One date, a sorted list of them, or a range's two ends, start first;
 * `null` for none: `YYYY-MM-DD`.
 */
export type CalendarValue = string | readonly string[] | null;

export type CalendarDateMatcher =
  | string
  | { readonly start: string; readonly end: string }
  | { readonly weekdays: readonly number[] };

export interface CalendarProps {
  selectionMode: 'single' | 'multiple' | 'range';
  value: CalendarValue | undefined;
  defaultValue: CalendarValue;
  /** The month shown, `YYYY-MM`. */
  month: string | undefined;
  defaultMonth: string;
  minValue: string | undefined;
  maxValue: string | undefined;
  unavailableDates:
    readonly CalendarDateMatcher[] | ((date: string) => boolean) | undefined;
  visibleMonths: number;
  shouldPageByMonth: boolean;
  /** A range's length, both ends counted. */
  minDays: number | undefined;
  maxDays: number | undefined;
  allowsUnavailableInRange: boolean;
  allowsEmpty: boolean;
  /** 0 is Sunday. */
  weekStartsOn: number | undefined;
  weekdayFormat: 'narrow' | 'short' | 'long';
  hasAdjacentDays: boolean;
  hasFixedWeeks: boolean;
  today: string | undefined;
  timeZone: string | undefined;
  locale: string | undefined;
  previousLabel: string;
  nextLabel: string;
  monthLabel: string;
  yearLabel: string;
  rangeEndPrompt: string;
  /**
   * Ends a selected day's name on Apple's devices, and on Windows that of a
   * grid's only selected day.
   */
  selectedLabel: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  name: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
}

export interface CalendarState {
  value: CalendarValue;
  month: string;
  /** The heading's text. */
  heading: string;
  /** The date in each place, 42 for a month, `null` for an empty one. */
  dates: readonly (string | null)[];
  /** The range as it would be if the hovered or focused day were picked. */
  preview: readonly [string, string] | null;
  canGoPrevious: boolean;
  canGoNext: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
}
