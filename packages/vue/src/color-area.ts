/** `@uniaria/vue/color-area`: ColorArea's named composables, for `setup()`. */

import { colorArea } from '@uniaria/core/color-area';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useColorArea` returns. */
export type ColorAreaHandle = BehaviorHandle<typeof colorArea>;

/** `useBehavior(colorArea, props)`: bind `ui.parts.<name>` onto each part. */
export const useColorArea: NamedHook<typeof colorArea> = namedHook(
  'ColorArea',
  colorArea,
  {
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for ColorArea: one value of its state, as a ref. */
export const useColorAreaState: NamedStateHook<typeof colorArea> =
  useBehaviorState;
