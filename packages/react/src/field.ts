/**
 * `@uniaria/react/field` — Field's named hooks: `useField(props)` is
 * `useBehavior(field, props)`, and `useFieldState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { field } from '@uniaria/core/field';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useField` returns. */
export type FieldHandle = BehaviorHandle<typeof field>;

/**
 * Creates a Field for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useField(props: PropsOf<typeof field> = {}): FieldHandle {
  return useBehavior(field, props);
}

/**
 * Reads one value of a Field's public state and re-renders only when it changes
 * (`Object.is`, or `isEqual`).
 */
export function useFieldState<T>(
  source: FieldHandle | Instance<typeof field>,
  selector: (state: StateOf<typeof field>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
