/** `@uniaria/react/text-field`: TextField's named hooks. */

import { textField } from '@uniaria/core/text-field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useTextField` returns. */
export type TextFieldHandle = BehaviorHandle<typeof textField>;

/** `useBehavior(textField, props)`: spread `ui.parts.<name>` onto each part. */
export const useTextField: NamedHook<typeof textField> = namedHook(
  'TextField',
  textField,
);

/** `useBehaviorState` for TextField: one value of its state. */
export const useTextFieldState: NamedStateHook<typeof textField> =
  useBehaviorState;
