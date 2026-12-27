/** `@uniaria/vue/color-swatch-group`: ColorSwatchGroup's named composables, for `setup()`. */

import { colorSwatchGroup } from '@uniaria/core/color-swatch-group';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useColorSwatchGroup` returns. */
export type ColorSwatchGroupHandle = BehaviorHandle<typeof colorSwatchGroup>;

/** `useBehavior(colorSwatchGroup, props)`: bind `ui.parts.<name>` onto each part. */
export const useColorSwatchGroup: NamedHook<typeof colorSwatchGroup> =
  namedHook('ColorSwatchGroup', colorSwatchGroup, {
    items: itemSupport,
    owners: ownerSupport,
  });

/** `useBehaviorState` for ColorSwatchGroup: one value of its state, as a ref. */
export const useColorSwatchGroupState: NamedStateHook<typeof colorSwatchGroup> =
  useBehaviorState;
