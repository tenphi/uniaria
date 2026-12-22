/** `@uniaria/react/menu`: Menu's named hooks. */

import { menu } from '@uniaria/core/menu';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import { ownerSupport } from './owners';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useMenu` returns. */
export type MenuHandle = BehaviorHandle<typeof menu>;

/**
 * `useBehavior(menu, props)`: spread `ui.parts.<name>` onto the trigger,
 * the popup and the list, and `ui.getItemProps(part, key)` onto each item
 * and group.
 */
export const useMenu: NamedCollectionHook<typeof menu> = namedHook(
  'Menu',
  menu,
  { items: itemSupport, owners: ownerSupport },
) as NamedCollectionHook<typeof menu>;

/** `useBehaviorState` for Menu: one value of its state. */
export const useMenuState: NamedStateHook<typeof menu> = useBehaviorState;
