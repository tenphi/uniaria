import { describe, expect, it } from 'vitest';

import { dropIndex, gridDropIndex, moveKeys } from './reorder';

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
