/** `@uniaria/vue/tree`: Tree's named composables, for `setup()`. */

import { tree } from '@uniaria/core/tree';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useTree` returns. */
export type TreeHandle = BehaviorHandle<typeof tree>;

/**
 * `useBehavior(tree, props)`: bind `ui.parts.root` onto the tree and
 * `ui.getItemProps(part, key)` onto each row and its parts.
 */
export const useTree: NamedCollectionHook<typeof tree> = namedHook(
  'Tree',
  tree,
  { items: itemSupport },
) as NamedCollectionHook<typeof tree>;

/** `useBehaviorState` for Tree: one value of its state, as a ref. */
export const useTreeState: NamedStateHook<typeof tree> = useBehaviorState;
