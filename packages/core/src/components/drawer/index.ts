/**
 * `@uniaria/core/drawer` — the Drawer definition. Render it with
 * `useBehavior(drawer, props)` from `@uniaria/react` or the `<uni-drawer>`
 * element from `@uniaria/elements/drawer`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { drawer } from './drawer';

export { drawer } from './drawer';
export type {
  DrawerDismissEvent,
  DrawerDismissReason,
  DrawerSide,
  SnapPoint,
} from './drawer';

export type DrawerProps = PropsOf<typeof drawer>;
export type DrawerState = StateOf<typeof drawer>;
