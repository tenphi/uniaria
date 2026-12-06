/** `@uniaria/vue/number-input`: NumberInput's named composables, for `setup()`. */

import { numberInput } from '@uniaria/core/number-input';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useNumberInput` returns. */
export type NumberInputHandle = BehaviorHandle<typeof numberInput>;

/** `useBehavior(numberInput, props)`: bind `ui.parts.<name>` onto each part. */
export const useNumberInput: NamedHook<typeof numberInput> = namedHook(
  'NumberInput',
  numberInput,
);

/** `useBehaviorState` for NumberInput: one value of its state, as a ref. */
export const useNumberInputState: NamedStateHook<typeof numberInput> =
  useBehaviorState;
