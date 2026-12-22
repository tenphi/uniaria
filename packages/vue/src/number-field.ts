/** `@uniaria/vue/number-field`: NumberField's named composables, for `setup()`. */

import { numberField } from '@uniaria/core/number-field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useNumberField` returns. */
export type NumberFieldHandle = BehaviorHandle<typeof numberField>;

/** `useBehavior(numberField, props)`: bind `ui.parts.<name>` onto each part. */
export const useNumberField: NamedHook<typeof numberField> = namedHook(
  'NumberField',
  numberField,
  { owners: ownerSupport },
);

/** `useBehaviorState` for NumberField: one value of its state, as a ref. */
export const useNumberFieldState: NamedStateHook<typeof numberField> =
  useBehaviorState;
