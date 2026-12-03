/**
 * `@uniaria/vue/text-input` — TextInput's named composables:
 * `useTextInput(props)` is `useBehavior(textInput, props)`, and
 * `useTextInputState(ui, selector)` is `useBehaviorState` for it. Call them in
 * `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { textInput } from '@uniaria/core/text-input';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useTextInput` returns. */
export type TextInputHandle = BehaviorHandle<typeof textInput>;

/**
 * Creates a TextInput for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useTextInput(
  props?: BehaviorProps<typeof textInput>,
): TextInputHandle {
  return useBehavior(textInput, props);
}

/**
 * Reads one value of a TextInput's public state as a read-only ref that
 * triggers only when the value changes (`Object.is`, or `isEqual`).
 */
export function useTextInputState<T>(
  source: TextInputHandle | Instance<typeof textInput>,
  selector: (state: StateOf<typeof textInput>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
