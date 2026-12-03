/**
 * `@uniaria/vue/combobox` — Combobox's named composables: `useCombobox(props)`
 * is `useBehavior(combobox, props)`, and `useComboboxState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { combobox } from '@uniaria/core/combobox';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useCombobox` returns. */
export type ComboboxHandle = BehaviorHandle<typeof combobox>;

/**
 * Creates a Combobox for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useCombobox(
  props?: BehaviorProps<typeof combobox>,
): ComboboxHandle {
  return useBehavior(combobox, props);
}

/**
 * Reads one value of a Combobox's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useComboboxState<T>(
  source: ComboboxHandle | Instance<typeof combobox>,
  selector: (state: StateOf<typeof combobox>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
