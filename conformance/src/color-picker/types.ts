/**
 * ColorPicker's props and public state, as the approved spec
 * (`packages/core/src/components/color-picker/spec.md`) defines them, for a
 * picker with a popover and without one.
 */

import type { ColorProps } from '../color-slider/types';

export interface ColorPickerProps extends ColorProps {
  name: string | undefined;
  isOpen: boolean;
  defaultOpen: boolean;
  buttonLabel: string;
  requiredDescription: string;
  shouldCloseOnSelect: boolean;
  isRequired: boolean;
  isInvalid: boolean | undefined;
}

export interface ColorPickerState {
  value: string | null;
  isOpen: boolean;
  isExiting: boolean;
  isEmpty: boolean;
  hasEyeDropper: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
