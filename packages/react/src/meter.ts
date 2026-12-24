/** `@uniaria/react/meter`: Meter's named hooks. */

import { meter } from '@uniaria/core/meter';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useMeter` returns. */
export type MeterHandle = BehaviorHandle<typeof meter>;

/** `useBehavior(meter, props)`: spread `ui.parts.<name>` onto each part. */
export const useMeter: NamedHook<typeof meter> = namedHook('Meter', meter);

/** `useBehaviorState` for Meter: one value of its state. */
export const useMeterState: NamedStateHook<typeof meter> = useBehaviorState;
