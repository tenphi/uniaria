/**
 * ColorSwatchGroup's props and public state, as the approved spec
 * (`packages/core/src/components/color-picker/spec.md`) defines them.
 */

import type { ColorProps } from '../color-slider/types';

export interface Swatch {
  readonly key: string;
  readonly textValue?: string;
  readonly isDisabled?: boolean;
}

export interface ColorSwatchGroupProps extends ColorProps {
  items: readonly Swatch[];
  disabledKeys: readonly string[];
  name: string | undefined;
  isRequired: boolean;
  isInvalid: boolean | undefined;
}

export interface ColorSwatchGroupState {
  value: string | null;
  selectedKey: string | null;
  hasPicker: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isRequired: boolean;
  isInvalid: boolean;
  isErrorShown: boolean;
}
