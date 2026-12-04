/** `@uniaria/vue/tabs`: Tabs' named composables, for `setup()`. */

import { tabs } from '@uniaria/core/tabs';

import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-behavior';
import { useBehaviorState } from './use-behavior-state';

/** What `useTabs` returns. */
export type TabsHandle = BehaviorHandle<typeof tabs>;

/** `useBehavior(tabs, props)`: bind `ui.parts.<name>` onto each part. */
export const useTabs: NamedCollectionHook<typeof tabs> = namedHook(
  'Tabs',
  tabs,
) as NamedCollectionHook<typeof tabs>;

/** `useBehaviorState` for Tabs: one value of its state, as a ref. */
export const useTabsState: NamedStateHook<typeof tabs> = useBehaviorState;
