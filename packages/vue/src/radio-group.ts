/**
 * `@uniaria/vue/radio-group` — RadioGroup's named composables:
 * `useRadioGroup(props)` is `useBehavior(radioGroup, props)`, and
 * `useRadioGroupState(ui, selector)` is `useBehaviorState` for it. Call them in
 * `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { radioGroup } from '@uniaria/core/radio-group';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useRadioGroup` returns. */
export type RadioGroupHandle = BehaviorHandle<typeof radioGroup>;

/**
 * Creates a RadioGroup for this component: bind `ui.parts.<name>` onto each
 * part element with `v-bind`. Internal state never renders the component.
 */
export function useRadioGroup(
  props?: BehaviorProps<typeof radioGroup>,
): RadioGroupHandle {
  return useBehavior(radioGroup, props);
}

/**
 * Reads one value of a RadioGroup's public state as a read-only ref that
 * triggers only when the value changes (`Object.is`, or `isEqual`).
 */
export function useRadioGroupState<T>(
  source: RadioGroupHandle | Instance<typeof radioGroup>,
  selector: (state: StateOf<typeof radioGroup>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
