/**
 * OneTimeCodeField's props and public state, from the approved spec
 * (`packages/core/src/components/one-time-code-field/spec.md`).
 */

export interface ChangeDetails {
  reason: string;
  cancel(): void;
}

export interface CodeFieldProps {
  value: string;
  defaultValue: string;
  length: number;
  characters: 'digits' | 'alphanumeric' | RegExp;
  shouldSubmitOnComplete: boolean;
  name: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  labelledBy: string;
  onValueChange: (value: string, details: ChangeDetails) => void;
  onValueComplete: (value: string, details: ChangeDetails) => void;
}

export interface CodeFieldState {
  value: string;
  isComplete: boolean;
  isFocused: boolean;
  isFocusVisible: boolean;
  isHovered: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
