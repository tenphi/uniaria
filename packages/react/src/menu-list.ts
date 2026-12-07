/** `@uniaria/react/menu-list`: MenuList's named hooks. */

import { menuList } from '@uniaria/core/menu-list';

import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior';

/** What `useMenuList` returns. */
export type MenuListHandle = BehaviorHandle<typeof menuList>;

/**
 * `useBehavior(menuList, props)`: spread `ui.parts.root` onto the list and
 * `ui.getItemProps(part, key)` onto each item and group.
 */
export const useMenuList: NamedCollectionHook<typeof menuList> = namedHook(
  'MenuList',
  menuList,
) as NamedCollectionHook<typeof menuList>;

/** `useBehaviorState` for MenuList: one value of its state. */
export const useMenuListState: NamedStateHook<typeof menuList> =
  useBehaviorState;
