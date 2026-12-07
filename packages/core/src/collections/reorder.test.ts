import { describe, expect, it } from 'vitest';

import { dropIndex, gridDropIndex, gridRows, moveKeys } from './reorder';

describe('moveKeys', () => {
  const order = ['a', 'b', 'c', 'd', 'e'];

  it('moves a key to a place among the others', () => {
    expect(moveKeys(order, ['a'], 2)).toEqual(['b', 'c', 'a', 'd', 'e']);
    expect(moveKeys(order, ['e'], 0)).toEqual(['e', 'a', 'b', 'c', 'd']);
    expect(moveKeys(order, ['c'], 4)).toEqual(['a', 'b', 'd', 'e', 'c']);
  });

  it('moves several keys as one block, in the order they have', () => {
    expect(moveKeys(order, ['d', 'a'], 1)).toEqual(['b', 'a', 'd', 'c', 'e']);
    expect(moveKeys(order, new Set(['b', 'e']), 0)).toEqual([
      'b',
      'e',
      'a',
      'c',
      'd',
    ]);
  });

  it('returns the same array when nothing moves', () => {
    expect(moveKeys(order, ['c'], 2)).toBe(order);
    expect(moveKeys(order, ['b', 'c'], 1)).toBe(order);
    expect(moveKeys(order, ['z'], 0)).toBe(order);
    expect(moveKeys(order, [], 3)).toBe(order);
  });

  it('clamps the index and ignores keys the order lacks', () => {
    expect(moveKeys(order, ['a'], 99)).toEqual(['b', 'c', 'd', 'e', 'a']);
    expect(moveKeys(order, ['e', 'z'], -3)).toEqual(['e', 'a', 'b', 'c', 'd']);
    expect(moveKeys(order, ['a'], 1.7)).toEqual(['b', 'a', 'c', 'd', 'e']);
  });

  it('gathers keys that are apart even when the block stays in place', () => {
    expect(moveKeys(order, ['a', 'c'], 0)).toEqual(['a', 'c', 'b', 'd', 'e']);
  });
});

describe('dropIndex', () => {
  const middles = [10, 30, 50];

  it('counts the middles the pointer has passed', () => {
    expect(dropIndex(middles, 0)).toBe(0);
    expect(dropIndex(middles, 10)).toBe(0);
    expect(dropIndex(middles, 11)).toBe(1);
    expect(dropIndex(middles, 49)).toBe(2);
    expect(dropIndex(middles, 99)).toBe(3);
    expect(dropIndex([], 99)).toBe(0);
  });

  it('counts the other way when reversed', () => {
    const rtl = [50, 30, 10];
    expect(dropIndex(rtl, 99, { isReversed: true })).toBe(0);
    expect(dropIndex(rtl, 40, { isReversed: true })).toBe(1);
    expect(dropIndex(rtl, 0, { isReversed: true })).toBe(3);
  });
});

describe('gridDropIndex', () => {
  /** Two rows of three 20px cells, 10px apart. */
  const rects = [0, 1, 2, 3, 4, 5].map((index) => {
    const left = (index % 3) * 30;
    const top = Math.floor(index / 3) * 30;
    return { left, top, right: left + 20, bottom: top + 20 };
  });

  it('counts every cell on rows above and those passed on the row', () => {
    expect(gridDropIndex(rects, { x: 0, y: 5 })).toBe(0);
    expect(gridDropIndex(rects, { x: 15, y: 5 })).toBe(1);
    expect(gridDropIndex(rects, { x: 99, y: 5 })).toBe(3);
    expect(gridDropIndex(rects, { x: 0, y: 35 })).toBe(3);
    expect(gridDropIndex(rects, { x: 45, y: 35 })).toBe(5);
    expect(gridDropIndex(rects, { x: 0, y: 99 })).toBe(6);
  });

  it('counts a row the pointer is in the gap below as above it', () => {
    expect(gridDropIndex(rects, { x: 0, y: 25 })).toBe(3);
  });

  it('counts a short cell by its row, in a row of cells of different heights', () => {
    const box = (left: number, top: number, height: number) => ({
      left,
      top,
      right: left + 40,
      bottom: top + height,
    });
    // Aligned to the row's top: 40 and 80 px tall, then a row at 90 px.
    const top = [box(0, 0, 40), box(50, 0, 80), box(0, 90, 40)];
    // Below the short cell, on its left, still in its row.
    expect(gridDropIndex(top, { x: 10, y: 60 })).toBe(0);
    expect(gridDropIndex(top, { x: 30, y: 60 })).toBe(1);
    expect(gridDropIndex(top, { x: 10, y: 85 })).toBe(2);
    // Aligned to the row's end: above the short cell, past its middle.
    const end = [box(0, 40, 40), box(50, 0, 80), box(0, 90, 40)];
    expect(gridDropIndex(end, { x: 30, y: 20 })).toBe(1);
    expect(gridDropIndex(end, { x: 10, y: 20 })).toBe(0);
  });

  it('starts a row beside a cell that spans two', () => {
    // a spans both rows; b and c fill the first, d the second.
    const rects = [
      { left: 0, top: 0, right: 40, bottom: 80 },
      { left: 40, top: 0, right: 80, bottom: 40 },
      { left: 80, top: 0, right: 120, bottom: 40 },
      { left: 40, top: 40, right: 80, bottom: 80 },
    ];
    expect(gridRows(rects).map((row) => [row.start, row.end])).toEqual([
      [0, 3],
      [3, 4],
    ]);
    // On the second row, before d.
    expect(gridDropIndex(rects, { x: 50, y: 60 })).toBe(3);
    expect(gridDropIndex(rects, { x: 70, y: 60 })).toBe(4);
    expect(gridDropIndex(rects, { x: 70, y: 20 })).toBe(2);
  });

  it('counts passed cells the other way when reversed', () => {
    const rtl = rects.map((rect) => ({
      ...rect,
      left: 80 - rect.right,
      right: 80 - rect.left,
    }));
    expect(gridDropIndex(rtl, { x: 79, y: 5 }, { isReversed: true })).toBe(0);
    expect(gridDropIndex(rtl, { x: 65, y: 5 }, { isReversed: true })).toBe(1);
    expect(gridDropIndex(rtl, { x: 0, y: 35 }, { isReversed: true })).toBe(6);
  });
});
