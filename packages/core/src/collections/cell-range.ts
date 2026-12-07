/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/selection/cell-range.ts):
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
 * Cell ranges (issue #122), DOM-free: the rectangle of cells from an anchor
 * to an end in a grid of rows and columns (`GridLayout`, as `gridMove`
 * reads it), as a spreadsheet selects them; the cells whose state a change
 * of range touches, so a definition rewrites only those; and tab-separated
 * text for copying and pasting cells, as spreadsheets exchange them. UI
 * SDK's `boundsOf`, `cellAttrs`, `byCellRange`, `cellsToText` and
 * `textToCells`, on keys instead of row and column numbers.
 */

import type { GridLayout } from './grid';

/** The sides of a range a cell sits on, for drawing its outline. */
export type CellRangeEdge = 'top' | 'right' | 'bottom' | 'left';

export interface CellRange {
  readonly anchor: string;
  readonly end: string;
  /** Rows and columns, from 0 and inclusive. */
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
  /** Every key inside, row by row. */
  readonly keys: readonly string[];
  includes(key: string): boolean;
  /**
   * The sides a key inside sits on, in the order top, right, bottom, left,
   * such as `'top left'`; `undefined` inside or outside the range. Beside a
   * short last row's missing cells, the range ends too.
   */
  edges(key: string): string | undefined;
}

/** Where each key sits, built once per layout. */
const positions = new WeakMap<readonly string[], Map<string, number>>();

function indexOf(keys: readonly string[], key: string): number | undefined {
  let map = positions.get(keys);
  if (!map) {
    map = new Map(keys.map((each, index) => [each, index]));
    positions.set(keys, map);
  }
  return map.get(key);
}

/**
 * The range from `anchor` to `end`, either way round, or `null` when the
 * layout lacks one of them. A grid whose last row is short ends it at the
 * column of its last key.
 */
export function cellRange(
  layout: Pick<GridLayout, 'keys' | 'columns'>,
  anchor: string,
  end: string,
): CellRange | null {
  const { keys } = layout;
  const columns = Math.max(1, Math.floor(layout.columns));
  const from = indexOf(keys, anchor);
  const to = indexOf(keys, end);
  if (from === undefined || to === undefined) return null;
  const top = Math.min(Math.floor(from / columns), Math.floor(to / columns));
  const bottom = Math.max(Math.floor(from / columns), Math.floor(to / columns));
  const left = Math.min(from % columns, to % columns);
  const right = Math.max(from % columns, to % columns);
  const inside: string[] = [];
  for (let row = top; row <= bottom; row++) {
    for (let column = left; column <= right; column++) {
      const key = keys[row * columns + column];
      if (key !== undefined) inside.push(key);
    }
  }
  const at = (key: string) => {
    const index = indexOf(keys, key);
    if (index === undefined) return null;
    const row = Math.floor(index / columns);
    const column = index % columns;
    const isInside =
      row >= top && row <= bottom && column >= left && column <= right;
    return isInside ? { row, column } : null;
  };
  return {
    anchor,
    end,
    top,
    left,
    bottom,
    right,
    keys: inside,
    includes: (key) => at(key) !== null,
    edges: (key) => {
      const cell = at(key);
      if (!cell) return undefined;
      // Beside a short last row's missing cells, the range ends too.
      const isMissing = (row: number, column: number) =>
        row * columns + column >= keys.length;
      const sides: CellRangeEdge[] = [];
      if (cell.row === top) sides.push('top');
      if (cell.column === right || isMissing(cell.row, cell.column + 1)) {
        sides.push('right');
      }
      if (cell.row === bottom || isMissing(cell.row + 1, cell.column)) {
        sides.push('bottom');
      }
      if (cell.column === left) sides.push('left');
      return sides.length > 0 ? sides.join(' ') : undefined;
    },
  };
}

/**
 * The keys whose state differs between two ranges of one layout: the cells
 * that joined or left, and those whose edges moved. Pass them to
 * `ctx.invalidateItems()`, so a range growing by a row rewrites that row
 * and the old edge, not the grid.
 */
export function cellRangeChanges(
  before: CellRange | null,
  after: CellRange | null,
): string[] {
  const changed = new Set<string>();
  const compare = (key: string) => {
    const was = before?.includes(key) ?? false;
    const is = after?.includes(key) ?? false;
    if (was !== is || before?.edges(key) !== after?.edges(key)) {
      changed.add(key);
    }
  };
  for (const key of before?.keys ?? []) compare(key);
  for (const key of after?.keys ?? []) compare(key);
  return [...changed];
}

/**
 * Rows of cells as spreadsheets copy them: tabs between cells, newlines
 * between rows, and a cell holding a tab, a newline or a quote in quotes,
 * its quotes doubled.
 */
export function cellsToText(rows: readonly (readonly string[])[]): string {
  const quote = (value: string) =>
    /[\t\n\r"]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  return rows.map((row) => row.map(quote).join('\t')).join('\n');
}

/**
 * Rows of cells from text spreadsheets copied: the reverse of
 * `cellsToText`, taking `\r\n` and `\r` line ends too, and ignoring the
 * newline a copied range ends with.
 */
export function textToCells(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = '';
  let isQuoted = false;
  let wasQuoted = false;
  const push = () => {
    rows[rows.length - 1]!.push(cell);
    cell = '';
    wasQuoted = false;
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index]!;
    if (isQuoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') {
        isQuoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === '' && !wasQuoted) {
      isQuoted = true;
      wasQuoted = true;
    } else if (char === '\t') {
      push();
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index++;
      push();
      rows.push([]);
    } else {
      cell += char;
    }
  }
  push();
  const last = rows[rows.length - 1]!;
  if (rows.length > 1 && last.length === 1 && last[0] === '') rows.pop();
  return rows;
}
