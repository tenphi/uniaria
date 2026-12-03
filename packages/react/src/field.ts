/** `@uniaria/react/field`: Field's named hooks. */

import { field } from '@uniaria/core/field';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useField` returns. */
export type FieldHandle = BehaviorHandle<typeof field>;

/** `useBehavior(field, props)`: spread `ui.parts.<name>` onto each part. */
export const useField: NamedHook<typeof field> = namedHook('Field', field);

/** `useBehaviorState` for Field: one value of its state. */
export const useFieldState: NamedStateHook<typeof field> = useBehaviorState;
