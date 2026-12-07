/**
 * MenuList's and Menu's props and public state, as the approved spec
 * (`packages/core/src/components/menu/spec.md`) defines them. Step 1 of
 * its Phases, MenuList and Menu with a button, uses them all; step 2's
 * context menus add a `target` part and no props. Submenus come in step 3.
 */

import type { PopoverPositionArea } from '../popover/types';

/** The item shape the accessors read by default. */
export interface MenuItem {
  key: string;
  textValue?: string;
  isDisabled?: boolean;
  /** A link: rendered as `<a>`. */
  href?: string;
  /** What `itemShortcut` shows, as `formatShortcut()` takes it. */
  shortcut?: string;
  /** A group's own mode (Selection). */
  selectionMode?: 'none' | 'single' | 'multiple';
  /** A group's items. */
  items?: readonly MenuItem[];
}

export type MenuSelectionMode = 'none' | 'single' | 'multiple';

export interface MenuListProps {
  items: readonly MenuItem[];
  disabledKeys: readonly string[];
  selectionMode: MenuSelectionMode;
  value: readonly string[];
  defaultValue: readonly string[];
  shouldFocusWrap: boolean;
  isDisabled: boolean;
  labelledBy: string | undefined;
}

export interface MenuListState {
  value: readonly string[];
  focusedKey: string | null;
  isDisabled: boolean;
}

export interface MenuProps extends MenuListProps {
  isOpen: boolean;
  defaultOpen: boolean;
  isDismissable: boolean;
  isKeyboardDismissDisabled: boolean;
  shouldCloseOnInteractOutside: ((target: Element) => boolean) | undefined;
  /** Popover's, passed on: a press outside reaches nothing else by default. */
  shouldBlockOutsidePress: boolean | ((target: Element) => boolean);
  shouldRestoreFocus: boolean;
  positionArea: PopoverPositionArea;
  positionTryFallbacks: string;
  triggerMode: 'press' | 'longPress';
  shouldCloseOnSelect: boolean | undefined;
}

export interface MenuState extends MenuListState {
  isOpen: boolean;
  placement: 'top' | 'bottom' | 'left' | 'right' | undefined;
}
