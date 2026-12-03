/**
 * `@uniaria/react/checkbox-group` — CheckboxGroup's named hooks:
 * `useCheckboxGroup(props)` is `useBehavior(checkboxGroup, props)`, and
 * `useCheckboxGroupState(ui, selector)` is `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { checkboxGroup } from '@uniaria/core/checkbox-group';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useCheckboxGroup` returns. */
export type CheckboxGroupHandle = BehaviorHandle<typeof checkboxGroup>;

/**
 * Creates a CheckboxGroup for this component: spread `ui.parts.<name>` onto
 * each part element. Internal state never re-renders the component.
 */
export function useCheckboxGroup(
  props: PropsOf<typeof checkboxGroup> = {},
): CheckboxGroupHandle {
  return useBehavior(checkboxGroup, props);
}

/**
 * Reads one value of a CheckboxGroup's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useCheckboxGroupState<T>(
  source: CheckboxGroupHandle | Instance<typeof checkboxGroup>,
  selector: (state: StateOf<typeof checkboxGroup>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
