/** `@uniaria/vue/command-list`: CommandList's named composables, for `setup()`. */

import { commandList } from '@uniaria/core/command-list';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useCommandList` returns. */
export type CommandListHandle = BehaviorHandle<typeof commandList>;

/**
 * `useBehavior(commandList, props)`: bind `ui.parts.input` and
 * `ui.parts.list` onto the field and the list, and
 * `ui.getItemProps(part, key)` onto each command and group.
 */
export const useCommandList: NamedCollectionHook<typeof commandList> =
  namedHook('CommandList', commandList, {
    items: itemSupport,
  }) as NamedCollectionHook<typeof commandList>;

/** `useBehaviorState` for CommandList: one value of its state, as a ref. */
export const useCommandListState: NamedStateHook<typeof commandList> =
  useBehaviorState;
