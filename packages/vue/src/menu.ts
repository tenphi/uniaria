/** `@uniaria/vue/menu`: Menu's named composables, for `setup()`. */

import { menu } from '@uniaria/core/menu';

import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useMenu` returns. */
export type MenuHandle = BehaviorHandle<typeof menu>;

/**
 * `useBehavior(menu, props)`: bind `ui.parts.<name>` onto the trigger,
 * the popup and the list, and `ui.getItemProps(part, key)` onto each item
 * and group.
 */
export const useMenu: NamedCollectionHook<typeof menu> = namedHook(
  'Menu',
  menu,
) as NamedCollectionHook<typeof menu>;

/** `useBehaviorState` for Menu: one value of its state, as a ref. */
export const useMenuState: NamedStateHook<typeof menu> = useBehaviorState;
