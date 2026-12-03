/**
 * `@uniaria/react/tooltip` — Tooltip's named hooks: `useTooltip(props)` is
 * `useBehavior(tooltip, props)`, and `useTooltipState(ui, selector)` is
 * `useBehaviorState` for it.
 */

import type { Instance, PropsOf, StateOf } from '@uniaria/core';
import { tooltip } from '@uniaria/core/tooltip';

import type { BehaviorHandle } from './use-behavior';
import { useBehavior, useBehaviorState } from './use-behavior';

/** What `useTooltip` returns. */
export type TooltipHandle = BehaviorHandle<typeof tooltip>;

/**
 * Creates a Tooltip for this component: spread `ui.parts.<name>` onto each part
 * element. Internal state never re-renders the component.
 */
export function useTooltip(props: PropsOf<typeof tooltip> = {}): TooltipHandle {
  return useBehavior(tooltip, props);
}

/**
 * Reads one value of a Tooltip's public state and re-renders only when it
 * changes (`Object.is`, or `isEqual`).
 */
export function useTooltipState<T>(
  source: TooltipHandle | Instance<typeof tooltip>,
  selector: (state: StateOf<typeof tooltip>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  return useBehaviorState(source, selector, isEqual);
}
