/**
 * ColorChannelField's props and public state, as the approved spec
 * (`packages/core/src/components/color-picker/spec.md`) defines them.
 */

import type { ColorProps } from '../color-slider/types';

export interface ColorChannelFieldProps extends ColorProps {
  channel: string;
  space: 'hsb' | 'hsl' | 'rgb' | undefined;
  name: string | undefined;
  isRequired: boolean;
  isInvalid: boolean | undefined;
}

export interface ColorChannelFieldState {
  value: string | null;
  channelValue: number | null;
  hasPicker: boolean;
  canIncrement: boolean;
  canDecrement: boolean;
  isScrubbing: boolean;
  isFocused: boolean;
  isFocusVisible: boolean;
  isHovered: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
