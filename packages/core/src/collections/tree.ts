/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/lists/tree-collection.ts, tree-checked.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * A tree collection (issue #115): items with children, for a tree, a tree
 * select or nested navigation, as the WAI-ARIA Authoring Practices' tree
 * view describes.
 *
 * - `createTreeCollection()` reads every node once: its parent, children,
 *   level, and place among its siblings (`aria-level`, `aria-posinset`,
 *   `aria-setsize`).
 * - `visible(expandedKeys)` flattens the open branches into rows, as a
 *   `ListCollection`, so roving focus, selection and typeahead work on a
 *   tree unchanged. A virtualized tree keeps the focused row rendered, as
 *   Listbox does, since roving focus moves DOM focus.
 * - `treeKeyAction()` is the tree's keys: Right opens a branch or enters it,
 *   Left closes it or goes to the parent, `*` opens the siblings.
 * - `treeCheckStates()` and `toggleTreeChecked()` are checkboxes that
 *   cascade, with a mixed state, under one of UI SDK's four strategies,
 *   looking through the nodes that can't change, as UI Kit does.
 *
 * A node whose `getChildren()` returns an empty array is a branch whose
 * children aren't loaded yet: it opens like any branch, and the consumer
 * loads its children then. Accessors left out read the list's default item
 * shape, `items` holding a branch's children. DOM-free, like the rest of
 * `collections/`.
 */

import type { GridKeyInput } from './grid';
import { navigationIntent } from './navigation';
import { createListCollection, withDefaults } from './list';
import type { DefaultItem, ListCollection } from './list';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** How a tree collection reads its items. */
export interface TreeAccessors<Item> {
  getKey(item: Item): string;
  getTextValue(item: Item): string;
  isDisabled?(item: Item): boolean;
  /**
   * A branch's children, `undefined` for a leaf. An empty array is a branch
   * whose children aren't loaded yet.
   */
  getChildren(item: Item): readonly Item[] | undefined;
}

export interface TreeNode<Item> {
  readonly key: string;
  readonly item: Item;
  readonly textValue: string;
  readonly isDisabled: boolean;
  /** The parent's key, or `null` for a root. */
  readonly parent: string | null;
  /** The children's keys, in order. */
  readonly children: readonly string[];
  /** It has children, or `getChildren()` gave an empty array for it. */
  readonly isBranch: boolean;
  /** 1 for a root, as `aria-level` counts. */
  readonly level: number;
  /** Its place among its siblings, from 1, as `aria-posinset` counts. */
  readonly posInSet: number;
  /** How many siblings it has, itself included (`aria-setsize`). */
  readonly setSize: number;
}

export interface TreeCollection<Item> {
  /** Every node, depth first, parents before their children. */
  readonly nodes: readonly TreeNode<Item>[];
  /** The roots' keys, in order. */
  readonly roots: readonly string[];
  /** Keys that appear more than once; all but the first are dropped. */
  readonly duplicates: readonly string[];
  get(key: string): TreeNode<Item> | undefined;
  /** The keys from the parent up to the root. */
  ancestors(key: string): string[];
  /** Every key under `key`, depth first. */
  descendants(key: string): string[];
  /** Every branch's key, depth first: what "expand all" opens. */
  branches(): string[];
  /**
   * The rows on screen: the roots, and the children of every branch in
   * `expandedKeys` whose ancestors are all expanded too. Each row's `item`
   * is its node.
   */
  visible(expandedKeys: Iterable<string>): ListCollection<TreeNode<Item>>;
}

/**
 * Items shaped as `DefaultItem`, children in `items`, need no accessors;
 * others need `getKey` at least.
 */
export function createTreeCollection<Item extends DefaultItem>(
  items: readonly Item[],
  accessors?: Partial<TreeAccessors<Item>>,
  disabledKeys?: Iterable<string>,
): TreeCollection<Item>;
export function createTreeCollection<Item>(
  items: readonly Item[],
  accessors: Partial<TreeAccessors<Item>> & Pick<TreeAccessors<Item>, 'getKey'>,
  disabledKeys?: Iterable<string>,
): TreeCollection<Item>;
export function createTreeCollection<Item>(
  items: readonly Item[],
  given: Partial<TreeAccessors<Item>> = {},
  disabledKeys: Iterable<string> = [],
): TreeCollection<Item> {
  const accessors = withDefaults(given);
  const disabled = new Set(disabledKeys);
  const nodes: TreeNode<Item>[] = [];
  const byKey = new Map<string, TreeNode<Item>>();
  const duplicates: string[] = [];

  /** Adds `siblings` under `parent`, depth first; returns their keys. */
  const add = (
    siblings: readonly Item[],
    parent: string | null,
    level: number,
  ): string[] => {
    const added: Mutable<TreeNode<Item>>[] = [];
    for (const item of siblings) {
      const key = accessors.getKey(item);
      if (byKey.has(key)) {
        duplicates.push(key);
        continue;
      }
      const childItems = accessors.getChildren(item);
      const node: Mutable<TreeNode<Item>> = {
        key,
        item,
        textValue: accessors.getTextValue(item) ?? '',
        isDisabled: disabled.has(key) || accessors.isDisabled(item),
        parent,
        children: [],
        isBranch: childItems !== undefined,
        level,
        posInSet: added.length + 1,
        // Known once every sibling is read.
        setSize: 0,
      };
      nodes.push(node);
      byKey.set(key, node);
      added.push(node);
      if (childItems) node.children = add(childItems, key, level + 1);
    }
    for (const node of added) node.setSize = added.length;
    return added.map((node) => node.key);
  };
  const roots = add(items, null, 1);

  const descendants = (key: string): string[] => {
    const keys: string[] = [];
    const walk = (each: string) => {
      for (const child of byKey.get(each)?.children ?? []) {
        keys.push(child);
        walk(child);
      }
    };
    walk(key);
    return keys;
  };

  return {
    nodes,
    roots,
    duplicates,
    get: (key) => byKey.get(key),
    ancestors(key) {
      const keys: string[] = [];
      for (
        let parent = byKey.get(key)?.parent ?? null;
        parent !== null;
        parent = byKey.get(parent)?.parent ?? null
      ) {
        keys.push(parent);
      }
      return keys;
    },
    descendants,
    branches: () =>
      nodes.filter((node) => node.isBranch).map((node) => node.key),
    visible(expandedKeys) {
      const expanded = new Set(expandedKeys);
      const rows: TreeNode<Item>[] = [];
      const walk = (keys: readonly string[]) => {
        for (const key of keys) {
          const node = byKey.get(key)!;
          rows.push(node);
          if (expanded.has(key)) walk(node.children);
        }
      };
      walk(roots);
      // A node has the default shape, with no `items`.
      return createListCollection(rows);
    },
  };
}

/** The parts of a key event the tree reads, as a grid's; a `KeyboardEvent` fits. */
export type TreeKeyInput = GridKeyInput;

/** What a key does in a tree: move focus, or open or close branches. */
export type TreeKeyAction =
  | { readonly type: 'focus'; readonly key: string }
  | { readonly type: 'expand'; readonly keys: readonly string[] }
  | { readonly type: 'collapse'; readonly key: string };

export interface TreeKeyOptions {
  /** The rows on screen: `tree.visible(expandedKeys)`. */
  readonly rows: ListCollection<unknown>;
  isExpanded(key: string): boolean;
  /** Right to left: Left and Right swap. */
  readonly isRtl?: boolean;
  /**
   * Disabled rows stay in the arrow order, as with roving focus's option
   * of the same name, and `*` opens disabled branches too.
   */
  readonly isFocusableWhenDisabled?: boolean;
  /**
   * An Apple device: Alt moves focus alone there, and Ctrl and Meta with an
   * arrow are the system's (`navigationIntent`).
   */
  readonly isApple?: boolean;
  /**
   * Enter opens a closed branch and closes an open one, for a tree whose
   * rows have no action of their own (React Aria's tree without
   * `onAction`). Enter on a leaf is still left alone.
   */
  readonly shouldToggleOnEnter?: boolean;
}

/**
 * What `input` does on the row `from` (APG tree view):
 *
 * - Down and Up: the next or previous row; Home and End: the first or last.
 * - Right: opens a closed branch; on an open one, goes to its first child.
 * - Left: closes an open branch; elsewhere, goes to the parent.
 * - `*`: opens every closed branch among `from`'s siblings.
 * - Enter, with `shouldToggleOnEnter`: opens or closes a branch.
 *
 * Disabled rows are skipped, and `*` leaves disabled branches closed, unless
 * `isFocusableWhenDisabled` is set. `null` means the key is the tree's but has
 * nothing to do (Up on the first row, Right on a leaf), `undefined` that it
 * isn't the tree's: Enter (unless it toggles a branch), Space, letters, and
 * modifiers `navigationIntent` leaves to the page.
 *
 * Shift and Ctrl (Alt on Apple devices) act as the plain key does, as in
 * React Aria, so a tree that selects can extend its selection or move focus
 * alone: read which with `navigationIntent(input)`.
 */
export function treeKeyAction<Item>(
  tree: TreeCollection<Item>,
  from: string,
  input: TreeKeyInput,
  options: TreeKeyOptions,
): TreeKeyAction | null | undefined {
  const isStar = input.key === '*';
  // Shift types the asterisk on most layouts, so only it may come with `*`.
  const isLeftAlone = isStar
    ? input.ctrlKey || input.metaKey || input.altKey
    : !navigationIntent(input, { isApple: options.isApple });
  if (isLeftAlone) return undefined;
  const { rows } = options;
  const isFocusableWhenDisabled = options.isFocusableWhenDisabled ?? false;
  const canFocus = (key: string) =>
    isFocusableWhenDisabled ? rows.get(key) !== undefined : rows.isEnabled(key);
  const { keys } = rows;
  const first = () =>
    isFocusableWhenDisabled ? (keys[0] ?? null) : rows.first();
  const last = () =>
    isFocusableWhenDisabled ? (keys[keys.length - 1] ?? null) : rows.last();
  /** The row after or before `from`; the first from a row not on screen. */
  const step = (direction: 1 | -1) => {
    if (rows.get(from) === undefined) return first();
    if (!isFocusableWhenDisabled) {
      return direction > 0 ? rows.next(from) : rows.previous(from);
    }
    return keys[keys.indexOf(from) + direction] ?? null;
  };
  const focus = (key: string | null): TreeKeyAction | null =>
    key === null || key === from ? null : { type: 'focus', key };
  const node = tree.get(from);
  if (isStar) {
    const siblings = node?.parent
      ? tree.get(node.parent)!.children
      : tree.roots;
    const closed = siblings.filter((key) => {
      const sibling = tree.get(key);
      return (
        sibling?.isBranch &&
        (isFocusableWhenDisabled || !sibling.isDisabled) &&
        !options.isExpanded(key)
      );
    });
    return closed.length > 0 ? { type: 'expand', keys: closed } : null;
  }
  const isRtl = options.isRtl ?? false;
  const key =
    input.key === 'ArrowRight' && isRtl
      ? 'ArrowLeft'
      : input.key === 'ArrowLeft' && isRtl
        ? 'ArrowRight'
        : input.key;
  switch (key) {
    case 'ArrowDown':
      return focus(step(1));
    case 'ArrowUp':
      return focus(step(-1));
    case 'Home':
      return focus(first());
    case 'End':
      return focus(last());
    case 'ArrowRight': {
      if (!node?.isBranch) return node ? null : focus(first());
      if (!options.isExpanded(from)) return { type: 'expand', keys: [from] };
      return focus(node.children.find(canFocus) ?? null);
    }
    case 'ArrowLeft': {
      if (!node) return focus(first());
      if (node.isBranch && options.isExpanded(from)) {
        return { type: 'collapse', key: from };
      }
      return node.parent !== null && canFocus(node.parent)
        ? focus(node.parent)
        : null;
    }
    case 'Enter': {
      const hasModifier =
        input.shiftKey || input.ctrlKey || input.metaKey || input.altKey;
      const canToggle =
        node?.isBranch && (isFocusableWhenDisabled || !node.isDisabled);
      if (!options.shouldToggleOnEnter || hasModifier || !canToggle) {
        return undefined;
      }
      return options.isExpanded(from)
        ? { type: 'collapse', key: from }
        : { type: 'expand', keys: [from] };
    }
    default:
      return undefined;
  }
}

/** How a checked value names what is checked. */
export type TreeCheckStrategy = 'leaf' | 'trunk' | 'branch' | 'independent';

/** A node's checkbox, as `aria-checked` names it. */
export type TreeCheckState = 'checked' | 'unchecked' | 'mixed';

/** How tree checkboxes read and write a value. */
export interface TreeCheckOptions {
  /** How the value names what is checked; `leaf` by default. */
  readonly strategy?: TreeCheckStrategy;
  /**
   * Whether a node's checkbox can change, apart from whether its row is
   * disabled: `false` for a row with no checkbox, or a locked one (UI SDK's
   * `checkable`, UI Kit's `isCheckable` and `isCheckboxDisabled`). A
   * disabled node can't change either.
   */
  checkable?(key: string): boolean;
}

/** A node with no children checks as a leaf, a branch not loaded yet too. */
const isLeaf = (tree: TreeCollection<unknown>, key: string) =>
  (tree.get(key)?.children.length ?? 0) === 0;

/** The strategy, and whether a node's checkbox can change. */
function checkOptions(
  tree: TreeCollection<unknown>,
  options: TreeCheckStrategy | TreeCheckOptions,
) {
  const resolved: TreeCheckOptions =
    typeof options === 'string' ? { strategy: options } : options;
  const isUsable = (key: string) => {
    const node = tree.get(key);
    return !!node && !node.isDisabled && (resolved.checkable?.(key) ?? true);
  };
  return { strategy: resolved.strategy ?? 'leaf', isUsable };
}

/**
 * The leaves a value stands for. A leaf in it stands for itself, and a
 * branch for every usable leaf under it, looking through the nodes that
 * can't change (UI Kit), or for all of them when none is usable. That holds
 * whatever the strategy, so a value written for another strategy, or
 * checked before the branch's children loaded, reads the same.
 */
function checkedLeaves(
  tree: TreeCollection<unknown>,
  value: Iterable<string>,
  isUsable: (key: string) => boolean,
): Set<string> {
  const leaves = new Set<string>();
  for (const key of value) {
    if (!tree.get(key)) continue;
    if (isLeaf(tree, key)) {
      leaves.add(key);
      continue;
    }
    const below = tree.descendants(key).filter((each) => isLeaf(tree, each));
    const usable = below.filter(isUsable);
    for (const leaf of usable.length > 0 ? usable : below) leaves.add(leaf);
  }
  return leaves;
}

/** Each node's checkbox for a set of checked leaves, in one pass. */
function leafStates(
  tree: TreeCollection<unknown>,
  leaves: ReadonlySet<string>,
  isUsable: (key: string) => boolean,
): (key: string) => TreeCheckState {
  // Per node: its leaves, checked ones, usable ones and checked usable ones.
  const counts = new Map<string, readonly [number, number, number, number]>();
  const states = new Map<string, TreeCheckState>();
  // Children come after their parent, so walk backwards: each branch adds
  // up its children's counts.
  for (let index = tree.nodes.length - 1; index >= 0; index--) {
    const node = tree.nodes[index]!;
    if (node.children.length === 0) {
      const isChecked = leaves.has(node.key);
      const isNodeUsable = isUsable(node.key);
      counts.set(node.key, [
        1,
        isChecked ? 1 : 0,
        isNodeUsable ? 1 : 0,
        isNodeUsable && isChecked ? 1 : 0,
      ]);
      states.set(node.key, isChecked ? 'checked' : 'unchecked');
      continue;
    }
    let [total, checked, usable, usableChecked] = [0, 0, 0, 0];
    for (const child of node.children) {
      const [a, b, c, d] = counts.get(child)!;
      total += a;
      checked += b;
      usable += c;
      usableChecked += d;
    }
    counts.set(node.key, [total, checked, usable, usableChecked]);
    // A leaf that can't change doesn't keep its branch from being checked
    // (UI Kit), unless no leaf under it can change.
    const isChecked = usable > 0 ? usableChecked === usable : checked === total;
    states.set(
      node.key,
      isChecked ? 'checked' : checked > 0 ? 'mixed' : 'unchecked',
    );
  }
  return (key) => states.get(key) ?? 'unchecked';
}

/**
 * Every node's checkbox for a checked value, computed in one pass, so
 * reading a node is a lookup however big its branch is:
 *
 * - `leaf` (default): the value holds checked leaves, and a branch is
 *   checked when every usable leaf under it is, mixed when some leaf is.
 * - `trunk`: the outermost fully checked nodes, so a checked folder stands
 *   for everything in it, and the checked leaves that can't change.
 * - `branch`: every fully checked node, branches and leaves.
 * - `independent`: each node on its own, never mixed.
 *
 * The first three read a value alike; they differ in what
 * `toggleTreeChecked()` writes. A node is usable unless it is disabled or
 * `checkable(key)` returns `false`.
 */
export function treeCheckStates(
  tree: TreeCollection<unknown>,
  value: Iterable<string>,
  options: TreeCheckStrategy | TreeCheckOptions = 'leaf',
): (key: string) => TreeCheckState {
  const { strategy, isUsable } = checkOptions(tree, options);
  if (strategy === 'independent') {
    const checked = new Set(value);
    return (key) => (checked.has(key) ? 'checked' : 'unchecked');
  }
  return leafStates(tree, checkedLeaves(tree, value, isUsable), isUsable);
}

/** The value for the checked leaves, written as `strategy` names them. */
function valueOf(
  tree: TreeCollection<unknown>,
  leaves: ReadonlySet<string>,
  strategy: Exclude<TreeCheckStrategy, 'independent'>,
  isUsable: (key: string) => boolean,
): string[] {
  if (strategy === 'leaf') {
    return tree.nodes
      .filter((node) => node.children.length === 0 && leaves.has(node.key))
      .map((node) => node.key);
  }
  const state = leafStates(tree, leaves, isUsable);
  const checked = tree.nodes.filter((node) => state(node.key) === 'checked');
  if (strategy === 'branch') return checked.map((node) => node.key);
  const listed = new Set(
    checked
      .filter(
        (node) => node.parent === null || state(node.parent) !== 'checked',
      )
      .map((node) => node.key),
  );
  // A checked folder stands for its usable leaves only, so a checked leaf
  // that can't change is listed too.
  const covered = checkedLeaves(tree, listed, isUsable);
  for (const leaf of leaves) if (!covered.has(leaf)) listed.add(leaf);
  return tree.nodes
    .filter((node) => listed.has(node.key))
    .map((node) => node.key);
}

/**
 * The checked value after `key`'s checkbox is pressed. A branch checks
 * every usable leaf under it unless they are all checked already, then
 * unchecks them. A node that can't change (disabled, or refused by
 * `checkable`) keeps its state, and pressing one, or a branch with no
 * usable leaf under it, returns the value as it was. Cascades look through
 * it, as in UI Kit: a disabled branch neither stops one from reaching the
 * usable rows under it nor keeps its parent from being checked (UI SDK's
 * refused node shields what is under it). Keys the tree doesn't hold
 * (children not loaded yet, rows a filter left out) stay in the value,
 * first, as React Aria's selection keeps keys its collection lacks; UI SDK
 * drops them.
 */
export function toggleTreeChecked(
  tree: TreeCollection<unknown>,
  value: Iterable<string>,
  key: string,
  options: TreeCheckStrategy | TreeCheckOptions = 'leaf',
): string[] {
  const { strategy, isUsable } = checkOptions(tree, options);
  const current = [...value];
  if (!isUsable(key)) return current;
  if (strategy === 'independent') {
    return current.includes(key)
      ? current.filter((each) => each !== key)
      : [...current, key];
  }
  const affected = (
    isLeaf(tree, key)
      ? [key]
      : tree.descendants(key).filter((each) => isLeaf(tree, each))
  ).filter(isUsable);
  if (affected.length === 0) return current;
  const leaves = checkedLeaves(tree, current, isUsable);
  const shouldCheck = !affected.every((leaf) => leaves.has(leaf));
  for (const leaf of affected) {
    if (shouldCheck) leaves.add(leaf);
    else leaves.delete(leaf);
  }
  const foreign = current.filter((each) => !tree.get(each));
  return [...foreign, ...valueOf(tree, leaves, strategy, isUsable)];
}
