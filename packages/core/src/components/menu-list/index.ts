/**
 * `@uniaria/core/menu-list` — the MenuList definition: a menu's list on
 * its own, with no popup. Render it with `useBehavior(menuList, props)` and
 * `getItemProps(part, key)` from `@uniaria/react`, or the `<uni-menu-list>`
 * element from `@uniaria/elements/menu-list`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { menuList } from './menu-list';

export { menuList } from './menu-list';
export type { MenuItemKind, MenuRun, MenuSelectionMode } from './menu-list';

export type MenuListProps = PropsOf<typeof menuList>;
export type MenuListState = StateOf<typeof menuList>;
