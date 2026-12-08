/**
 * Slider's props and public state, as the approved spec
 * (`packages/core/src/components/slider/spec.md`) defines them, with any
 * number of thumbs (owner, 2026-12-08, #362).
 */

/** A number for one thumb, an array for one thumb per entry. */
export type SliderValue = number | readonly number[];

export interface SliderProps {
  value: SliderValue;
  defaultValue: SliderValue;
  minValue: number;
  maxValue: number;
  step: number;
  pageStep: number | undefined;
  minStepsBetweenThumbs: number;
  orientation: 'horizontal' | 'vertical';
  formatOptions: Intl.NumberFormatOptions;
  locale: string | undefined;
  startThumbLabel: string | undefined;
  endThumbLabel: string | undefined;
  thumbLabels: readonly string[] | undefined;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  name: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
}

export interface SliderState {
  value: SliderValue;
  isDragging: boolean;
  focusedThumb: number | null;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
