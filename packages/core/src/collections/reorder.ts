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
 * same index means the same place whichever item is dragged.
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
 * `isReversed` (a row right to left), passing means going the other way.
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

/**
 * Where a dragged item goes in a grid that wraps in rows: after every other
 * item on a row above the pointer, and every item on the pointer's row
 * whose middle it has passed. `rects` are the other items' boxes, in order.
 */
export function gridDropIndex(
  rects: readonly ReorderRect[],
  point: { readonly x: number; readonly y: number },
  options: { readonly isReversed?: boolean } = {},
): number {
  let index = 0;
  for (const rect of rects) {
    const middle = (rect.left + rect.right) / 2;
    const hasPassed = options.isReversed ? point.x < middle : point.x > middle;
    if (point.y > rect.bottom || (point.y >= rect.top && hasPassed)) index++;
  }
  return index;
}
