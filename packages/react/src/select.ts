/** `@uniaria/react/select`: Select's named hooks. */

import { select } from '@uniaria/core/select';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useSelect` returns. */
export type SelectHandle = BehaviorHandle<typeof select>;

/** `useBehavior(select, props)`: spread `ui.parts.<name>` onto each part. */
export const useSelect: NamedHook<typeof select> = namedHook('Select', select);

/** `useBehaviorState` for Select: one value of its state. */
export const useSelectState: NamedStateHook<typeof select> = useBehaviorState;
