/** `@uniaria/vue/text-field`: TextField's named composables, for `setup()`. */

import { textField } from '@uniaria/core/text-field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useTextField` returns. */
export type TextFieldHandle = BehaviorHandle<typeof textField>;

/** `useBehavior(textField, props)`: bind `ui.parts.<name>` onto each part. */
export const useTextField: NamedHook<typeof textField> = namedHook(
  'TextField',
  textField,
  { owners: ownerSupport },
);

/** `useBehaviorState` for TextField: one value of its state, as a ref. */
export const useTextFieldState: NamedStateHook<typeof textField> =
  useBehaviorState;
