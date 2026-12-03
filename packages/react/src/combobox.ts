/**
 * `@uniaria/react/combobox` — Combobox's named hooks: `useCombobox(props)` is
 * `useBehavior(combobox, props)`, and `useComboboxState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { combobox } from '@uniaria/core/combobox';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useCombobox` returns. */
export type ComboboxHandle = BehaviorHandle<typeof combobox>;

/**
 * Creates a Combobox for this component: spread `ui.parts.<name>` onto each
 * part element. Internal state never re-renders the component.
 */
export function useCombobox(
  props: PropsOf<typeof combobox> = {},
): ComboboxHandle {
  return useBehavior(combobox, props);
}

/**
 * Reads one value of a Combobox's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useComboboxState<T>(
  source: ComboboxHandle | Instance<typeof combobox>,
  selector: (state: StateOf<typeof combobox>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
