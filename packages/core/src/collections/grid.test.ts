import { describe, expect, it } from 'vitest';

import { gridMove } from './grid';
import type { GridKeyInput, GridLayout, GridMoveOptions } from './grid';

// a b c
// d e f
// g h
const KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function press(key: string, modifiers: Partial<GridKeyInput> = {}) {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...modifiers,
  };
}

function move(
  from: string,
  key: string,
  {
    disabled = [],
    modifiers = {},
    ...options
  }: GridMoveOptions & {
    disabled?: readonly string[];
    modifiers?: Partial<GridKeyInput>;
  } = {},
) {
  const layout: GridLayout = {
    keys: KEYS,
    columns: 3,
    isDisabled: (each) => disabled.includes(each),
  };
  return gridMove(layout, from, press(key, modifiers), options);
}

describe('gridMove', () => {
  it('moves by cell with the arrows', () => {
    expect(move('e', 'ArrowRight')).toBe('f');
    expect(move('e', 'ArrowLeft')).toBe('d');
    expect(move('e', 'ArrowDown')).toBe('h');
    expect(move('e', 'ArrowUp')).toBe('b');
  });

  it('stays at an edge, not wrapping to another row by default', () => {
    expect(move('c', 'ArrowRight')).toBe('c');
    expect(move('d', 'ArrowLeft')).toBe('d');
    expect(move('b', 'ArrowUp')).toBe('b');
    expect(move('h', 'ArrowDown')).toBe('h');
    // The short last row has no cell under `f`.
    expect(move('f', 'ArrowDown')).toBe('f');
  });

  it('goes on to the next or previous row with shouldWrapRows', () => {
    expect(move('c', 'ArrowRight', { shouldWrapRows: true })).toBe('d');
    expect(move('d', 'ArrowLeft', { shouldWrapRows: true })).toBe('c');
    expect(move('d', 'ArrowLeft', { shouldWrapRows: true, isRtl: true })).toBe(
      'e',
    );
    expect(
      move('c', 'ArrowRight', { shouldWrapRows: true, disabled: ['d'] }),
    ).toBe('e');
    // The grid's ends still stop it.
    expect(move('a', 'ArrowLeft', { shouldWrapRows: true })).toBe('a');
    expect(move('h', 'ArrowRight', { shouldWrapRows: true })).toBe('h');
  });

  it('swaps Left and Right right to left', () => {
    expect(move('e', 'ArrowRight', { isRtl: true })).toBe('d');
    expect(move('e', 'ArrowLeft', { isRtl: true })).toBe('f');
    expect(move('e', 'ArrowDown', { isRtl: true })).toBe('h');
  });

  it('goes to the row’s ends with Home and End, the grid’s with Ctrl', () => {
    expect(move('e', 'Home')).toBe('d');
    expect(move('e', 'End')).toBe('f');
    expect(move('g', 'End')).toBe('h');
    expect(move('e', 'Home', { modifiers: { ctrlKey: true } })).toBe('a');
    expect(move('e', 'End', { modifiers: { metaKey: true } })).toBe('h');
  });

  it('skips disabled cells in the direction of the move', () => {
    expect(move('d', 'ArrowRight', { disabled: ['e'] })).toBe('f');
    expect(move('b', 'ArrowDown', { disabled: ['e'] })).toBe('h');
    expect(move('d', 'ArrowRight', { disabled: ['e', 'f'] })).toBe('d');
    expect(move('e', 'Home', { disabled: ['d'] })).toBe('e');
    expect(move('d', 'End', { disabled: ['f'] })).toBe('e');
    expect(
      move('e', 'Home', { disabled: ['a'], modifiers: { ctrlKey: true } }),
    ).toBe('b');
    expect(
      move('e', 'End', { disabled: ['h'], modifiers: { ctrlKey: true } }),
    ).toBe('g');
  });

  it('moves by pageRows rows with Page Up and Page Down', () => {
    const KEYS_10 = Array.from({ length: 10 }, (_, row) => `r${row}`);
    const layout: GridLayout = { keys: KEYS_10, columns: 1 };
    const page = (from: string, key: string, disabled: string[] = []) =>
      gridMove(
        { ...layout, isDisabled: (k) => disabled.includes(k) },
        from,
        press(key),
        {
          pageRows: 3,
        },
      );
    expect(page('r1', 'PageDown')).toBe('r4');
    expect(page('r4', 'PageUp')).toBe('r1');
    // Clamped to the first and last rows.
    expect(page('r8', 'PageDown')).toBe('r9');
    expect(page('r1', 'PageUp')).toBe('r0');
    expect(page('r9', 'PageDown')).toBe('r9');
    // A disabled target: the next enabled row beyond it, else back toward.
    expect(page('r1', 'PageDown', ['r4'])).toBe('r5');
    expect(page('r7', 'PageDown', ['r9'])).toBe('r8');
    expect(page('r7', 'PageDown', ['r8', 'r9'])).toBe('r7');
  });

  it('keeps the column on a page, in the short last row too', () => {
    expect(move('b', 'PageDown', { pageRows: 5 })).toBe('h');
    expect(move('c', 'PageDown', { pageRows: 5 })).toBe('f');
    expect(move('h', 'PageUp', { pageRows: 5 })).toBe('b');
  });

  it('leaves Page keys alone without pageRows', () => {
    expect(move('e', 'PageDown')).toBeUndefined();
    expect(move('e', 'PageUp')).toBeUndefined();
  });

  it('leaves other keys alone', () => {
    expect(move('e', 'a')).toBeUndefined();
    expect(move('e', 'Enter')).toBeUndefined();
    expect(move('e', 'a', { modifiers: { shiftKey: true } })).toBeUndefined();
  });

  it('moves with Shift and Ctrl as with the plain key', () => {
    const shift = { shiftKey: true };
    const ctrl = { ctrlKey: true };
    expect(move('e', 'ArrowRight', { modifiers: shift })).toBe('f');
    expect(move('e', 'ArrowDown', { modifiers: ctrl })).toBe('h');
    expect(move('e', 'ArrowLeft', { modifiers: { ...shift, ...ctrl } })).toBe(
      'd',
    );
    expect(move('e', 'Home', { modifiers: shift })).toBe('d');
    expect(move('e', 'End', { modifiers: { ...shift, ...ctrl } })).toBe('h');
    expect(move('b', 'PageDown', { pageRows: 2, modifiers: shift })).toBe('h');
  });

  it('leaves the modifiers the page keeps alone', () => {
    // Ctrl with a Page key switches browser tabs.
    expect(
      move('b', 'PageDown', { pageRows: 2, modifiers: { ctrlKey: true } }),
    ).toBe(undefined);
    // Alt with Left and Right goes back and forward off Apple devices.
    expect(move('e', 'ArrowLeft', { modifiers: { altKey: true } })).toBe(
      undefined,
    );
    // Meta with an arrow is the Windows key, or goes back on a Mac.
    expect(move('e', 'ArrowLeft', { modifiers: { metaKey: true } })).toBe(
      undefined,
    );
    expect(
      move('e', 'ArrowLeft', { isApple: true, modifiers: { metaKey: true } }),
    ).toBeUndefined();
    // Ctrl with an arrow switches desktops on a Mac.
    expect(
      move('e', 'ArrowLeft', { isApple: true, modifiers: { ctrlKey: true } }),
    ).toBeUndefined();
  });

  it('moves focus alone with Alt on Apple devices', () => {
    const alt = { altKey: true };
    expect(move('e', 'ArrowLeft', { isApple: true, modifiers: alt })).toBe('d');
    // Alt with Home stays in the row; Command goes to the corner.
    expect(move('e', 'Home', { isApple: true, modifiers: alt })).toBe('d');
    expect(
      move('e', 'Home', { isApple: true, modifiers: { metaKey: true } }),
    ).toBe('a');
  });

  it('moves a key that isn’t a cell to the first enabled one', () => {
    expect(move('gone', 'ArrowDown')).toBe('a');
    expect(move('gone', 'ArrowDown', { disabled: ['a'] })).toBe('b');
    expect(move('gone', 'x')).toBeUndefined();
  });
});
