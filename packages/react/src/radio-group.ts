/**
 * `@uniaria/react/radio-group` — RadioGroup's named hooks:
 * `useRadioGroup(props)` is `useBehavior(radioGroup, props)`, and
 * `useRadioGroupState(ui, selector)` is `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { radioGroup } from '@uniaria/core/radio-group';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useRadioGroup` returns. */
export type RadioGroupHandle = BehaviorHandle<typeof radioGroup>;

/**
 * Creates a RadioGroup for this component: spread `ui.parts.<name>` onto each
 * part element. Internal state never re-renders the component.
 */
export function useRadioGroup(
  props: PropsOf<typeof radioGroup> = {},
): RadioGroupHandle {
  return useBehavior(radioGroup, props);
}

/**
 * Reads one value of a RadioGroup's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useRadioGroupState<T>(
  source: RadioGroupHandle | Instance<typeof radioGroup>,
  selector: (state: StateOf<typeof radioGroup>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
