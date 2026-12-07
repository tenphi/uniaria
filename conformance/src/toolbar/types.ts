/**
 * Toolbar's props and public state, as the approved spec
 * (`packages/core/src/components/toolbar/spec.md`) defines them. The
 * `toolbar` link isn't here: scenarios nest one toolbar in another as a
 * consumer does, and never pass the outer one themselves.
 */

export type ToolbarOrientation = 'horizontal' | 'vertical';

export interface ToolbarProps {
  orientation: ToolbarOrientation;
  shouldFocusWrap: boolean;
}

export interface ToolbarState {
  orientation: ToolbarOrientation;
  isNested: boolean;
}
