/**
 * `@uniaria/vue/autocomplete` — Autocomplete's named composables:
 * `useAutocomplete(props)` is `useBehavior(autocomplete, props)`, and
 * `useAutocompleteState(ui, selector)` is `useBehaviorState` for it. Call them
 * in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { autocomplete } from '@uniaria/core/autocomplete';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useAutocomplete` returns. */
export type AutocompleteHandle = BehaviorHandle<typeof autocomplete>;

/**
 * Creates an Autocomplete for this component: bind `ui.parts.<name>` onto each
 * part element with `v-bind`. Internal state never renders the component.
 */
export function useAutocomplete(
  props?: BehaviorProps<typeof autocomplete>,
): AutocompleteHandle {
  return useBehavior(autocomplete, props);
}

/**
 * Reads one value of an Autocomplete's public state as a read-only ref that
 * triggers only when the value changes (`Object.is`, or `isEqual`).
 */
export function useAutocompleteState<T>(
  source: AutocompleteHandle | Instance<typeof autocomplete>,
  selector: (state: StateOf<typeof autocomplete>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
