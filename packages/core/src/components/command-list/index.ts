/**
 * `@uniaria/core/command-list` — the CommandList definition: a search field
 * over a list of commands, with no popup. Render it with
 * `useBehavior(commandList, props)` and `getItemProps(part, key)` from
 * `@uniaria/react`, or the `<uni-command-list>` element from
 * `@uniaria/elements/command-list`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { commandList } from './command-list';

export { commandList } from './command-list';

export type CommandListProps = PropsOf<typeof commandList>;
export type CommandListState = StateOf<typeof commandList>;
