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
 * Selecting a rectangle of cells, as a spreadsheet does (issue #122): Shift
 * with the arrows grows it from the active cell, a drag paints it, Shift
 * with a press stretches it, and Shift or Control with Space takes whole
 * rows or columns. UI SDK's `createCellRange`, on keys: it sits beside the
 * roving focus that keeps the active cell, and reads the grid as
 * `gridMove()` does (`GridLayout`), with the math in
 * `collections/cell-range.ts`.
 *
 * - **The active cell** keeps focus while the range grows, as in a
 *   spreadsheet; a key the roving focus handles moves it and drops the
 *   range.
 * - **Pointer.** A mouse or pen press drops the range, and a drag from it
 *   paints one to the cell under the pointer. Touch only focuses, so a
 *   finger scrolls the grid. Near a scroller's edge, a paint scrolls it
 *   (`createAutoScroll`) and reaches the cells that come into view.
 * - **Announcements.** A range the keyboard changed is announced ("2 rows
 *   by 3 columns selected"), since only the active cell is read.
 * - **Cells that go.** A range that lost a corner, when the layout changed,
 *   is no range: Shift grows one from the active cell, and Escape is left
 *   alone.
 * - **A short last row.** Shift with Right or End stops at its last cell,
 *   and Shift+Space there takes it alone. Whole rows, whole columns and
 *   every cell hold it: their range runs from the top right corner to the
 *   bottom left one, the rectangle that holds every cell.
 *
 * Not built: ranges in rows that aren't rendered (the layout's keys are the
 * rendered grid's).
 */

import { cellRange, cellRangeChanges, cellsToText } from '../collections';
import type { CellRange, GridLayout } from '../collections';
import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { createAutoScroll } from './auto-scroll';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { isComposing } from './events';
import { isRtl } from './locale';
import { isTextEntry } from './shortcuts';
import type {
  DomItemHandlers,
  DomKeyedPartProps,
  DomPartProps,
  InteractionContext,
} from './types';
import { mergeHandlers } from './types';

/** What a cell range needs of `setup()`'s context. */
export interface CellRangeContext extends InteractionContext {
  itemElement(part: string, key: string): unknown;
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
  invalidateItems(keys?: Iterable<string>): void;
  watchItems<T>(
    read: () => T,
    keys?: (value: T, previous: T) => Iterable<string>,
  ): void;
}

/** A range's two corners: the cell it started at and the cell it reaches. */
export interface CellRangeValue {
  readonly anchor: string;
  readonly end: string;
}

export interface CellRangeOptions {
  /** The cell part. */
  readonly item: string;
  /** The grid's cells, row by row, and its columns. */
  layout(): Pick<GridLayout, 'keys' | 'columns'>;
  /** The active cell, which keeps focus: the roving focus's `tabStop()`. */
  active(): string | null;
  /** The range now, or `null` for the active cell alone. */
  value(): CellRangeValue | null;
  /**
   * Asks for a new range. Pass `change` on to a bindable's `set()`.
   * Cancelling it refuses the change: `change.cancel()` here, or the
   * bindable's owner cancelling the details it got. A controlled value
   * that arrives on the next render isn't a refusal.
   */
  onChange(value: CellRangeValue | null, change: ChangeDetails): void;
  /** No range changes, and a paint in progress stops. */
  isDisabled?(): boolean;
  /**
   * Shows a cell the keyboard grew the range to; scrolls its element into
   * view by default.
   */
  reveal?(key: string): void;
  /**
   * What screen readers hear after the keyboard changes the range, in the
   * page's language; `cellRangeMessage` (English) by default. `''` says
   * nothing.
   */
  message?(range: CellRange): string;
  /**
   * How a paint scrolls near a scroller's edge (`createAutoScroll`);
   * `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
}

export interface CellRangeSelection {
  /** The range now, worked out on the layout, or `null`. */
  range(): CellRange | null;
  /** Whether a cell is in the range. */
  includes(key: string): boolean;
  /** Whether a pointer is painting a range. */
  isPainting(): boolean;
  /** The grid's `aria-multiselectable`. */
  rootProps(): DomPartProps;
  /**
   * A cell's `aria-selected`, `data-selected` and `data-range-edge` (the
   * sides of the range it sits on, like `"top left"`), and its `keydown`
   * and `pointerdown`. Pass the cell's other handlers (its roving focus,
   * its press) as `handlers` and use what this returns in their place: a
   * key the range takes doesn't reach them, a key they handle drops the
   * range, and a paint ends their press without pressing.
   */
  cellProps(key: string, handlers?: DomItemHandlers): DomKeyedPartProps;
  /**
   * Selects a range, or `null` for the active cell alone. Returns `false`
   * when nothing changes or the change is cancelled. `change` is
   * `{ reason: 'action' }` by default.
   */
  select(value: CellRangeValue | null, change?: ChangeOptions): boolean;
  /** Selects every cell. */
  selectAll(change?: ChangeOptions): boolean;
  /** Selects whole rows, `from` to `to`, counted from 0. */
  selectRows(from: number, to?: number, change?: ChangeOptions): boolean;
  /** Selects whole columns, `from` to `to`, counted from 0. */
  selectColumns(from: number, to?: number, change?: ChangeOptions): boolean;
  /**
   * The range's text, or the active cell's, read cell by cell, with tabs
   * between cells and newlines between rows, as spreadsheets copy it.
   */
  text(read: (key: string) => string): string;
}

/** The English message `createCellRange` announces by default. */
export function cellRangeMessage({
  top,
  left,
  bottom,
  right,
}: Pick<CellRange, 'top' | 'left' | 'bottom' | 'right'>): string {
  const rows = bottom - top + 1;
  const columns = right - left + 1;
  if (rows * columns === 1) return '1 cell selected';
  return `${rows} ${rows === 1 ? 'row' : 'rows'} by ${columns} ${
    columns === 1 ? 'column' : 'columns'
  } selected`;
}

const isSameValue = (
  a: CellRangeValue | null,
  b: CellRangeValue | null,
): boolean =>
  a === b || (!!a && !!b && a.anchor === b.anchor && a.end === b.end);

export function createCellRange(
  ctx: CellRangeContext,
  options: CellRangeOptions,
): CellRangeSelection {
  const isPainting = ctx.state(false);
  /** The cell a pointer pressed, which a paint starts from. */
  let pressed: string | null = null;
  /** Each cell's key, by element, to find the cell under a pointer. */
  const keyOf = new WeakMap<Element, string>();
  /** Each cell's other handlers, for the `dragstart` that ends a press. */
  const innerHandlers = new Map<string, DomItemHandlers>();

  const element = (key: string) =>
    (ctx.itemElement(options.item, key) as HTMLElement | null) ?? null;
  const isDisabled = () => options.isDisabled?.() ?? false;

  /** The layout's columns and a key's place in it. */
  let places: {
    keys: readonly string[];
    map: Map<string, number>;
  } | null = null;
  const grid = () => {
    const layout = options.layout();
    const { keys } = layout;
    const columns = Math.max(1, Math.floor(layout.columns));
    if (places?.keys !== keys) {
      places = { keys, map: new Map(keys.map((key, index) => [key, index])) };
    }
    const { map } = places;
    const rows = Math.ceil(keys.length / columns);
    const placeOf = (key: string) => {
      const index = map.get(key);
      return index === undefined
        ? null
        : { row: Math.floor(index / columns), column: index % columns };
    };
    /** The key at a place, with a row past a short last row moved up. */
    const keyAt = (row: number, column: number): string | undefined => {
      const at = Math.max(0, Math.min(columns - 1, column));
      for (let each = Math.min(rows - 1, Math.max(0, row)); each >= 0; each--) {
        const key = keys[each * columns + at];
        if (key !== undefined) return key;
      }
      return undefined;
    };
    /** A row's last column: a short last row's ends before the grid's. */
    const lastColumnOf = (row: number): number =>
      Math.min(columns, keys.length - row * columns) - 1;
    return { keys, columns, rows, placeOf, keyAt, lastColumnOf };
  };

  // The range, worked out again only when its corners or the layout change.
  let cached: {
    value: CellRangeValue | null;
    keys: readonly string[];
    columns: number;
    range: CellRange | null;
  } | null = null;
  const range = (): CellRange | null => {
    const value = options.value();
    const layout = options.layout();
    if (
      cached &&
      isSameValue(cached.value, value) &&
      cached.keys === layout.keys &&
      cached.columns === layout.columns
    ) {
      return cached.range;
    }
    cached = {
      value,
      keys: layout.keys,
      columns: layout.columns,
      range: value ? cellRange(layout, value.anchor, value.end) : null,
    };
    return cached.range;
  };

  // Only the cells that joined, left or moved an edge are written again.
  ctx.watchItems(range, (next, previous) => cellRangeChanges(previous, next));

  ctx.itemEffect(options.item, (key, node) => {
    const cell = node as Element;
    keyOf.set(cell, key);
    return () => {
      if (keyOf.get(cell) === key) keyOf.delete(cell);
    };
  });

  const select = (
    value: CellRangeValue | null,
    change: ChangeOptions = { reason: 'action' },
  ): boolean => {
    if (isDisabled()) return false;
    if (value) {
      const { placeOf } = grid();
      if (!placeOf(value.anchor) || !placeOf(value.end)) return false;
    }
    if (isSameValue(options.value(), value)) return false;
    return requestChange(change, (asked) => options.onChange(value, asked));
  };

  const say = (value: CellRangeValue | null) => {
    const active = options.active();
    const corners = value ?? (active ? { anchor: active, end: active } : null);
    const shown = corners
      ? cellRange(options.layout(), corners.anchor, corners.end)
      : null;
    if (!shown) return;
    const text = (options.message ?? cellRangeMessage)(shown);
    const node = element(corners!.end);
    if (text !== '') {
      announce(text, node ? { document: node.ownerDocument } : {});
    }
  };

  const reveal = (key: string) => {
    if (options.reveal) options.reveal(key);
    else
      element(key)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  /**
   * Corners for every cell from row `top` to `bottom` and column `left` to
   * `right`. A short last row that reaches `left` but not `right` takes
   * the top right and bottom left corners, the one rectangle that holds
   * it and every cell above.
   */
  const wholeBetween = (
    top: number,
    bottom: number,
    left: number,
    right: number,
  ): CellRangeValue | null => {
    const { keys, columns, rows, lastColumnOf } = grid();
    if (rows === 0) return null;
    const cell = (row: number, column: number) => keys[row * columns + column];
    let last = Math.min(rows - 1, bottom);
    // A short last row with no cell in these columns is left out.
    if (lastColumnOf(last) < left) last--;
    if (last < top) return null;
    const end = Math.min(right, lastColumnOf(last));
    let anchor: string | undefined;
    let corner: string | undefined;
    if (end === right || top === last) {
      anchor = cell(top, left);
      corner = cell(last, end);
    } else {
      anchor = cell(top, right);
      corner = cell(last, left);
    }
    return anchor !== undefined && corner !== undefined
      ? { anchor, end: corner }
      : null;
  };
  const rowsBetween = (from: number, to: number): CellRangeValue | null => {
    const { columns, rows } = grid();
    const top = Math.max(0, Math.min(rows - 1, Math.min(from, to)));
    const bottom = Math.max(0, Math.min(rows - 1, Math.max(from, to)));
    return wholeBetween(top, bottom, 0, columns - 1);
  };
  const columnsBetween = (from: number, to: number): CellRangeValue | null => {
    const { columns, rows } = grid();
    const clamp = (column: number) =>
      Math.max(0, Math.min(columns - 1, column));
    return wholeBetween(
      0,
      rows - 1,
      clamp(Math.min(from, to)),
      clamp(Math.max(from, to)),
    );
  };
  const everyCell = () => rowsBetween(0, grid().rows - 1);

  /** A key or press on the cell itself, not a control inside it. */
  const targetOf = (event: Event) =>
    (event.composedPath?.()[0] ?? event.target) as Node | null;

  /**
   * The range a key asks for, or `undefined` for a key the range leaves
   * to the grid's focus.
   */
  const rangeFor = (
    key: string,
    event: KeyboardEvent,
  ): CellRangeValue | null | undefined => {
    const isModified = event.ctrlKey || event.metaKey;
    const active = options.active() ?? key;
    const { placeOf, keyAt, rows, columns, lastColumnOf } = grid();
    // The range on the layout: a value that lost a corner, when cells went,
    // is the active cell alone.
    const current = range();
    const at = placeOf(active);
    if (!at) return undefined;
    if (isModified && !event.shiftKey && event.key.toLowerCase() === 'a') {
      return everyCell();
    }
    if (event.key === ' ' && event.shiftKey && !isModified) {
      return rowsBetween(current?.top ?? at.row, current?.bottom ?? at.row);
    }
    if (event.key === ' ' && isModified && !event.shiftKey) {
      return columnsBetween(
        current?.left ?? at.column,
        current?.right ?? at.column,
      );
    }
    if (event.key === 'Escape' && current) return null;
    if (!event.shiftKey) return undefined;
    const end = placeOf(current?.end ?? active) ?? at;
    const last = { row: rows - 1, column: columns - 1 };
    const isReversed = isRtl(element(active));
    const step = (to: number, edge: number) => (isModified ? edge : to);
    let to: { row: number; column: number } | undefined;
    switch (event.key) {
      case 'ArrowUp':
        to = { row: step(end.row - 1, 0), column: end.column };
        break;
      case 'ArrowDown':
        to = { row: step(end.row + 1, last.row), column: end.column };
        break;
      case 'ArrowLeft':
      case 'ArrowRight': {
        const isForward = (event.key === 'ArrowRight') !== isReversed;
        // Along the row, which a short last row ends early.
        const rowEnd = lastColumnOf(end.row);
        to = {
          row: end.row,
          column: isForward
            ? Math.min(step(end.column + 1, rowEnd), rowEnd)
            : step(end.column - 1, 0),
        };
        break;
      }
      case 'Home':
        to = isModified ? { row: 0, column: 0 } : { row: end.row, column: 0 };
        break;
      case 'End':
        to = isModified
          ? last
          : { row: end.row, column: lastColumnOf(end.row) };
        break;
    }
    if (!to) return undefined;
    const toKey = keyAt(to.row, to.column);
    if (toKey === undefined) return undefined;
    const anchor = current?.anchor ?? active;
    reveal(toKey);
    return anchor === toKey ? null : { anchor, end: toKey };
  };

  const onKeyDown = (
    key: string,
    event: KeyboardEvent,
    inner?: DomItemHandlers['keydown'],
  ) => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      isComposing(event) ||
      isDisabled() ||
      targetOf(event) !== element(key)
    ) {
      inner?.(event, key);
      return;
    }
    const next = rangeFor(key, event);
    if (next !== undefined) {
      event.preventDefault();
      if (select(next, changeOf('navigation', event))) say(next);
      return;
    }
    // A key the grid's focus handles moves the active cell, which drops
    // the range.
    const before = options.active();
    inner?.(event, key);
    if (options.active() !== before && options.value()) {
      select(null, changeOf('navigation', event));
    }
  };

  let scroll: AutoScroll | null = null;
  /** The pointer, for the cell under it once the grid has scrolled. */
  let paintedAt: { x: number; y: number; event: Event } | null = null;

  /** Paints from the pressed cell to the one under `x`, `y`. */
  const paintTo = (x: number, y: number, event: Event) => {
    const from = pressed;
    if (from === null) return;
    const doc = element(from)?.ownerDocument;
    const hit = doc
      ?.elementsFromPoint(x, y)
      .map((node) => {
        for (let each: Element | null = node; each; each = each.parentElement) {
          const key = keyOf.get(each);
          if (key !== undefined) return key;
        }
        return undefined;
      })
      .find((key) => key !== undefined);
    if (hit === undefined) return;
    select(
      hit === from ? null : { anchor: from, end: hit },
      changeOf('drag', event),
    );
  };

  const stopScrolling = () => {
    scroll?.stop();
    scroll = null;
    paintedAt = null;
  };

  const paint = createDrag(ctx, {
    element: () => (pressed === null ? null : element(pressed)),
    threshold: 3,
    allowsKeyboard: () => false,
    pointerTypes: ['mouse', 'pen'],
    isDisabled,
    shouldStart: (event) =>
      pressed !== null &&
      !event.defaultPrevented &&
      !isTextEntry(targetOf(event)),
    onDragStart: (detail) => {
      if (pressed === null) return false;
      isPainting.set(true);
      // A press on the cell ends without pressing, as when the browser's
      // own drag takes over.
      innerHandlers
        .get(pressed)
        ?.dragstart?.(detail.event as unknown as DragEvent, pressed);
      const settings = options.autoScroll;
      const node = element(pressed);
      scroll =
        settings === false || !node
          ? null
          : createAutoScroll({
              ...settings,
              document: node.ownerDocument,
              onScroll: () => {
                const at = paintedAt;
                if (at) ctx.batch(() => paintTo(at.x, at.y, at.event));
              },
            });
      return true;
    },
    onDrag: (detail) => {
      paintedAt = { x: detail.x, y: detail.y, event: detail.event as Event };
      scroll?.update(detail.x, detail.y);
      paintTo(detail.x, detail.y, detail.event as Event);
    },
    onDragEnd: () => {
      stopScrolling();
      isPainting.set(false);
      pressed = null;
    },
  });

  ctx.effect(() => () => {
    paint.cancel();
    stopScrolling();
  });

  /** Whether the press was Shift's stretch, which the cell's press skips. */
  const onPointerDown = (key: string, event: PointerEvent): boolean => {
    if (isDisabled() || event.button !== 0 || event.defaultPrevented) {
      return false;
    }
    if (isTextEntry(targetOf(event))) return false;
    const active = options.active();
    if (event.shiftKey && active !== null) {
      // Focus stays on the active cell, and no text is selected.
      event.preventDefault();
      const anchor = range()?.anchor ?? active;
      select(
        anchor === key ? null : { anchor, end: key },
        changeOf('press', event),
      );
      return true;
    }
    if (options.value()) select(null, changeOf('press', event));
    if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
      pressed = key;
      paint.handlers.pointerdown?.(event as never);
    }
    return false;
  };

  return {
    range,
    includes: (key) => range()?.includes(key) ?? false,
    isPainting: () => isPainting.get(),
    rootProps: () => ({ attrs: { 'aria-multiselectable': 'true' } }),
    cellProps(key, handlers = {}) {
      innerHandlers.set(key, handlers);
      const current = range();
      const isSelected = current?.includes(key) ?? false;
      const { keydown, pointerdown, ...rest } = handlers;
      return {
        key,
        attrs: {
          'aria-selected': isSelected ? 'true' : 'false',
          'data-selected': isSelected ? '' : undefined,
          'data-range-edge': isSelected ? current!.edges(key) : undefined,
        },
        on: {
          ...mergeHandlers(rest),
          keydown: (event) => onKeyDown(key, event, keydown),
          pointerdown: (event) => {
            if (!onPointerDown(key, event)) pointerdown?.(event, key);
          },
        },
      };
    },
    select,
    selectAll: (change) => {
      const all = everyCell();
      return all ? select(all, change) : false;
    },
    selectRows: (from, to = from, change) => {
      const rows = rowsBetween(from, to);
      return rows ? select(rows, change) : false;
    },
    selectColumns: (from, to = from, change) => {
      const columns = columnsBetween(from, to);
      return columns ? select(columns, change) : false;
    },
    text(read) {
      const active = options.active();
      const shown =
        range() ??
        (active ? cellRange(options.layout(), active, active) : null);
      if (!shown) return '';
      const { columns } = grid();
      const { keys } = options.layout();
      const rows: string[][] = [];
      for (let row = shown.top; row <= shown.bottom; row++) {
        const cells: string[] = [];
        for (let column = shown.left; column <= shown.right; column++) {
          const key = keys[row * columns + column];
          if (key !== undefined) cells.push(read(key));
        }
        rows.push(cells);
      }
      return cellsToText(rows);
    },
  };
}
