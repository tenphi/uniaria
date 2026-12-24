/** `@uniaria/vue/one-time-code-field`: OneTimeCodeField's named composables, for `setup()`. */

import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useOneTimeCodeField` returns. */
export type OneTimeCodeFieldHandle = BehaviorHandle<typeof oneTimeCodeField>;

/** `useBehavior(oneTimeCodeField, props)`: bind `ui.parts.<name>` onto each part. */
export const useOneTimeCodeField: NamedHook<typeof oneTimeCodeField> =
  namedHook('OneTimeCodeField', oneTimeCodeField, {
    items: itemSupport,
    owners: ownerSupport,
  });

/** `useBehaviorState` for OneTimeCodeField: one value of its state, as a ref. */
export const useOneTimeCodeFieldState: NamedStateHook<typeof oneTimeCodeField> =
  useBehaviorState;
