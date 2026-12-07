/**
 * Tree's props and public state, as the approved spec
 * (`packages/core/src/components/tree/spec.md`) defines them, for step 1
 * of its Steps: the tree itself. Virtualization and reordering come in
 * later steps.
 */

/** The item shape the accessors read by default. */
export interface TreeItem {
  key: string;
  textValue?: string;
  isDisabled?: boolean;
  /** A link: rendered as `<a>`. */
  href?: string;
  /** `false`: the row has no checkbox (`isItemCheckable`). */
  isCheckable?: boolean;
  /** Its children; `[]` for a branch whose children aren't loaded yet. */
  items?: readonly TreeItem[];
}

export type TreeSelectionMode = 'none' | 'single' | 'multiple';

export type TreeCheckStrategy = 'leaf' | 'trunk' | 'branch' | 'independent';

export interface TreeProps {
  items: readonly TreeItem[];
  disabledKeys: readonly string[];
  selectionMode: TreeSelectionMode;
  isCheckable: boolean;
  checkStrategy: TreeCheckStrategy;
  value: readonly string[];
  defaultValue: readonly string[];
  expandedKeys: readonly string[];
  defaultExpandedKeys: readonly string[];
  shouldExpandOnPress: boolean;
  currentKey: string | null;
  loadingKeys: readonly string[];
  isDisabled: boolean;
  labelledBy: string | undefined;
}

export interface TreeState {
  value: readonly string[];
  expandedKeys: readonly string[];
  visibleKeys: readonly string[];
  focusedKey: string | null;
  isEmpty: boolean;
  isDisabled: boolean;
}
