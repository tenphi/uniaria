/**
 * `@uniaria/react/form` — Form's named hooks: `useForm(props)` is
 * `useBehavior(form, props)`, and `useFormState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { form } from '@uniaria/core/form';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useForm` returns. */
export type FormHandle = BehaviorHandle<typeof form>;

/**
 * Creates a Form for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useForm(props: PropsOf<typeof form> = {}): FormHandle {
  return useBehavior(form, props);
}

/**
 * Reads one value of a Form's public state and re-renders only when it changes
 * (`Object.is`, or `isEqual`).
 */
export function useFormState<T>(
  source: FormHandle | Instance<typeof form>,
  selector: (state: StateOf<typeof form>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
