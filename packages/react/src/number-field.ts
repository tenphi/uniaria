/** `@uniaria/react/number-field`: NumberField's named hooks. */

import { numberField } from '@uniaria/core/number-field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useNumberField` returns. */
export type NumberFieldHandle = BehaviorHandle<typeof numberField>;

/** `useBehavior(numberField, props)`: spread `ui.parts.<name>` onto each part. */
export const useNumberField: NamedHook<typeof numberField> = namedHook(
  'NumberField',
  numberField,
  { owners: ownerSupport },
);

/** `useBehaviorState` for NumberField: one value of its state. */
export const useNumberFieldState: NamedStateHook<typeof numberField> =
  useBehaviorState;
