/** `@uniaria/react/toolbar`: Toolbar's named hooks. */

import { toolbar } from '@uniaria/core/toolbar';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useToolbar` returns. */
export type ToolbarHandle = BehaviorHandle<typeof toolbar>;

/**
 * `useBehavior(toolbar, props)`: spread `ui.parts.root` onto the element
 * around the controls. A toolbar rendered inside another becomes a group of
 * it on its own.
 */
export const useToolbar: NamedHook<typeof toolbar> = namedHook(
  'Toolbar',
  toolbar,
);

/** `useBehaviorState` for Toolbar: one value of its state. */
export const useToolbarState: NamedStateHook<typeof toolbar> = useBehaviorState;
