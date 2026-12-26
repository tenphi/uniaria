/**
 * ColorArea's props and public state, as the approved spec
 * (`packages/core/src/components/color-picker/spec.md`) defines them.
 */

import type { ColorProps } from '../color-slider/types';

export interface ColorAreaProps extends ColorProps {
  areaLabel: string;
  areaRoleDescription: string;
}

export interface ColorAreaState {
  value: string | null;
  isDragging: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  hasPicker: boolean;
}
