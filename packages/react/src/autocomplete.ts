/**
 * `@uniaria/react/autocomplete` — Autocomplete's named hooks:
 * `useAutocomplete(props)` is `useBehavior(autocomplete, props)`, and
 * `useAutocompleteState(ui, selector)` is `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { autocomplete } from '@uniaria/core/autocomplete';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useAutocomplete` returns. */
export type AutocompleteHandle = BehaviorHandle<typeof autocomplete>;

/**
 * Creates an Autocomplete for this component: spread `ui.parts.<name>` onto
 * each part element. Internal state never re-renders the component.
 */
export function useAutocomplete(
  props: PropsOf<typeof autocomplete> = {},
): AutocompleteHandle {
  return useBehavior(autocomplete, props);
}

/**
 * Reads one value of an Autocomplete's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useAutocompleteState<T>(
  source: AutocompleteHandle | Instance<typeof autocomplete>,
  selector: (state: StateOf<typeof autocomplete>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
