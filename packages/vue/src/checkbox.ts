/**
 * `@uniaria/vue/checkbox` — Checkbox's named composables: `useCheckbox(props)`
 * is `useBehavior(checkbox, props)`, and `useCheckboxState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { checkbox } from '@uniaria/core/checkbox';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useCheckbox` returns. */
export type CheckboxHandle = BehaviorHandle<typeof checkbox>;

/**
 * Creates a Checkbox for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useCheckbox(
  props?: BehaviorProps<typeof checkbox>,
): CheckboxHandle {
  return useBehavior(checkbox, props);
}

/**
 * Reads one value of a Checkbox's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useCheckboxState<T>(
  source: CheckboxHandle | Instance<typeof checkbox>,
  selector: (state: StateOf<typeof checkbox>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
