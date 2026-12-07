/**
 * Tree's props and public state, as the approved spec
 * (`packages/core/src/components/tree/spec.md`) defines them: step 1 of its
 * Steps, the tree itself, and step 2, virtualization with Listbox's props
 * (Resolved questions 9). Reordering comes in step 3.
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

/**
 * The props Listbox's virtualization spec gives a list
 * (`packages/core/src/components/listbox/virtualization.md`), on the rows on
 * screen (step 2, Resolved questions 9).
 */
export interface TreeVirtualizationProps {
  /**
   * `VIRTUALIZER` from `@uniaria/testing`, which each adapter replaces with
   * `virtualizer` from `@uniaria/core/virtual`.
   */
  virtualizer: symbol | undefined;
  itemSize: number | ((key: string) => number) | undefined;
  shouldMeasureItems: boolean;
  overscan: number;
  initialItemCount: number;
}

export interface TreeProps extends TreeVirtualizationProps {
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
  /** Step 2: a `virtualizer` is set. */
  isVirtualized: boolean;
  /**
   * Step 2: the rows to render, in order. Virtualized, the rows on screen in
   * and near the view and the pinned ones; otherwise every row on screen
   * (`visibleKeys`).
   */
  renderedKeys: readonly string[];
}
