/**
 * `@uniaria/vue/radio` — Radio's named composables: `useRadio(props)` is
 * `useBehavior(radio, props)`, and `useRadioState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { radio } from '@uniaria/core/radio';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useRadio` returns. */
export type RadioHandle = BehaviorHandle<typeof radio>;

/**
 * Creates a Radio for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useRadio(props?: BehaviorProps<typeof radio>): RadioHandle {
  return useBehavior(radio, props);
}

/**
 * Reads one value of a Radio's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useRadioState<T>(
  source: RadioHandle | Instance<typeof radio>,
  selector: (state: StateOf<typeof radio>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
