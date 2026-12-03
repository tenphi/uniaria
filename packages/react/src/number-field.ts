/** `@uniaria/react/number-field`: NumberField's named hooks. */

import { numberField } from '@uniaria/core/number-field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useNumberField` returns. */
export type NumberFieldHandle = BehaviorHandle<typeof numberField>;

/** `useBehavior(numberField, props)`: spread `ui.parts.<name>` onto each part. */
export const useNumberField: NamedHook<typeof numberField> = namedHook(
  'NumberField',
  numberField,
);

/** `useBehaviorState` for NumberField: one value of its state. */
export const useNumberFieldState: NamedStateHook<typeof numberField> =
  useBehaviorState;
