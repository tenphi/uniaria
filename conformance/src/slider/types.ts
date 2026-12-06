/**
 * Slider's props and public state, as the approved spec
 * (`packages/core/src/components/slider/spec.md`) defines them.
 */

/** A number for one thumb, a pair for a range. */
export type SliderValue = number | readonly [number, number];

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
  focusedThumb: 0 | 1 | null;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
