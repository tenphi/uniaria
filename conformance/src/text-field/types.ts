/**
 * TextField's props and public state, as the approved spec
 * (`packages/core/src/components/text-field/spec.md`) defines them.
 */

export interface TextFieldProps {
  value: string;
  defaultValue: string;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  inputId: string | undefined;
  labelElementType: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  /** Added on 2026-12-08 (owner, #362): a textarea grows with its text. */
  shouldAutoResize: boolean;
  /** Added on 2026-12-08 (owner, #362): the keys that submit a textarea. */
  submitShortcut: 'enter' | 'mod+enter' | undefined;
  /**
   * The consumer's change callback, for scenarios that cancel a change
   * (Filtering keystrokes; owner, 2026-12-08, #362). It is passed as a
   * consumer passes it: the prop in React and Vue, and on the element a
   * `valuechange` listener, whose `preventDefault()` is `cancel()`.
   */
  onValueChange: (value: string, details: ValueChangeDetails) => void;
}

/** What a scenario reads from a change's details. */
export interface ValueChangeDetails {
  readonly reason: string;
  cancel(): void;
}

export interface TextFieldState {
  value: string;
  isFocused: boolean;
  isFocusVisible: boolean;
  isHovered: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
