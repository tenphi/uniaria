/**
 * Progress's and Meter's props and public state, from the approved Progress
 * and Meter spec (`packages/core/src/components/progress/spec.md`).
 */

export interface GaugeTextDetails {
  formatted: string;
  percent: number | null;
  minValue: number;
  maxValue: number;
}

/** What both take. A Meter's value is never `null`. */
export interface GaugeProps {
  value: number | null;
  defaultValue: number | null;
  minValue: number;
  maxValue: number;
  formatOptions: Intl.NumberFormatOptions;
  locale: string;
  getValueText: (value: number | null, details: GaugeTextDetails) => string;
  labelledBy: string;
  onValueChange: (value: number | null, details: { reason: string }) => void;
}

/** What both expose; only Progress has the last two. */
export interface GaugeState {
  value: number | null;
  percent: number | null;
  valueText: string;
  isIndeterminate?: boolean;
  isComplete?: boolean;
}
