/** `@uniaria/react/number-input`: NumberInput's named hooks. */

import { numberInput } from '@uniaria/core/number-input';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useNumberInput` returns. */
export type NumberInputHandle = BehaviorHandle<typeof numberInput>;

/** `useBehavior(numberInput, props)`: spread `ui.parts.<name>` onto each part. */
export const useNumberInput: NamedHook<typeof numberInput> = namedHook(
  'NumberInput',
  numberInput,
);

/** `useBehaviorState` for NumberInput: one value of its state. */
export const useNumberInputState: NamedStateHook<typeof numberInput> =
  useBehaviorState;
