/**
 * TimeField's props and public state, as the approved specs
 * (`packages/core/src/components/date-field/spec.md` and `../dates.md`)
 * define them.
 */

import type { DateChange } from '../date-field/types';

export type TimeSegmentType = 'hour' | 'minute' | 'second' | 'dayPeriod';

type SegmentTexts = Readonly<Partial<Record<TimeSegmentType, string>>>;

export interface TimeFieldProps {
  /** `HH:mm` or `HH:mm:ss`, or `null` for none. */
  value: string | null | undefined;
  defaultValue: string | null;
  granularity: 'minute' | 'second';
  hourCycle: 12 | 24 | undefined;
  minValue: string | undefined;
  maxValue: string | undefined;
  locale: string | undefined;
  segmentLabels: SegmentTexts;
  segmentPlaceholders: SegmentTexts;
  emptyLabel: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean | undefined;
  name: string | undefined;
  /** Called with each new value, as the adapter's consumers hear it. */
  onValueChange(value: string | null, details: DateChange): void;
}

export interface TimeFieldState {
  value: string | null;
  /** What each place in use holds, in order. */
  segments: readonly {
    readonly type: TimeSegmentType;
    readonly text: string;
    readonly isEmpty: boolean;
  }[];
  isPartial: boolean;
  problem: 'badInput' | 'rangeUnderflow' | 'rangeOverflow' | null;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  isRequired: boolean;
  isFocusWithin: boolean;
}
