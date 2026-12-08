/**
 * `@uniaria/core/tree` — the Tree definition: a hierarchical list whose
 * rows open and close. Render it with `useBehavior(tree, props)` and
 * `getItemProps(part, key)` from `@uniaria/react`, or the `<uni-tree>`
 * element from `@uniaria/elements/tree`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { tree } from './tree';

export { tree } from './tree';
export type {
  TreeCheckStrategy,
  TreeReorderDetail,
  TreeReorderMessage,
  TreeRow,
  TreeSelectionMode,
} from './tree';

export type TreeProps = PropsOf<typeof tree>;
export type TreeState = StateOf<typeof tree>;
