/** `@uniaria/vue/color-field`: ColorField's named composables, for `setup()`. */

import { colorField } from '@uniaria/core/color-field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useColorField` returns. */
export type ColorFieldHandle = BehaviorHandle<typeof colorField>;

/** `useBehavior(colorField, props)`: bind `ui.parts.<name>` onto each part. */
export const useColorField: NamedHook<typeof colorField> = namedHook(
  'ColorField',
  colorField,
  {
    owners: ownerSupport,
  },
);

/** `useBehaviorState` for ColorField: one value of its state, as a ref. */
export const useColorFieldState: NamedStateHook<typeof colorField> =
  useBehaviorState;
