/** `@uniaria/vue/tooltip`: Tooltip's named composables, for `setup()`. */

import { tooltip } from '@uniaria/core/tooltip';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useTooltip` returns. */
export type TooltipHandle = BehaviorHandle<typeof tooltip>;

/** `useBehavior(tooltip, props)`: bind `ui.parts.<name>` onto each part. */
export const useTooltip: NamedHook<typeof tooltip> = namedHook(
  'Tooltip',
  tooltip,
);

/** `useBehaviorState` for Tooltip: one value of its state, as a ref. */
export const useTooltipState: NamedStateHook<typeof tooltip> = useBehaviorState;
