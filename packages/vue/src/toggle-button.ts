/**
 * `@uniaria/vue/toggle-button` — ToggleButton's named composables:
 * `useToggleButton(props)` is `useBehavior(toggleButton, props)`, and
 * `useToggleButtonState(ui, selector)` is `useBehaviorState` for it. Call them
 * in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { toggleButton } from '@uniaria/core/toggle-button';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useToggleButton` returns. */
export type ToggleButtonHandle = BehaviorHandle<typeof toggleButton>;

/**
 * Creates a ToggleButton for this component: bind `ui.parts.<name>` onto each
 * part element with `v-bind`. Internal state never renders the component.
 */
export function useToggleButton(
  props?: BehaviorProps<typeof toggleButton>,
): ToggleButtonHandle {
  return useBehavior(toggleButton, props);
}

/**
 * Reads one value of a ToggleButton's public state as a read-only ref that
 * triggers only when the value changes (`Object.is`, or `isEqual`).
 */
export function useToggleButtonState<T>(
  source: ToggleButtonHandle | Instance<typeof toggleButton>,
  selector: (state: StateOf<typeof toggleButton>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
