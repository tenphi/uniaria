/** `@uniaria/react/radio`: Radio's named hooks. */

import { radio } from '@uniaria/core/radio';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useRadio` returns. */
export type RadioHandle = BehaviorHandle<typeof radio>;

/** `useBehavior(radio, props)`: spread `ui.parts.<name>` onto each part. */
export const useRadio: NamedHook<typeof radio> = namedHook('Radio', radio);

/** `useBehaviorState` for Radio: one value of its state. */
export const useRadioState: NamedStateHook<typeof radio> = useBehaviorState;
