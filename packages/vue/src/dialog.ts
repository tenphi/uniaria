/**
 * `@uniaria/vue/dialog` — Dialog's named composables: `useDialog(props)` is
 * `useBehavior(dialog, props)`, and `useDialogState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { dialog } from '@uniaria/core/dialog';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useDialog` returns. */
export type DialogHandle = BehaviorHandle<typeof dialog>;

/**
 * Creates a Dialog for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useDialog(props?: BehaviorProps<typeof dialog>): DialogHandle {
  return useBehavior(dialog, props);
}

/**
 * Reads one value of a Dialog's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useDialogState<T>(
  source: DialogHandle | Instance<typeof dialog>,
  selector: (state: StateOf<typeof dialog>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
