/**
 * `@uniaria/react/select` — Select's named hooks: `useSelect(props)` is
 * `useBehavior(select, props)`, and `useSelectState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { select } from '@uniaria/core/select';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useSelect` returns. */
export type SelectHandle = BehaviorHandle<typeof select>;

/**
 * Creates a Select for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useSelect(props: PropsOf<typeof select> = {}): SelectHandle {
  return useBehavior(select, props);
}

/**
 * Reads one value of a Select's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useSelectState<T>(
  source: SelectHandle | Instance<typeof select>,
  selector: (state: StateOf<typeof select>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
