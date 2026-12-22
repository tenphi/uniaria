/** `@uniaria/react/tooltip`: Tooltip's named hooks. */

import { tooltip } from '@uniaria/core/tooltip';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useTooltip` returns. */
export type TooltipHandle = BehaviorHandle<typeof tooltip>;

/** `useBehavior(tooltip, props)`: spread `ui.parts.<name>` onto each part. */
export const useTooltip: NamedHook<typeof tooltip> = namedHook(
  'Tooltip',
  tooltip,
  { owners: ownerSupport },
);

/** `useBehaviorState` for Tooltip: one value of its state. */
export const useTooltipState: NamedStateHook<typeof tooltip> = useBehaviorState;
