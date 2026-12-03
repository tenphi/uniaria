/** `@uniaria/react/popover`: Popover's named hooks. */

import { popover } from '@uniaria/core/popover';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `usePopover` returns. */
export type PopoverHandle = BehaviorHandle<typeof popover>;

/** `useBehavior(popover, props)`: spread `ui.parts.<name>` onto each part. */
export const usePopover: NamedHook<typeof popover> = namedHook(
  'Popover',
  popover,
);

/** `useBehaviorState` for Popover: one value of its state. */
export const usePopoverState: NamedStateHook<typeof popover> = useBehaviorState;
