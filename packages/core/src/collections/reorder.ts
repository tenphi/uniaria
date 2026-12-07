/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/drag-and-drop/reorder.ts):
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
 * Reordering math (issue #111), DOM-free like the rest of `collections/`, so
 * it is tested without layout: moving keys to a place in an order, and the
 * place a dragged item goes to from the other items' boxes, for a list or a
 * grid that wraps in rows. UI SDK's `movedTo`, `dropIndex` and
 * `gridDropIndex`; the drag itself is `createDrag` in `dom/`.
 *
 * An index here counts the other items only, the ones not moving, so the
 * same index means the same place whichever item is dragged. A grid's rows
 * come from the boxes (`gridRows`), so items of different heights share a
 * row, where UI SDK compares the pointer with each box on its own.
 */

/** A box in client coordinates; a `DOMRect` fits as is. */
export interface ReorderRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * The order with `keys` moved, as one block in the order they have, to
 * `index` among the other keys (clamped). The same array when they are
 * there already, so a store compares it with `Object.is`.
 */
export function moveKeys<Key>(
  order: readonly Key[],
  keys: Iterable<Key>,
  index: number,
): readonly Key[] {
  const moving = new Set(keys);
  const block = order.filter((key) => moving.has(key));
  if (block.length === 0) return order;
  const rest = order.filter((key) => !moving.has(key));
  const to = Math.max(0, Math.min(rest.length, Math.floor(index)));
  if (block.every((key, offset) => order[to + offset] === key)) return order;
  return [...rest.slice(0, to), ...block, ...rest.slice(to)];
}

/**
 * Where a dragged item goes in a row or a column: after every other item
 * whose middle the pointer has passed. `middles` are the other items'
 * centers along the axis, in order; `position` is the pointer's. With
 * `isReversed` (a row right to left, or a list laid out in reverse, such
 * as a `column-reverse` column), passing means going the other way.
 */
export function dropIndex(
  middles: readonly number[],
  position: number,
  options: { readonly isReversed?: boolean } = {},
): number {
  let index = 0;
  for (const middle of middles) {
    if (options.isReversed ? middle > position : middle < position) index++;
  }
  return index;
}

/** A row of a grid: its items, from `start` to before `end`, and its span. */
export interface GridRow {
  readonly start: number;
  readonly end: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The rows of a grid from its items' boxes, in order. An item starts a new
 * row once it starts below the shortest item of the row so far, so items of
 * different heights in one row (aligned to its top, middle or end) stay in
 * it, and an item beside one that spans two rows starts the second. A row
 * goes from its highest top to its lowest bottom, or to where the next row
 * starts, whichever comes first.
 */
export function gridRows(rects: readonly ReorderRect[]): GridRow[] {
  const rows: { start: number; end: number; top: number; bottom: number }[] =
    [];
  let shortest = -Infinity;
  rects.forEach((rect, index) => {
    const row = rows.at(-1);
    // Within a pixel, for layouts that round.
    if (row && rect.top < shortest - 1) {
      row.end = index + 1;
      row.top = Math.min(row.top, rect.top);
      row.bottom = Math.max(row.bottom, rect.bottom);
      shortest = Math.min(shortest, rect.bottom);
      return;
    }
    if (row) row.bottom = Math.min(row.bottom, rect.top);
    rows.push({
      start: index,
      end: index + 1,
      top: rect.top,
      bottom: rect.bottom,
    });
    shortest = rect.bottom;
  });
  return rows;
}

/**
 * Where a dragged item goes in a grid that wraps in rows: after every other
 * item on a row above the pointer, and every item on the pointer's row
 * whose middle it has passed. `rects` are the other items' boxes, in order;
 * their rows are `gridRows()`, so a short item in a taller row counts by its
 * row, not by its own box. With `isReversed`, each row runs right to left;
 * the rows still run top to bottom.
 */
export function gridDropIndex(
  rects: readonly ReorderRect[],
  point: { readonly x: number; readonly y: number },
  options: { readonly isReversed?: boolean } = {},
): number {
  let index = 0;
  for (const row of gridRows(rects)) {
    for (let at = row.start; at < row.end; at++) {
      const rect = rects[at]!;
      const middle = (rect.left + rect.right) / 2;
      const hasPassed = options.isReversed
        ? point.x < middle
        : point.x > middle;
      if (point.y > row.bottom || (point.y >= row.top && hasPassed)) index++;
    }
  }
  return index;
}
