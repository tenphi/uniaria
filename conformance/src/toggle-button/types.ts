/**
 * ToggleButton's props and public state, as the approved spec
 * (`packages/core/src/components/toggle-button/spec.md`) defines them. Press
 * events are Button's.
 */

import type { ButtonState } from '../button/types';

export interface ToggleButtonProps {
  isSelected: boolean;
  defaultSelected: boolean;
  isDisabled: boolean;
  isFocusableWhenDisabled: boolean;
  elementType: string;
  shouldExcludeFromTabOrder: boolean;
  shouldPreventFocusOnPress: boolean;
}

/**
 * Button's state without `isPending`: a composed button never goes pending
 * (Button spec, Pending; owner, 2026-12-08, #362).
 */
export interface ToggleButtonState extends Omit<ButtonState, 'isPending'> {
  isSelected: boolean;
}
