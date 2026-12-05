/**
 * Grid navigation (issue #114): the cell a key moves focus to in a grid of
 * rows and columns, as the WAI-ARIA Authoring Practices' grid pattern
 * describes. It is a `move` for `createRovingFocus`, so a grid keeps one tab
 * stop, focus recovery and the rest of roving focus, as UI SDK's Calendar
 * does.
 *
 * - The cells are the collection's keys, row by row in reading order, with
 *   `columns` per row; the last row may be shorter.
 * - Left and Right move within the row (swapped right to left), or on to
 *   the previous or next row with `shouldWrapRows`, as a calendar's days
 *   go on from one week to the next (React Aria's calendar). Up and Down
 *   within the column, Home and End to the row's ends, Ctrl or Meta with
 *   them to the grid's first and last cell, and Page Up and Page Down by
 *   `pageRows` rows when it is set.
 * - Disabled cells are skipped in the direction of the move; a move with
 *   nowhere to go stays on its cell, so the key still doesn't scroll the
 *   page.
 * - Shift and Ctrl (Alt on Apple devices) move as the plain key does, as in
 *   React Aria, so a grid that selects can extend its selection or move
 *   focus alone (`navigationIntent`).
 *
 * DOM-free: it reads only a key event's `key` and modifier flags.
 */

import { navigationIntent } from './navigation';

/** A grid's cells: keys row by row, `columns` to a row. */
export interface GridLayout {
  /** Every key in reading order, row by row. */
  readonly keys: readonly string[];
  /** Cells to a row; the last row may have fewer. */
  readonly columns: number;
  /** Cells focus skips. */
  isDisabled?(key: string): boolean;
}

/** The parts of a key event the grid reads; a `KeyboardEvent` fits as is. */
export interface GridKeyInput {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

export interface GridMoveOptions {
  /** Right to left: Left and Right swap. */
  readonly isRtl?: boolean;
  /** Rows Page Up and Page Down move; without it they are left alone. */
  readonly pageRows?: number;
  /**
   * Left and Right go on to the previous or next row at a row's end, as a
   * calendar's days do. Without it they stop there.
   */
  readonly shouldWrapRows?: boolean;
  /**
   * An Apple device: Alt moves focus alone there, and Ctrl and Meta with an
   * arrow are the system's (`navigationIntent`).
   */
  readonly isApple?: boolean;
}

/**
 * The key `input` moves focus to from `from`: `from` itself when the move
 * has nowhere to go, `undefined` for a key the grid leaves alone (a letter,
 * Page keys without `pageRows`, a modifier `navigationIntent` leaves to the
 * page). A `from` that isn't a cell moves to the first enabled cell.
 *
 * Shift and Ctrl (Alt on Apple devices) move as the plain key does, so a
 * grid that selects can extend its selection or move focus alone: read
 * which with `navigationIntent(input)`. Ctrl or Meta with Home and End go
 * to the grid's first and last cells.
 */
export function gridMove(
  layout: GridLayout,
  from: string,
  input: GridKeyInput,
  options: GridMoveOptions = {},
): string | undefined {
  if (!navigationIntent(input, { isApple: options.isApple })) return undefined;
  const { keys } = layout;
  const columns = Math.max(1, Math.floor(layout.columns));
  const isCtrl = input.ctrlKey || input.metaKey;
  const isEnabled = (index: number) =>
    index >= 0 &&
    index < keys.length &&
    !(layout.isDisabled?.(keys[index]!) ?? false);
  /** The first enabled index from `start`, stepping by `step` within bounds. */
  const scan = (
    start: number,
    step: number,
    isInside: (i: number) => boolean,
  ) => {
    for (let index = start; isInside(index); index += step) {
      if (isEnabled(index)) return index;
    }
    return -1;
  };
  const first = () => scan(0, 1, (i) => i < keys.length);
  const last = () => scan(keys.length - 1, -1, (i) => i >= 0);

  const handled = (index: number) => (index < 0 ? from : keys[index]!);
  const at = keys.indexOf(from);
  const isMove = [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
    ...(options.pageRows ? ['PageUp', 'PageDown'] : []),
  ].includes(input.key);
  if (!isMove) return undefined;
  if (at < 0) return handled(first());

  const row = Math.floor(at / columns);
  const column = at % columns;
  const rowStart = row * columns;
  const rowEnd = Math.min(rowStart + columns, keys.length) - 1;
  const isInRow = (i: number) => i >= rowStart && i <= rowEnd;
  const isInGrid = (i: number) => i >= 0 && i < keys.length;

  switch (input.key) {
    case 'ArrowRight':
    case 'ArrowLeft': {
      const isForward =
        (input.key === 'ArrowRight') !== (options.isRtl ?? false);
      return handled(
        scan(
          at + (isForward ? 1 : -1),
          isForward ? 1 : -1,
          options.shouldWrapRows ? isInGrid : isInRow,
        ),
      );
    }
    case 'ArrowDown':
      return handled(scan(at + columns, columns, isInGrid));
    case 'ArrowUp':
      return handled(scan(at - columns, -columns, isInGrid));
    case 'Home':
      return handled(isCtrl ? first() : scan(rowStart, 1, isInRow));
    case 'End':
      return handled(isCtrl ? last() : scan(rowEnd, -1, isInRow));
    default: {
      // Page Up and Page Down: `pageRows` rows in the same column, else the
      // nearest enabled cell beyond, else the nearest back toward `from`.
      const step = input.key === 'PageDown' ? columns : -columns;
      const lastRow = Math.floor((keys.length - 1 - column) / columns);
      const targetRow = Math.min(
        Math.max(row + Math.sign(step) * options.pageRows!, 0),
        lastRow,
      );
      const target = targetRow * columns + column;
      if (target === at) return from;
      const beyond = scan(target, step, isInGrid);
      if (beyond >= 0) return keys[beyond];
      return handled(
        scan(target - step, -step, (i) => (step > 0 ? i > at : i < at)),
      );
    }
  }
}
