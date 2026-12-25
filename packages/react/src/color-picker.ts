/** `@uniaria/react/color-picker`: ColorPicker's named hooks. */

import { colorPicker } from '@uniaria/core/color-picker';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useColorPicker` returns. */
export type ColorPickerHandle = BehaviorHandle<typeof colorPicker>;

/** `useBehavior(colorPicker, props)`: spread `ui.parts.<name>` onto each part. */
export const useColorPicker: NamedHook<typeof colorPicker> = namedHook(
  'ColorPicker',
  colorPicker,
  {
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for ColorPicker: one value of its state. */
export const useColorPickerState: NamedStateHook<typeof colorPicker> =
  useBehaviorState;
