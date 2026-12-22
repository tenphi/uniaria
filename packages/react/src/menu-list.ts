/** `@uniaria/react/menu-list`: MenuList's named hooks. */

import { menuList } from '@uniaria/core/menu-list';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useMenuList` returns. */
export type MenuListHandle = BehaviorHandle<typeof menuList>;

/**
 * `useBehavior(menuList, props)`: spread `ui.parts.root` onto the list and
 * `ui.getItemProps(part, key)` onto each item and group.
 */
export const useMenuList: NamedCollectionHook<typeof menuList> = namedHook(
  'MenuList',
  menuList,
  { items: itemSupport },
) as NamedCollectionHook<typeof menuList>;

/** `useBehaviorState` for MenuList: one value of its state. */
export const useMenuListState: NamedStateHook<typeof menuList> =
  useBehaviorState;
