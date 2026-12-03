/**
 * `@uniaria/react/number-field` — NumberField's named hooks:
 * `useNumberField(props)` is `useBehavior(numberField, props)`, and
 * `useNumberFieldState(ui, selector)` is `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { numberField } from '@uniaria/core/number-field';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useNumberField` returns. */
export type NumberFieldHandle = BehaviorHandle<typeof numberField>;

/**
 * Creates a NumberField for this component: spread `ui.parts.<name>` onto each
 * part element. Internal state never re-renders the component.
 */
export function useNumberField(
  props: PropsOf<typeof numberField> = {},
): NumberFieldHandle {
  return useBehavior(numberField, props);
}

/**
 * Reads one value of a NumberField's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useNumberFieldState<T>(
  source: NumberFieldHandle | Instance<typeof numberField>,
  selector: (state: StateOf<typeof numberField>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
