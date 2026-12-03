/**
 * `@uniaria/vue/select` — Select's named composables: `useSelect(props)` is
 * `useBehavior(select, props)`, and `useSelectState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { select } from '@uniaria/core/select';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useSelect` returns. */
export type SelectHandle = BehaviorHandle<typeof select>;

/**
 * Creates a Select for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useSelect(props?: BehaviorProps<typeof select>): SelectHandle {
  return useBehavior(select, props);
}

/**
 * Reads one value of a Select's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useSelectState<T>(
  source: SelectHandle | Instance<typeof select>,
  selector: (state: StateOf<typeof select>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
