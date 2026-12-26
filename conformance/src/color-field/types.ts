/**
 * ColorField's props and public state, as the approved spec
 * (`packages/core/src/components/color-picker/spec.md`) defines them.
 */

import type { ColorProps } from '../color-slider/types';

export interface ColorFieldProps extends ColorProps {
  name: string | undefined;
  isRequired: boolean;
  isInvalid: boolean | undefined;
  labelledBy: string | undefined;
  describedBy: string | undefined;
}

export interface ColorFieldState {
  value: string | null;
  text: string;
  hasPicker: boolean;
  isFocused: boolean;
  isFocusVisible: boolean;
  isHovered: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
