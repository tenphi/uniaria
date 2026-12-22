/** `@uniaria/vue/field`: Field's named composables, for `setup()`. */

import { field } from '@uniaria/core/field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useField` returns. */
export type FieldHandle = BehaviorHandle<typeof field>;

/** `useBehavior(field, props)`: bind `ui.parts.<name>` onto each part. */
export const useField: NamedHook<typeof field> = namedHook('Field', field, {
  owners: ownerSupport,
});

/** `useBehaviorState` for Field: one value of its state, as a ref. */
export const useFieldState: NamedStateHook<typeof field> = useBehaviorState;
