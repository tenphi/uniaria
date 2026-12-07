/**
 * `@uniaria/core/menu` — the Menu definition: a button that opens a menu.
 * Render it with `useBehavior(menu, props)` and `getItemProps(part, key)`
 * from `@uniaria/react`, or the `<uni-menu>` element from
 * `@uniaria/elements/menu`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { menu } from './menu';

export { menu } from './menu';
export type { MenuTriggerMode } from './menu';
export type { MenuSelectionMode } from '../menu-list/menu-list';
export type { PopoverDismissEvent, PopoverDismissReason } from '../popover';

export type MenuProps = PropsOf<typeof menu>;
export type MenuState = StateOf<typeof menu>;
