/** `@uniaria/react/button`: Button's named hooks. */

import { button } from '@uniaria/core/button';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useButton` returns. */
export type ButtonHandle = BehaviorHandle<typeof button>;

/** `useBehavior(button, props)`: spread `ui.parts.<name>` onto each part. */
export const useButton: NamedHook<typeof button> = namedHook('Button', button);

/** `useBehaviorState` for Button: one value of its state. */
export const useButtonState: NamedStateHook<typeof button> = useBehaviorState;
