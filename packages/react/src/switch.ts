/** `@uniaria/react/switch`: Switch's named hooks. */

import { toggleSwitch } from '@uniaria/core/switch';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useSwitch` returns. */
export type SwitchHandle = BehaviorHandle<typeof toggleSwitch>;

/** `useBehavior(toggleSwitch, props)`: spread `ui.parts.<name>` onto each part. */
export const useSwitch: NamedHook<typeof toggleSwitch> = namedHook(
  'Switch',
  toggleSwitch,
  { owners: ownerSupport },
);

/** `useBehaviorState` for Switch: one value of its state. */
export const useSwitchState: NamedStateHook<typeof toggleSwitch> =
  useBehaviorState;
