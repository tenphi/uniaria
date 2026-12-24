import { describe, expect, it } from 'vitest';

import { paginationRange } from './pagination';

const range = (page: number, pageCount: number, options = {}) =>
  paginationRange({ page, pageCount, ...options });

describe('paginationRange', () => {
  it('shows both ends, the page and its neighbours', () => {
    expect(range(5, 10)).toEqual([1, 'gap-start', 4, 5, 6, 'gap-end', 10]);
  });

  it('shows every page when they fit', () => {
    expect(range(1, 0)).toEqual([]);
    expect(range(1, 1)).toEqual([1]);
    expect(range(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('has the same length on every page, so nothing moves', () => {
    for (const pageCount of [8, 9, 20]) {
      for (let page = 1; page <= pageCount; page++) {
        const items = range(page, pageCount);
        expect(items, `${page} of ${pageCount}`).toHaveLength(7);
        expect(items).toContain(page);
        // Its own keys, in order.
        expect(new Set(items).size).toBe(7);
        const numbers = items.filter((item) => typeof item === 'number');
        expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
      }
    }
  });

  it('never hides a single page behind a gap', () => {
    expect(range(4, 8)).toEqual([1, 2, 3, 4, 5, 'gap-end', 8]);
    expect(range(5, 8)).toEqual([1, 'gap-start', 4, 5, 6, 7, 8]);
    for (let page = 1; page <= 20; page++) {
      const items = range(page, 20);
      items.forEach((item, index) => {
        if (typeof item === 'number') return;
        const hidden =
          (items[index + 1] as number) - (items[index - 1] as number) - 1;
        expect(hidden, `on page ${page}`).toBeGreaterThan(1);
      });
    }
  });

  it('takes more neighbours and longer ends, or none', () => {
    expect(range(10, 20, { siblingCount: 2, boundaryCount: 2 })).toEqual([
      1,
      2,
      'gap-start',
      8,
      9,
      10,
      11,
      12,
      'gap-end',
      19,
      20,
    ]);
    expect(range(10, 20, { siblingCount: 0, boundaryCount: 0 })).toEqual([
      'gap-start',
      10,
      'gap-end',
    ]);
  });

  it('keeps a page within the pages there are', () => {
    expect(range(99, 10)).toEqual(range(10, 10));
    expect(range(-3, 10)).toEqual(range(1, 10));
    expect(range(Number.NaN, 10)).toEqual(range(1, 10));
    expect(range(1, Number.NaN)).toEqual([]);
  });
});
