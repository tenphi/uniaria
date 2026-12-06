import { describe, expect, it } from 'vitest';

import {
  blockMaxLevel,
  isSameTreeRows,
  moveTreeRows,
  placeTreeRows,
  subtreeEnd,
  treeLevelRange,
  treeRowAnchor,
  treeRowPlace,
} from './tree-reorder';
import type { TreeRow } from './tree-reorder';

/** Rows from `key:level` pairs. */
const rows = (text: string): TreeRow[] =>
  text.split(' ').map((pair) => {
    const [key, level] = pair.split(':');
    return { key: key!, level: Number(level) };
  });
const text = (list: readonly TreeRow[]) =>
  list.map((row) => `${row.key}:${row.level}`).join(' ');

// a
//   a1
//     a1x
//   a2
// b
// c
//   c1
const TREE = rows('a:1 a1:2 a1x:3 a2:2 b:1 c:1 c1:2');

describe('subtreeEnd and treeRowPlace', () => {
  it('finds the end of a block and where a row sits', () => {
    expect(subtreeEnd(TREE, 0)).toBe(4);
    expect(subtreeEnd(TREE, 1)).toBe(3);
    expect(subtreeEnd(TREE, 4)).toBe(5);
    expect(subtreeEnd(TREE, 6)).toBe(7);
    expect(treeRowPlace(TREE, 0)).toEqual({ parent: null, index: 0 });
    expect(treeRowPlace(TREE, 3)).toEqual({ parent: 'a', index: 1 });
    expect(treeRowPlace(TREE, 2)).toEqual({ parent: 'a1', index: 0 });
    expect(treeRowPlace(TREE, 5)).toEqual({ parent: null, index: 2 });
  });
});

describe('treeLevelRange and blockMaxLevel', () => {
  it('keeps a block from adopting the row below or going past a child of the one above', () => {
    expect(treeLevelRange(undefined, { key: 'a', level: 1 })).toEqual({
      min: 1,
      max: 1,
    });
    expect(
      treeLevelRange({ key: 'a1', level: 2 }, { key: 'a1x', level: 3 }),
    ).toEqual({ min: 3, max: 3 });
    expect(treeLevelRange({ key: 'a1x', level: 3 }, undefined)).toEqual({
      min: 1,
      max: 4,
    });
    expect(
      treeLevelRange({ key: 'a1x', level: 3 }, { key: 'b', level: 1 }, 2),
    ).toEqual({ min: 1, max: 2 });
  });

  it('counts the rows under a block against the deepest level', () => {
    expect(blockMaxLevel(TREE, new Set(['a', 'a1', 'a1x', 'a2']), 4)).toBe(2);
    expect(blockMaxLevel(TREE, new Set(['b']), 4)).toBe(4);
    expect(blockMaxLevel(TREE, new Set(['b']))).toBeUndefined();
  });
});

describe('moveTreeRows', () => {
  it('moves a block whole, its rows keeping their levels under it', () => {
    expect(text(moveTreeRows(TREE, 'a1', 'c', 1))).toBe(
      'a:1 a2:2 b:1 a1:1 a1x:2 c:1 c1:2',
    );
    expect(text(moveTreeRows(TREE, 'b', null, 2))).toBe(
      'a:1 a1:2 a1x:3 a2:2 c:1 c1:2 b:2',
    );
  });

  it('returns the same rows when nothing moves or a key is missing', () => {
    expect(moveTreeRows(TREE, 'b', 'c', 1)).toBe(TREE);
    expect(moveTreeRows(TREE, 'missing', null, 1)).toBe(TREE);
    expect(moveTreeRows(TREE, 'b', 'missing', 1)).toBe(TREE);
  });
});

describe('placeTreeRows', () => {
  it('holds the level where the block fits between its new neighbors', () => {
    // Before a1x, the row below is at level 3: b goes in as deep.
    expect(text(placeTreeRows(TREE, 'b', 'a1x', 1))).toBe(
      'a:1 a1:2 b:3 a1x:3 a2:2 c:1 c1:2',
    );
    // At the top, nothing is above: level 1 at most.
    expect(text(placeTreeRows(TREE, 'c', 'a', 5))).toBe(
      'c:1 c1:2 a:1 a1:2 a1x:3 a2:2 b:1',
    );
  });

  it('keeps the rows under a block within maxLevel, and refuses where nothing fits', () => {
    // a's block is three levels deep, so with maxLevel 3 it can't go under b.
    expect(placeTreeRows(TREE, 'a', 'c', 2, 3)).not.toBe(TREE);
    expect(text(placeTreeRows(TREE, 'a', 'c', 2, 3))).toBe(
      'b:1 a:1 a1:2 a1x:3 a2:2 c:1 c1:2',
    );
    // Before a1x the block must be level 3, but its rows would pass 3.
    expect(placeTreeRows(TREE, 'c', 'a1x', 3, 3)).toBe(TREE);
  });
});

describe('isSameTreeRows and treeRowAnchor', () => {
  it('compares rows by key and level', () => {
    expect(isSameTreeRows(TREE, rows(text(TREE)))).toBe(true);
    expect(isSameTreeRows(TREE, moveTreeRows(TREE, 'b', null, 1))).toBe(false);
  });

  it('finds where an item goes again among new rows: after its sibling, else under its parent', () => {
    // a2 sat after a1; in the new rows a1 is still under a.
    const shown = rows('a:1 a1:2 a1x:3 a2:2 b:1');
    const rest = rows('b:1 a:1 a1:2 a1x:3');
    expect(treeRowAnchor(shown, 3, rest)).toEqual({ before: null, level: 2 });
    // Its sibling went: first under its parent.
    expect(treeRowAnchor(shown, 3, rows('a:1 b:1'))).toEqual({
      before: 'b',
      level: 2,
    });
    // Its parent went too.
    expect(treeRowAnchor(shown, 3, rows('b:1'))).toBeUndefined();
    // At the top level with no sibling left: first.
    expect(treeRowAnchor(rows('a:1 b:1'), 1, rows('c:1'))).toEqual({
      before: 'c',
      level: 1,
    });
  });
});
