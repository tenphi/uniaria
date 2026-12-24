/**
 * CommandList's props and public state, as the approved CommandPalette spec
 * (`packages/core/src/components/command-palette/spec.md`) defines them, for
 * the first of its Build steps: actions, links, shortcuts and pending
 * actions, and the third, pages.
 */

import type { ActionDetails } from '../button/types';
import type {
  VirtualizationProps,
  VirtualizationState,
} from '../listbox/types';

/** The item shape the accessors read by default. */
export interface CommandItem {
  key: string;
  textValue?: string;
  isDisabled?: boolean;
  /** A link: rendered as `<a>`. */
  href?: string;
  /** What `itemShortcut` shows, as `formatShortcut()` takes it. */
  shortcut?: string;
  /** A group's commands. */
  items?: readonly CommandItem[];
  /** The commands of the page it opens. */
  pageItems?: readonly CommandItem[];
}

export interface CommandListProps extends VirtualizationProps {
  items: readonly unknown[];
  getKey: (item: never) => string;
  getTextValue: (item: never) => string;
  isItemDisabled: (item: never) => boolean;
  getChildren: (item: never) => readonly unknown[] | undefined;
  getHref: (item: never) => string | undefined;
  getShortcut: (item: never) => string | undefined;
  getKeywords: (item: never) => readonly string[];
  disabledKeys: readonly string[];
  getPageItems: (item: never) => readonly unknown[] | undefined;
  /** The key of the command whose page shows; `null` is the first page. */
  page: string | null;
  defaultPage: string | null;
  pageAnnouncement: (name: string, count: number) => string;
  inputValue: string;
  defaultInputValue: string;
  filter:
    | ((textValue: string, inputValue: string, item: never) => boolean)
    | 'contains'
    | 'startsWith'
    | 'fuzzy'
    | false;
  locale: string | undefined;
  isLoading: boolean;
  loadingDelay: number;
  optionCountAnnouncement: (count: number) => string;
  /** What screen readers hear once a command has been pending for a second. */
  pendingAnnouncement: string;
  shouldFocusWrap: boolean;
  isDisabled: boolean;
  labelledBy: string | undefined;
  inputId: string | undefined;
  listId: string | undefined;
  /**
   * The consumer's `action` handler (Running a command): a Promise it
   * returns, or passes to `details.waitUntil()`, keeps the command pending.
   */
  onAction: (key: string, details: ActionDetails) => unknown;
}

export interface CommandListState extends VirtualizationState {
  inputValue: string;
  /** The trimmed text the filter matches now, or `''` while it shows all. */
  query: string;
  isFiltered: boolean;
  /** The highlighted command. */
  focusedKey: string | null;
  isEmpty: boolean;
  isDisabled: boolean;
  isFocusWithin: boolean;
  isFocusVisible: boolean;
  /** The commands whose action is pending, in the order they ran. */
  pendingKeys: readonly string[];
  /** The open page's command (Pages); `null` on the first page. */
  page: string | null;
  /** The text of that command. */
  pageName: string | null;
}
