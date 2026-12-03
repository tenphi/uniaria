/**
 * `@uniaria/react/switch` — Switch's named hooks: `useSwitch(props)` is
 * `useBehavior(toggleSwitch, props)`, and `useSwitchState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { toggleSwitch } from '@uniaria/core/switch';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useSwitch` returns. */
export type SwitchHandle = BehaviorHandle<typeof toggleSwitch>;

/**
 * Creates a Switch for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useSwitch(
  props: PropsOf<typeof toggleSwitch> = {},
): SwitchHandle {
  return useBehavior(toggleSwitch, props);
}

/**
 * Reads one value of a Switch's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useSwitchState<T>(
  source: SwitchHandle | Instance<typeof toggleSwitch>,
  selector: (state: StateOf<typeof toggleSwitch>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
