/**
 * NumberField's props and public state, as the approved spec
 * (`packages/core/src/components/number-field/spec.md`) defines them.
 */

export interface NumberFieldProps {
  value: number | null;
  defaultValue: number | null;
  minValue: number | undefined;
  maxValue: number | undefined;
  step: number | undefined;
  pageStep: number | undefined;
  formatOptions: Intl.NumberFormatOptions;
  locale: string | undefined;
  isWheelDisabled: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  incrementLabel: string | undefined;
  decrementLabel: string | undefined;
  roleDescription: string | undefined;
  inputId: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  /** Added on 2026-12-08 (owner, #362): which way the scrub area drags. */
  scrubOrientation: 'horizontal' | 'vertical';
  /** Added on 2026-12-08 (owner, #362): CSS pixels a scrub moves per step. */
  pixelsPerStep: number | undefined;
  /**
   * The consumer's change callback, for scenarios that read a change's
   * reason (the scrub area; owner, 2026-12-08, #362). It is passed as a
   * consumer passes it: the prop in React and Vue, and on the element a
   * `valuechange` listener.
   */
  onValueChange: (value: number | null, details: ValueChangeDetails) => void;
}

/** What a scenario reads from a change's details. */
export interface ValueChangeDetails {
  readonly reason: string;
}

export interface NumberFieldState {
  value: number | null;
  canIncrement: boolean;
  canDecrement: boolean;
  isFocused: boolean;
  isFocusVisible: boolean;
  isHovered: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
  /** Added on 2026-12-08 (owner, #362): a scrub is under way. */
  isScrubbing: boolean;
}
