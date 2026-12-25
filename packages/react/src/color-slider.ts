/** `@uniaria/react/color-slider`: ColorSlider's named hooks. */

import { colorSlider } from '@uniaria/core/color-slider';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useColorSlider` returns. */
export type ColorSliderHandle = BehaviorHandle<typeof colorSlider>;

/** `useBehavior(colorSlider, props)`: spread `ui.parts.<name>` onto each part. */
export const useColorSlider: NamedHook<typeof colorSlider> = namedHook(
  'ColorSlider',
  colorSlider,
  {
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for ColorSlider: one value of its state. */
export const useColorSliderState: NamedStateHook<typeof colorSlider> =
  useBehaviorState;
