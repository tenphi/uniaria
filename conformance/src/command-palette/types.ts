/**
 * CommandPalette's props and public state, as the approved spec
 * (`packages/core/src/components/command-palette/spec.md`) defines them:
 * CommandList's, and Dialog's around them.
 */

import type { CommandListProps, CommandListState } from '../command-list/types';

export interface CommandPaletteProps extends CommandListProps {
  isOpen: boolean;
  defaultOpen: boolean;
  isDismissable: boolean;
  isKeyboardDismissDisabled: boolean;
  shouldRestoreFocus: boolean;
  /** Opens and closes the palette from anywhere on the page. */
  shortcut: string | undefined;
  shouldCloseOnSelect: boolean;
}

export interface CommandPaletteState extends CommandListState {
  isOpen: boolean;
  isExiting: boolean;
}
