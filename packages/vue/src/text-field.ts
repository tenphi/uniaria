/**
 * `@uniaria/vue/text-field` — TextField's named composables:
 * `useTextField(props)` is `useBehavior(textField, props)`, and
 * `useTextFieldState(ui, selector)` is `useBehaviorState` for it. Call them in
 * `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { textField } from '@uniaria/core/text-field';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useTextField` returns. */
export type TextFieldHandle = BehaviorHandle<typeof textField>;

/**
 * Creates a TextField for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useTextField(
  props?: BehaviorProps<typeof textField>,
): TextFieldHandle {
  return useBehavior(textField, props);
}

/**
 * Reads one value of a TextField's public state as a read-only ref that
 * triggers only when the value changes (`Object.is`, or `isEqual`).
 */
export function useTextFieldState<T>(
  source: TextFieldHandle | Instance<typeof textField>,
  selector: (state: StateOf<typeof textField>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
