/**
 * `@uniaria/core/command-palette` — the CommandPalette definition: a command
 * list in a dialog, opened by a button and a shortcut. Render it with
 * `useBehavior(commandPalette, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-command-palette>` element from
 * `@uniaria/elements/command-palette`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { commandPalette } from './command-palette';

export { commandPalette } from './command-palette';

export type CommandPaletteProps = PropsOf<typeof commandPalette>;
export type CommandPaletteState = StateOf<typeof commandPalette>;
