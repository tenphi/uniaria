/**
 * `@uniaria/react/text-input` — TextInput's named hooks: `useTextInput(props)`
 * is `useBehavior(textInput, props)`, and `useTextInputState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { textInput } from '@uniaria/core/text-input';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useTextInput` returns. */
export type TextInputHandle = BehaviorHandle<typeof textInput>;

/**
 * Creates a TextInput for this component: spread `ui.parts.<name>` onto each
 * part element. Internal state never re-renders the component.
 */
export function useTextInput(
  props: PropsOf<typeof textInput> = {},
): TextInputHandle {
  return useBehavior(textInput, props);
}

/**
 * Reads one value of a TextInput's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useTextInputState<T>(
  source: TextInputHandle | Instance<typeof textInput>,
  selector: (state: StateOf<typeof textInput>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
