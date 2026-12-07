/**
 * `@uniaria/core/toolbar` — the Toolbar definition. Render it with
 * `useBehavior(toolbar, props)` from `@uniaria/react`, or the
 * `<uni-toolbar>` element from `@uniaria/elements/toolbar`. A toolbar
 * inside another finds it through the `toolbar` link and becomes a group.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { toolbar } from './toolbar';

export { toolbar } from './toolbar';
export { toolbarLink } from './link';
export type { ToolbarLinkApi, ToolbarOrientation } from './link';

export type ToolbarProps = PropsOf<typeof toolbar>;
export type ToolbarState = StateOf<typeof toolbar>;
