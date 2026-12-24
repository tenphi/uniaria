/** `@uniaria/vue/drawer`: Drawer's named composables, for `setup()`. */

import { drawer } from '@uniaria/core/drawer';

import type { NamedHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useDrawer` returns. */
export type DrawerHandle = BehaviorHandle<typeof drawer>;

/** `useBehavior(drawer, props)`: bind `ui.parts.<name>` onto each part. */
export const useDrawer: NamedHook<typeof drawer> = namedHook('Drawer', drawer);

/** `useBehaviorState` for Drawer: one value of its state, as a ref. */
export const useDrawerState: NamedStateHook<typeof drawer> = useBehaviorState;
