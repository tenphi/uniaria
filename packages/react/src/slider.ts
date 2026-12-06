/** `@uniaria/react/slider`: Slider's named hooks. */

import { slider } from '@uniaria/core/slider';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useSlider` returns. */
export type SliderHandle = BehaviorHandle<typeof slider>;

/** `useBehavior(slider, props)`: spread `ui.parts.<name>` onto each part. */
export const useSlider: NamedHook<typeof slider> = namedHook('Slider', slider);

/** `useBehaviorState` for Slider: one value of its state. */
export const useSliderState: NamedStateHook<typeof slider> = useBehaviorState;
