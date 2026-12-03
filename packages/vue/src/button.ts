/** `@uniaria/vue/button`: Button's named composables, for `setup()`. */

import { button } from '@uniaria/core/button';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useButton` returns. */
export type ButtonHandle = BehaviorHandle<typeof button>;

/** `useBehavior(button, props)`: bind `ui.parts.<name>` onto each part. */
export const useButton: NamedHook<typeof button> = namedHook('Button', button);

/** `useBehaviorState` for Button: one value of its state, as a ref. */
export const useButtonState: NamedStateHook<typeof button> = useBehaviorState;
