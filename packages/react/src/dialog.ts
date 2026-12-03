/**
 * `@uniaria/react/dialog` — Dialog's named hooks: `useDialog(props)` is
 * `useBehavior(dialog, props)`, and `useDialogState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { dialog } from '@uniaria/core/dialog';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useDialog` returns. */
export type DialogHandle = BehaviorHandle<typeof dialog>;

/**
 * Creates a Dialog for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useDialog(props: PropsOf<typeof dialog> = {}): DialogHandle {
  return useBehavior(dialog, props);
}

/**
 * Reads one value of a Dialog's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useDialogState<T>(
  source: DialogHandle | Instance<typeof dialog>,
  selector: (state: StateOf<typeof dialog>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
