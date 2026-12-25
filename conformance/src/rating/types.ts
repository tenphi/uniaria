/**
 * Rating's props and public state, from the approved spec
 * (`packages/core/src/components/rating/spec.md`).
 */

export interface RatingTextDetails {
  readonly formatted: string;
  readonly maxValue: number;
  readonly isReadOnly: boolean;
}

export interface RatingProps {
  value: number | null;
  defaultValue: number | null;
  maxValue: number;
  step: 1 | 0.5;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  getValueText: (value: number | null, details: RatingTextDetails) => string;
  locale: string;
  clearLabel: string;
  name: string;
}

export interface RatingState {
  value: number | null;
  previewValue: number | null;
  valueText: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
  isFocusWithin: boolean;
  isFocusVisible: boolean;
}
