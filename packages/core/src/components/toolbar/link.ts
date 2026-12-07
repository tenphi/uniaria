/**
 * The `toolbar` link (Toolbar spec, Resolved questions 7): a toolbar inside
 * another finds the outer one through it and becomes a group. It is
 * inherited, as Form's `form` is, so React and Vue know on the first render
 * and the server HTML has the right role, and the request on elements goes
 * past other hosts to the nearest toolbar. A key of its own, so a component
 * that reads it (a future ToggleGroup, Button's `isFocusableWhenDisabled`
 * default) doesn't bundle Toolbar.
 */

import type { LinkKey } from '../../runtime';

export type ToolbarOrientation = 'horizontal' | 'vertical';

/** What a toolbar tells the components inside it. */
export interface ToolbarLinkApi {
  /** The orientation in effect. */
  orientation(): ToolbarOrientation;
  /** Whether this toolbar is inside another one. */
  isNested(): boolean;
}

/** The link to the toolbar around a component: `toolbar` in React, Vue and elements. */
export const toolbarLink: LinkKey<'toolbar', ToolbarLinkApi> = {
  name: 'toolbar',
  isInherited: true,
};
