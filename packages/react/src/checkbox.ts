/**
 * `@uniaria/react/checkbox` — Checkbox's named hooks: `useCheckbox(props)` is
 * `useBehavior(checkbox, props)`, and `useCheckboxState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { checkbox } from '@uniaria/core/checkbox';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useCheckbox` returns. */
export type CheckboxHandle = BehaviorHandle<typeof checkbox>;

/**
 * Creates a Checkbox for this component: spread `ui.parts.<name>` onto each
 * part element. Internal state never re-renders the component.
 */
export function useCheckbox(
  props: PropsOf<typeof checkbox> = {},
): CheckboxHandle {
  return useBehavior(checkbox, props);
}

/**
 * Reads one value of a Checkbox's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useCheckboxState<T>(
  source: CheckboxHandle | Instance<typeof checkbox>,
  selector: (state: StateOf<typeof checkbox>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
