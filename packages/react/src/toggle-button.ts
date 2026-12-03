/** `@uniaria/react/toggle-button`: ToggleButton's named hooks. */

import { toggleButton } from '@uniaria/core/toggle-button';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useToggleButton` returns. */
export type ToggleButtonHandle = BehaviorHandle<typeof toggleButton>;

/** `useBehavior(toggleButton, props)`: spread `ui.parts.<name>` onto each part. */
export const useToggleButton: NamedHook<typeof toggleButton> = namedHook(
  'ToggleButton',
  toggleButton,
);

/** `useBehaviorState` for ToggleButton: one value of its state. */
export const useToggleButtonState: NamedStateHook<typeof toggleButton> =
  useBehaviorState;
