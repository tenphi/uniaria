/** `@uniaria/vue/text-input`: TextInput's named composables, for `setup()`. */

import { textInput } from '@uniaria/core/text-input';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useTextInput` returns. */
export type TextInputHandle = BehaviorHandle<typeof textInput>;

/** `useBehavior(textInput, props)`: bind `ui.parts.<name>` onto each part. */
export const useTextInput: NamedHook<typeof textInput> = namedHook(
  'TextInput',
  textInput,
);

/** `useBehaviorState` for TextInput: one value of its state, as a ref. */
export const useTextInputState: NamedStateHook<typeof textInput> =
  useBehaviorState;
