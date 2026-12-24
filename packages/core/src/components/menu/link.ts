/**
 * The `menu` link (Menu spec, Submenus): a menu inside an item of another
 * finds that menu through it and opens as its submenu. A key rather than
 * `ctx.owner(menu)`, since a definition can't name itself as its owner, and
 * inherited, as Toolbar's is: React and Vue know on the first render, and
 * the request on elements goes past other hosts to the nearest menu.
 */

import type { ChangeOptions, LinkKey } from '../../runtime';

/** A submenu, as it registers with the menu it opens from. */
export interface MenuSubmenu {
  isOpen(): boolean;
  /** Its list's id, for the trigger item's `aria-controls`. */
  listId(): string;
  /** Its popup, which the safe area leads to. */
  popup(): HTMLElement | null;
  /**
   * Opens it: with focus on its first item from a key or a press, else
   * with focus staying on its trigger item (a hover).
   */
  open(change: ChangeOptions, shouldFocus: boolean): void;
  /** Moves focus to its first item, as a key on its open trigger item does. */
  focusFirst(): void;
  close(change: ChangeOptions): void;
  /**
   * Closes its level on top as Escape does, reporting `dismiss`: a submenu
   * of its own that is open, else itself. Says whether it closed one; not
   * while keyboard dismissal is off.
   */
  dismiss(event?: unknown): boolean;
}

/** What a menu tells the menus inside its items. */
export interface MenuLinkApi {
  isOpen(): boolean;
  /** An item's id: what its submenu is named by. */
  itemIdOf(key: string): string;
  /** An item's element: what its submenu is placed beside. */
  itemElementOf(key: string): HTMLElement | null;
  /** The key of the item that holds `node`, or `null`. */
  itemKeyAround(node: Node | null): string | null;
  /**
   * Registers the submenu that `key` opens, and returns the function that
   * unregisters it.
   */
  registerSubmenu(key: string, submenu: MenuSubmenu): () => void;
  /** A registered submenu opened or closed. */
  submenuOpenChange(key: string, isOpen: boolean): void;
  /** Runs what may move focus out of this menu and those it opened from. */
  letFocusLeave<Result>(run: () => Result): Result;
  /** Closes this menu and every menu it opened from (an item ran). */
  closeTree(change?: ChangeOptions): void;
  /**
   * A release over a submenu's item: ends the press, drag and release
   * from the trigger of the menu the tree opened from, if `event` releases
   * it, and says whether it moved far enough to run the item.
   */
  releaseDrag(event: PointerEvent): boolean;
  /** Tab from inside a submenu: closes every level and moves on. */
  onPopupKeyDown(event: KeyboardEvent): void;
  /** Focus is in the menu or a submenu, and whether it is visible. */
  hasFocus(): boolean;
  isFocusVisible(): boolean;
}

/** The link to the menu around a submenu: `menu` in React, Vue and elements. */
export const menuLink: LinkKey<'menu', MenuLinkApi> = {
  name: 'menu',
  isInherited: true,
};
