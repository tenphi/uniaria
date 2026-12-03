/**
 * `@uniaria/react/listbox` — Listbox's named hooks: `useListbox(props)` is
 * `useBehavior(listbox, props)`, and `useListboxState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useListbox` returns. */
export type ListboxHandle = BehaviorHandle<typeof listbox>;

/**
 * Creates a Listbox for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useListbox(props: PropsOf<typeof listbox> = {}): ListboxHandle {
  return useBehavior(listbox, props);
}

/**
 * Reads one value of a Listbox's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useListboxState<T>(
  source: ListboxHandle | Instance<typeof listbox>,
  selector: (state: StateOf<typeof listbox>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
