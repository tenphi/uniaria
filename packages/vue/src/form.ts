/**
 * `@uniaria/vue/form` — Form's named composables: `useForm(props)` is
 * `useBehavior(form, props)`, and `useFormState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { form } from '@uniaria/core/form';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useForm` returns. */
export type FormHandle = BehaviorHandle<typeof form>;

/**
 * Creates a Form for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useForm(props?: BehaviorProps<typeof form>): FormHandle {
  return useBehavior(form, props);
}

/**
 * Reads one value of a Form's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useFormState<T>(
  source: FormHandle | Instance<typeof form>,
  selector: (state: StateOf<typeof form>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
