/**
 * `@uniaria/vue/checkbox-group` — CheckboxGroup's named composables:
 * `useCheckboxGroup(props)` is `useBehavior(checkboxGroup, props)`, and
 * `useCheckboxGroupState(ui, selector)` is `useBehaviorState` for it. Call them
 * in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { checkboxGroup } from '@uniaria/core/checkbox-group';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useCheckboxGroup` returns. */
export type CheckboxGroupHandle = BehaviorHandle<typeof checkboxGroup>;

/**
 * Creates a CheckboxGroup for this component: bind `ui.parts.<name>` onto each
 * part element with `v-bind`. Internal state never renders the component.
 */
export function useCheckboxGroup(
  props?: BehaviorProps<typeof checkboxGroup>,
): CheckboxGroupHandle {
  return useBehavior(checkboxGroup, props);
}

/**
 * Reads one value of a CheckboxGroup's public state as a read-only ref that
 * triggers only when the value changes (`Object.is`, or `isEqual`).
 */
export function useCheckboxGroupState<T>(
  source: CheckboxGroupHandle | Instance<typeof checkboxGroup>,
  selector: (state: StateOf<typeof checkboxGroup>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
