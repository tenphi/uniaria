/**
 * DateField's props and public state, as the approved specs
 * (`packages/core/src/components/date-field/spec.md` and `../dates.md`)
 * define them for dates. Times come with a later step of the Dates spec.
 */

import type { CalendarDateMatcher } from '../calendar/types';

export type DateSegmentType = 'year' | 'month' | 'day';

export type DateProblem =
  'badInput' | 'rangeUnderflow' | 'rangeOverflow' | 'unavailable';

type SegmentTexts = Readonly<Partial<Record<DateSegmentType, string>>>;

export interface DateFieldProps {
  /** `YYYY-MM-DD`, or `null` for none. */
  value: string | null | undefined;
  defaultValue: string | null;
  minValue: string | undefined;
  maxValue: string | undefined;
  unavailableDates:
    readonly CalendarDateMatcher[] | ((date: string) => boolean) | undefined;
  locale: string | undefined;
  segmentLabels: SegmentTexts;
  segmentPlaceholders: SegmentTexts;
  emptyLabel: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean | undefined;
  name: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  /** Called with each new value, as the adapter's consumers hear it. */
  onValueChange(value: string | null, details: DateChange): void;
}

/** What a change says about itself (the change details spec). */
export interface DateChange {
  readonly reason: string;
  readonly source: string;
  cancel(): void;
}

export interface DateFieldState {
  value: string | null;
  /** What each place holds, in order. */
  segments: readonly {
    readonly type: DateSegmentType;
    readonly text: string;
    readonly isEmpty: boolean;
  }[];
  isPartial: boolean;
  problem: DateProblem | null;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  isRequired: boolean;
  isFocusWithin: boolean;
}
