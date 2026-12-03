/**
 * `@uniaria/vue/listbox` — Listbox's named composables: `useListbox(props)` is
 * `useBehavior(listbox, props)`, and `useListboxState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useListbox` returns. */
export type ListboxHandle = BehaviorHandle<typeof listbox>;

/**
 * Creates a Listbox for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useListbox(
  props?: BehaviorProps<typeof listbox>,
): ListboxHandle {
  return useBehavior(listbox, props);
}

/**
 * Reads one value of a Listbox's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useListboxState<T>(
  source: ListboxHandle | Instance<typeof listbox>,
  selector: (state: StateOf<typeof listbox>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
