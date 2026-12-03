/**
 * `@uniaria/vue/tooltip` — Tooltip's named composables: `useTooltip(props)` is
 * `useBehavior(tooltip, props)`, and `useTooltipState(ui, selector)` is
 * `useBehaviorState` for it. Call them in `setup()`.
 */

import type { Instance, StateOf } from '@uniaria/core';
import { tooltip } from '@uniaria/core/tooltip';
import type { Ref } from 'vue';

import type { BehaviorHandle, BehaviorProps } from './use-behavior';
import { useBehavior } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useTooltip` returns. */
export type TooltipHandle = BehaviorHandle<typeof tooltip>;

/**
 * Creates a Tooltip for this component: bind `ui.parts.<name>` onto each part
 * element with `v-bind`. Internal state never renders the component.
 */
export function useTooltip(
  props?: BehaviorProps<typeof tooltip>,
): TooltipHandle {
  return useBehavior(tooltip, props);
}

/**
 * Reads one value of a Tooltip's public state as a read-only ref that triggers
 * only when the value changes (`Object.is`, or `isEqual`).
 */
export function useTooltipState<T>(
  source: TooltipHandle | Instance<typeof tooltip>,
  selector: (state: StateOf<typeof tooltip>) => T,
  isEqual?: (a: T, b: T) => boolean,
): Readonly<Ref<T>> {
  return useBehaviorState(source, selector, isEqual);
}
