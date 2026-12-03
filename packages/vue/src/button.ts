/**
 * `@uniaria/vue/button` — Button's named composables: `useButton(props)` is
 * `useBehavior(button, props)`, and `useButtonState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { button } from '@uniaria/core/button';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useButton` returns. */
export type ButtonHandle = BehaviorHandle<typeof button>;

/**
 * Creates a Button for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useButton(props?: BehaviorProps<typeof button>): ButtonHandle {
  return useBehavior(button, props);
}

/**
 * Reads one value of a Button's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useButtonState<T>(
  source: ButtonHandle | Instance<typeof button>,
  selector: (state: StateOf<typeof button>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
