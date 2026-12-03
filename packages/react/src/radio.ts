/**
 * `@uniaria/react/radio` — Radio's named hooks: `useRadio(props)` is
 * `useBehavior(radio, props)`, and `useRadioState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { radio } from '@uniaria/core/radio';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useRadio` returns. */
export type RadioHandle = BehaviorHandle<typeof radio>;

/**
 * Creates a Radio for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useRadio(props: PropsOf<typeof radio> = {}): RadioHandle {
  return useBehavior(radio, props);
}

/**
 * Reads one value of a Radio's public state and re-renders only when it changes
 * (`Object.is`, or `isEqual`).
 */
export function useRadioState<T>(
  source: RadioHandle | Instance<typeof radio>,
  selector: (state: StateOf<typeof radio>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
