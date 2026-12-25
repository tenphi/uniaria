/** `@uniaria/react/one-time-code-field`: OneTimeCodeField's named hooks. */

import { oneTimeCodeField } from '@uniaria/core/one-time-code-field';

import { itemSupport } from './items';
import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useOneTimeCodeField` returns. */
export type OneTimeCodeFieldHandle = BehaviorHandle<typeof oneTimeCodeField>;

/** `useBehavior(oneTimeCodeField, props)`: spread `ui.parts.<name>` onto each part. */
export const useOneTimeCodeField: NamedHook<typeof oneTimeCodeField> =
  namedHook('OneTimeCodeField', oneTimeCodeField, {
    items: itemSupport,
    owners: ownerSupport,
  });

/** `useBehaviorState` for OneTimeCodeField: one value of its state. */
export const useOneTimeCodeFieldState: NamedStateHook<typeof oneTimeCodeField> =
  useBehaviorState;
