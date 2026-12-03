/**
 * `@uniaria/react/popover` — Popover's named hooks: `usePopover(props)` is
 * `useBehavior(popover, props)`, and `usePopoverState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { popover } from '@uniaria/core/popover';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `usePopover` returns. */
export type PopoverHandle = BehaviorHandle<typeof popover>;

/**
 * Creates a Popover for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function usePopover(props: PropsOf<typeof popover> = {}): PopoverHandle {
  return useBehavior(popover, props);
}

/**
 * Reads one value of a Popover's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function usePopoverState<T>(
  source: PopoverHandle | Instance<typeof popover>,
  selector: (state: StateOf<typeof popover>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
