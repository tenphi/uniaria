/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/drag-and-drop/tree-reorder.ts):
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
 * The math of reordering a tree (issue #111), DOM-free: the tree is a flat
 * list of rows in reading order, each with its level, so an item and the
 * rows under it are one block. A tree collection's `nodes` are such rows.
 * UI SDK's tree-reorder helpers, with levels from 1 as `aria-level` counts
 * (UI SDK's depths start at 0).
 *
 * - **Blocks move whole.** `moveTreeRows` moves an item and every row under
 *   it, which keep their levels relative to it.
 * - **No adoption.** `placeTreeRows` holds the level where the block fits
 *   between its new neighbors (`treeLevelRange`): no deeper than the child
 *   of the row above, and no shallower than the row below, which would
 *   otherwise become its child.
 */

/** One row of a tree in reading order: its key and its level, from 1. */
export interface TreeRow {
  readonly key: string;
  readonly level: number;
}

/** Where a row sits: under which parent, and its place among its siblings. */
export interface TreeRowPlace {
  /** The parent's key, or `null` at the top level. */
  readonly parent: string | null;
  /** Its place among the parent's children, from 0. */
  readonly index: number;
}

/** The index past the last row under `rows[index]`. */
export function subtreeEnd(rows: readonly TreeRow[], index: number): number {
  const level = rows[index]?.level ?? 0;
  let end = index + 1;
  while (end < rows.length && rows[end]!.level > level) end++;
  return end;
}

/** The index of `rows[index]`'s parent, if any, and its place among siblings. */
function placeAt(rows: readonly TreeRow[], index: number) {
  const level = rows[index]!.level;
  let parent: number | undefined;
  let position = 0;
  for (let at = index - 1; at >= 0 && parent === undefined; at--) {
    if (rows[at]!.level === level) position++;
    else if (rows[at]!.level < level) parent = at;
  }
  return { parent, position };
}

/** Where `rows[index]` sits: its parent's key and its place among siblings. */
export function treeRowPlace(
  rows: readonly TreeRow[],
  index: number,
): TreeRowPlace {
  const { parent, position } = placeAt(rows, index);
  return {
    parent: parent === undefined ? null : rows[parent]!.key,
    index: position,
  };
}

/**
 * The levels a block can take between two rows without changing anyone
 * else's parent: no deeper than the child of the row above, and no
 * shallower than the row below. With `maxLevel`, `min` can pass `max`:
 * nothing fits there.
 */
export function treeLevelRange(
  above: TreeRow | undefined,
  below: TreeRow | undefined,
  maxLevel = Infinity,
): { readonly min: number; readonly max: number } {
  return {
    min: below ? below.level : 1,
    max: Math.min(maxLevel, above ? above.level + 1 : 1),
  };
}

/** The deepest an item goes so the deepest row under it stays within `maxLevel`. */
export function blockMaxLevel(
  rows: readonly TreeRow[],
  keys: ReadonlySet<string>,
  maxLevel?: number,
): number | undefined {
  if (maxLevel === undefined) return undefined;
  const block = rows.filter((row) => keys.has(row.key));
  if (block.length === 0) return maxLevel;
  const below = Math.max(...block.map((row) => row.level)) - block[0]!.level;
  return Math.max(1, maxLevel - below);
}

/**
 * The rows with the block at `key` moved before the row `before`, or to
 * the end, at `level`, the rows under it keeping their levels relative to
 * it. The same array when it's already there, or `key` or `before` is
 * missing.
 */
export function moveTreeRows(
  rows: readonly TreeRow[],
  key: string,
  before: string | null,
  level: number,
): readonly TreeRow[] {
  const from = rows.findIndex((row) => row.key === key);
  if (from < 0) return rows;
  const end = subtreeEnd(rows, from);
  const shift = level - rows[from]!.level;
  const block = rows
    .slice(from, end)
    .map((row) => (shift ? { key: row.key, level: row.level + shift } : row));
  const rest = [...rows.slice(0, from), ...rows.slice(end)];
  const at =
    before === null ? rest.length : rest.findIndex((row) => row.key === before);
  if (at < 0 || (!shift && at === from)) return rows;
  rest.splice(at, 0, ...block);
  return rest;
}

/**
 * `moveTreeRows` with the level held where the block fits between its new
 * neighbors (`treeLevelRange`). The same array when nothing fits there.
 */
export function placeTreeRows(
  rows: readonly TreeRow[],
  key: string,
  before: string | null,
  level: number,
  maxLevel?: number,
): readonly TreeRow[] {
  const from = rows.findIndex((row) => row.key === key);
  if (from < 0) return rows;
  const block = new Set(
    rows.slice(from, subtreeEnd(rows, from)).map((row) => row.key),
  );
  const rest = rows.filter((row) => !block.has(row.key));
  const at =
    before === null ? rest.length : rest.findIndex((row) => row.key === before);
  if (at < 0) return rows;
  const range = treeLevelRange(
    rest[at - 1],
    rest[at],
    blockMaxLevel(rows, block, maxLevel),
  );
  if (range.min > range.max) return rows;
  return moveTreeRows(
    rows,
    key,
    before,
    Math.max(range.min, Math.min(range.max, level)),
  );
}

/** Whether two lists of rows hold the same keys at the same levels. */
export function isSameTreeRows(
  a: readonly TreeRow[],
  b: readonly TreeRow[],
): boolean {
  return (
    a.length === b.length &&
    a.every((row, index) => {
      const other = b[index]!;
      return row.key === other.key && row.level === other.level;
    })
  );
}

/**
 * Where the item at `rows[index]` goes among `rest`, new rows without it:
 * after the nearest sibling still under the same parent, else first under
 * that parent. `undefined` when the parent is gone.
 */
export function treeRowAnchor(
  rows: readonly TreeRow[],
  index: number,
  rest: readonly TreeRow[],
): { readonly before: string | null; readonly level: number } | undefined {
  const level = rows[index]!.level;
  const { parent } = placeAt(rows, index);
  const parentKey = parent === undefined ? null : rows[parent]!.key;
  const sibling = (key: string) => {
    const at = rest.findIndex((row) => row.key === key);
    if (at < 0) return -1;
    const found = placeAt(rest, at).parent;
    return (found === undefined ? null : rest[found]!.key) === parentKey
      ? at
      : -1;
  };
  for (let at = index - 1; at >= 0 && rows[at]!.level >= level; at--) {
    const found = rows[at]!.level === level ? sibling(rows[at]!.key) : -1;
    if (found >= 0) {
      return {
        before: rest[subtreeEnd(rest, found)]?.key ?? null,
        level: rest[found]!.level,
      };
    }
  }
  for (let at = index + 1; at < rows.length && rows[at]!.level >= level; at++) {
    const found = rows[at]!.level === level ? sibling(rows[at]!.key) : -1;
    if (found >= 0) {
      return { before: rest[found]!.key, level: rest[found]!.level };
    }
  }
  if (parentKey === null) return { before: rest[0]?.key ?? null, level: 1 };
  const at = rest.findIndex((row) => row.key === parentKey);
  if (at < 0) return undefined;
  return { before: rest[at + 1]?.key ?? null, level: rest[at]!.level + 1 };
}
