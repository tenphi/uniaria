/** `@uniaria/react/slider`: Slider's named hooks. */

import { slider } from '@uniaria/core/slider';
import type { SliderValue, SliderValueOf } from '@uniaria/core/slider';

import { itemSupport } from './items';
import type { NamedStateHook, ReportingProps } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle, BehaviorProps } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useSlider` returns. */
export type SliderHandle = BehaviorHandle<typeof slider>;

/** What `useSlider` takes: its value says what the callbacks get. */
type Props<V extends SliderValue> = Omit<
  ReportingProps<BehaviorProps<typeof slider>, SliderValueOf<V>>,
  'value' | 'defaultValue'
> & {
  readonly value?: V | undefined;
  readonly defaultValue?: V | undefined;
};

/** `useBehavior(slider, props)`: spread `ui.parts.<name>` onto each part. */
export const useSlider: <V extends SliderValue = number>(
  props?: Props<V>,
) => SliderHandle = namedHook('Slider', slider, {
  items: itemSupport,
  owners: ownerSupport,
}) as (props?: object) => SliderHandle;

/** `useBehaviorState` for Slider: one value of its state. */
export const useSliderState: NamedStateHook<typeof slider> = useBehaviorState;
