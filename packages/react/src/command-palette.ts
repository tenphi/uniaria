/** `@uniaria/react/command-palette`: CommandPalette's named hooks. */

import { commandPalette } from '@uniaria/core/command-palette';

import { itemSupport } from './items';
import type { NamedCollectionHook, NamedStateHook } from './named-hooks';
import { namedHook } from './named-hooks';
import type { BehaviorHandle } from './use-instance';
import { useBehaviorState } from './use-instance';

/** What `useCommandPalette` returns. */
export type CommandPaletteHandle = BehaviorHandle<typeof commandPalette>;

/**
 * `useBehavior(commandPalette, props)`: spread `ui.parts.root` onto the
 * `<dialog>`, `ui.parts.input` and `ui.parts.list` onto the field and the
 * list, and `ui.getItemProps(part, key)` onto each command and group.
 */
export const useCommandPalette: NamedCollectionHook<typeof commandPalette> =
  namedHook('CommandPalette', commandPalette, {
    items: itemSupport,
  }) as NamedCollectionHook<typeof commandPalette>;

/** `useBehaviorState` for CommandPalette: one value of its state. */
export const useCommandPaletteState: NamedStateHook<typeof commandPalette> =
  useBehaviorState;
