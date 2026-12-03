/**
 * `@uniaria/react/button` — Button's named hooks: `useButton(props)` is
 * `useBehavior(button, props)`, and `useButtonState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { button } from '@uniaria/core/button';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useButton` returns. */
export type ButtonHandle = BehaviorHandle<typeof button>;

/**
 * Creates a Button for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useButton(props: PropsOf<typeof button> = {}): ButtonHandle {
  return useBehavior(button, props);
}

/**
 * Reads one value of a Button's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useButtonState<T>(
  source: ButtonHandle | Instance<typeof button>,
  selector: (state: StateOf<typeof button>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
