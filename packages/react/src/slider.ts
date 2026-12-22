/** `@uniaria/react/slider`: Slider's named hooks. */

import { slider } from '@uniaria/core/slider';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useSlider` returns. */
export type SliderHandle = BehaviorHandle<typeof slider>;

/** `useBehavior(slider, props)`: spread `ui.parts.<name>` onto each part. */
export const useSlider: NamedHook<typeof slider> = namedHook('Slider', slider, {
  items: itemSupport,
  owners: ownerSupport,
});

/** `useBehaviorState` for Slider: one value of its state. */
export const useSliderState: NamedStateHook<typeof slider> = useBehaviorState;
