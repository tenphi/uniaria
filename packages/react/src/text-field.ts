/**
 * `@uniaria/react/text-field` — TextField's named hooks: `useTextField(props)`
 * is `useBehavior(textField, props)`, and `useTextFieldState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { textField } from '@uniaria/core/text-field';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useTextField` returns. */
export type TextFieldHandle = BehaviorHandle<typeof textField>;

/**
 * Creates a TextField for this component: spread `ui.parts.<name>` onto each
 * part element. Internal state never re-renders the component.
 */
export function useTextField(
  props: PropsOf<typeof textField> = {},
): TextFieldHandle {
  return useBehavior(textField, props);
}

/**
 * Reads one value of a TextField's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useTextFieldState<T>(
  source: TextFieldHandle | Instance<typeof textField>,
  selector: (state: StateOf<typeof textField>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
