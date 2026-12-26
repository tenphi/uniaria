/**
 * MenuList's and Menu's props and public state, as the approved spec
 * (`packages/core/src/components/menu/spec.md`) defines them. Step 1 of
 * its Phases, MenuList and Menu with a button, uses them all; step 2's
 * context menus add a `target` part and no props; step 3's submenus add
 * `triggerKey`.
 */

import type { ActionDetails } from '../button/types';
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
  /**
   * What screen readers hear once an item has been pending for a second
   * (spec, Pending actions; owner, 2026-12-08, #362).
   */
  pendingAnnouncement: string;
  /**
   * The consumer's `action` handler (spec, Pending actions): a Promise it
   * returns, or passes to `details.waitUntil()`, keeps the item pending.
   * React and Vue pass it as the callback; elements call it from an
   * `action` listener, with the event as its details.
   */
  onAction: (key: string, details: ActionDetails) => unknown;
}

export interface MenuListState {
  value: readonly string[];
  focusedKey: string | null;
  isDisabled: boolean;
  /** The items whose action is pending, in the order they ran. */
  pendingKeys: readonly string[];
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
  /** A submenu's: the key of the item of its parent menu that opens it. */
  triggerKey: string | undefined;
}

export interface MenuState extends MenuListState {
  isOpen: boolean;
  isExiting: boolean;
  placement: 'top' | 'bottom' | 'left' | 'right' | undefined;
}
