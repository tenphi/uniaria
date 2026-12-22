/** `@uniaria/react/field`: Field's named hooks. */

import { field } from '@uniaria/core/field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useField` returns. */
export type FieldHandle = BehaviorHandle<typeof field>;

/** `useBehavior(field, props)`: spread `ui.parts.<name>` onto each part. */
export const useField: NamedHook<typeof field> = namedHook('Field', field, {
  owners: ownerSupport,
});

/** `useBehaviorState` for Field: one value of its state. */
export const useFieldState: NamedStateHook<typeof field> = useBehaviorState;
