/**
 * `@uniaria/vue/number-field` — NumberField's named composables:
 * `useNumberField(props)` is `useBehavior(numberField, props)`, and
 * `useNumberFieldState(ui, selector)` is `useBehaviorState` for it. Call them
 * in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { numberField } from '@uniaria/core/number-field';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useNumberField` returns. */
export type NumberFieldHandle = BehaviorHandle<typeof numberField>;

/**
 * Creates a NumberField for this component: bind `ui.parts.<name>` onto each
 * part element with `v-bind`. Internal state never renders the component.
 */
export function useNumberField(
  props?: BehaviorProps<typeof numberField>,
): NumberFieldHandle {
  return useBehavior(numberField, props);
}

/**
 * Reads one value of a NumberField's public state as a read-only ref that
 * triggers only when the value changes (`Object.is`, or `isEqual`).
 */
export function useNumberFieldState<T>(
  source: NumberFieldHandle | Instance<typeof numberField>,
  selector: (state: StateOf<typeof numberField>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
