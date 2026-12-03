/**
 * `@uniaria/vue/switch` — Switch's named composables: `useSwitch(props)` is
 * `useBehavior(toggleSwitch, props)`, and `useSwitchState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { toggleSwitch } from '@uniaria/core/switch';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useSwitch` returns. */
export type SwitchHandle = BehaviorHandle<typeof toggleSwitch>;

/**
 * Creates a Switch for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useSwitch(
  props?: BehaviorProps<typeof toggleSwitch>,
): SwitchHandle {
  return useBehavior(toggleSwitch, props);
}

/**
 * Reads one value of a Switch's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useSwitchState<T>(
  source: SwitchHandle | Instance<typeof toggleSwitch>,
  selector: (state: StateOf<typeof toggleSwitch>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
