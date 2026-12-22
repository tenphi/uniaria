/** `@uniaria/vue/radio`: Radio's named composables, for `setup()`. */

import { radio } from '@uniaria/core/radio';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useRadio` returns. */
export type RadioHandle = BehaviorHandle<typeof radio>;

/** `useBehavior(radio, props)`: bind `ui.parts.<name>` onto each part. */
export const useRadio: NamedHook<typeof radio> = namedHook('Radio', radio, {
  owners: ownerSupport,
});

/** `useBehaviorState` for Radio: one value of its state, as a ref. */
export const useRadioState: NamedStateHook<typeof radio> = useBehaviorState;
