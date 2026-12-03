/**
 * `@uniaria/react/toggle-button` — ToggleButton's named hooks:
 * `useToggleButton(props)` is `useBehavior(toggleButton, props)`, and
 * `useToggleButtonState(ui, selector)` is `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { toggleButton } from '@uniaria/core/toggle-button';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useToggleButton` returns. */
export type ToggleButtonHandle = BehaviorHandle<typeof toggleButton>;

/**
 * Creates a ToggleButton for this component: spread `ui.parts.<name>` onto each
 * part element. Internal state never re-renders the component.
 */
export function useToggleButton(
  props: PropsOf<typeof toggleButton> = {},
): ToggleButtonHandle {
  return useBehavior(toggleButton, props);
}

/**
 * Reads one value of a ToggleButton's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useToggleButtonState<T>(
  source: ToggleButtonHandle | Instance<typeof toggleButton>,
  selector: (state: StateOf<typeof toggleButton>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
