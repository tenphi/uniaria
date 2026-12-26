/** `@uniaria/vue/color-picker`: ColorPicker's named composables, for `setup()`. */

import { colorPicker } from '@uniaria/core/color-picker';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useColorPicker` returns. */
export type ColorPickerHandle = BehaviorHandle<typeof colorPicker>;

/** `useBehavior(colorPicker, props)`: bind `ui.parts.<name>` onto each part. */
export const useColorPicker: NamedHook<typeof colorPicker> = namedHook(
  'ColorPicker',
  colorPicker,
  {
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for ColorPicker: one value of its state, as a ref. */
export const useColorPickerState: NamedStateHook<typeof colorPicker> =
  useBehaviorState;
