/** `@uniaria/vue/slider`: Slider's named composables, for `setup()`. */

import type { PropsOf } from '@uniaria/core';
import { slider } from '@uniaria/core/slider';
import type { SliderValue, SliderValueOf } from '@uniaria/core/slider';
import type { MaybeRefOrGetter } from 'vue';

import { itemSupport } from './items';
import type { NamedStateHook, ReportingProps } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useSlider` returns. */
export type SliderHandle = BehaviorHandle<typeof slider>;

/** What `useSlider` takes: its value says what the callbacks get. */
type Props<V extends SliderValue> = Omit<
  ReportingProps<PropsOf<typeof slider, Event>, SliderValueOf<V>>,
  'value' | 'defaultValue'
> & {
  readonly value?: V | undefined;
  readonly defaultValue?: V | undefined;
};

/** `useBehavior(slider, props)`: bind `ui.parts.<name>` onto each part. */
export const useSlider: <V extends SliderValue = number>(
  props?: MaybeRefOrGetter<Props<V>>,
) => SliderHandle = namedHook('Slider', slider, {
  items: itemSupport,
  owners: ownerSupport,
}) as (props?: object) => SliderHandle;

/** `useBehaviorState` for Slider: one value of its state, as a ref. */
export const useSliderState: NamedStateHook<typeof slider> = useBehaviorState;
