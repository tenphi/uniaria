/**
 * `@uniaria/vue/field` — Field's named composables: `useField(props)` is
 * `useBehavior(field, props)`, and `useFieldState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { field } from '@uniaria/core/field';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useField` returns. */
export type FieldHandle = BehaviorHandle<typeof field>;

/**
 * Creates a Field for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useField(props?: BehaviorProps<typeof field>): FieldHandle {
  return useBehavior(field, props);
}

/**
 * Reads one value of a Field's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useFieldState<T>(
  source: FieldHandle | Instance<typeof field>,
  selector: (state: StateOf<typeof field>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
