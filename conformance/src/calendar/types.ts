/**
 * Calendar's props and public state, as the approved specs
 * (`packages/core/src/components/calendar/spec.md` and `../dates.md`) define
 * them for step 1: one date or several, one month, limits and unavailable
 * dates.
 */

/** One date, a sorted list of them, or `null` for none: `YYYY-MM-DD`. */
export type CalendarValue = string | readonly string[] | null;

export type CalendarDateMatcher =
  | string
  | { readonly start: string; readonly end: string }
  | { readonly weekdays: readonly number[] };

export interface CalendarProps {
  selectionMode: 'single' | 'multiple';
  value: CalendarValue | undefined;
  defaultValue: CalendarValue;
  /** The month shown, `YYYY-MM`. */
  month: string | undefined;
  defaultMonth: string;
  minValue: string | undefined;
  maxValue: string | undefined;
  unavailableDates:
    readonly CalendarDateMatcher[] | ((date: string) => boolean) | undefined;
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
  /** The date in each of the 42 places, `null` for an empty one. */
  dates: readonly (string | null)[];
  canGoPrevious: boolean;
  canGoNext: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
}
