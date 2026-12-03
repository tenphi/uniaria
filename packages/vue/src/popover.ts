/**
 * `@uniaria/vue/popover` — Popover's named composables: `usePopover(props)` is
 * `useBehavior(popover, props)`, and `usePopoverState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { popover } from '@uniaria/core/popover';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `usePopover` returns. */
export type PopoverHandle = BehaviorHandle<typeof popover>;

/**
 * Creates a Popover for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function usePopover(
  props?: BehaviorProps<typeof popover>,
): PopoverHandle {
  return useBehavior(popover, props);
}

/**
 * Reads one value of a Popover's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function usePopoverState<T>(
  source: PopoverHandle | Instance<typeof popover>,
  selector: (state: StateOf<typeof popover>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
