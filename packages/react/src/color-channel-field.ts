/** `@uniaria/react/color-channel-field`: ColorChannelField's named hooks. */

import { colorChannelField } from '@uniaria/core/color-channel-field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useColorChannelField` returns. */
export type ColorChannelFieldHandle = BehaviorHandle<typeof colorChannelField>;

/** `useBehavior(colorChannelField, props)`: spread `ui.parts.<name>` onto each part. */
export const useColorChannelField: NamedHook<typeof colorChannelField> =
  namedHook('ColorChannelField', colorChannelField, {
    owners: ownerSupport,
  });

/** `useBehaviorState` for ColorChannelField: one value of its state. */
export const useColorChannelFieldState: NamedStateHook<
  typeof colorChannelField
> = useBehaviorState;
