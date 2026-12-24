/** `@uniaria/vue/command-palette`: CommandPalette's named composables, for `setup()`. */

import { commandPalette } from '@uniaria/core/command-palette';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-behavior-state';

/** What `useCommandPalette` returns. */
export type CommandPaletteHandle = BehaviorHandle<typeof commandPalette>;

/**
 * `useBehavior(commandPalette, props)`: bind `ui.parts.root` onto the
 * `<dialog>`, `ui.parts.input` and `ui.parts.list` onto the field and the
 * list, and `ui.getItemProps(part, key)` onto each command and group.
 */
export const useCommandPalette: NamedCollectionHook<typeof commandPalette> =
  namedHook('CommandPalette', commandPalette, {
    items: itemSupport,
  }) as NamedCollectionHook<typeof commandPalette>;

/** `useBehaviorState` for CommandPalette: one value of its state, as a ref. */
export const useCommandPaletteState: NamedStateHook<typeof commandPalette> =
  useBehaviorState;
