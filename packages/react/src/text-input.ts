/** `@uniaria/react/text-input`: TextInput's named hooks. */

import { textInput } from '@uniaria/core/text-input';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useTextInput` returns. */
export type TextInputHandle = BehaviorHandle<typeof textInput>;

/** `useBehavior(textInput, props)`: spread `ui.parts.<name>` onto each part. */
export const useTextInput: NamedHook<typeof textInput> = namedHook(
  'TextInput',
  textInput,
);

/** `useBehaviorState` for TextInput: one value of its state. */
export const useTextInputState: NamedStateHook<typeof textInput> =
  useBehaviorState;
