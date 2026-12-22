/** `@uniaria/vue/toolbar`: Toolbar's named composables, for `setup()`. */

import { toolbar } from '@uniaria/core/toolbar';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useToolbar` returns. */
export type ToolbarHandle = BehaviorHandle<typeof toolbar>;

/**
 * `useBehavior(toolbar, props)`: bind `ui.parts.root` onto the element
 * around the controls. A toolbar rendered inside another becomes a group of
 * it on its own.
 */
export const useToolbar: NamedHook<typeof toolbar> = namedHook(
  'Toolbar',
  toolbar,
  { owners: ownerSupport },
);

/** `useBehaviorState` for Toolbar: one value of its state, as a ref. */
export const useToolbarState: NamedStateHook<typeof toolbar> = useBehaviorState;
