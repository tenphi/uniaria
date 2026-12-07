import { describe, expect, it } from 'vitest';

import {
  cellRange,
  cellRangeChanges,
  cellsToText,
  textToCells,
} from './cell-range';

/** Three rows of four cells: a1 b1 c1 d1 / a2 … / a3 … */
const layout = {
  columns: 4,
  keys: [1, 2, 3].flatMap((row) =>
    ['a', 'b', 'c', 'd'].map((column) => `${column}${row}`),
  ),
};

describe('cellRange', () => {
  it('spans the rows and columns between its corners, either way round', () => {
    const range = cellRange(layout, 'c3', 'b2')!;
    expect(range).toMatchObject({
      anchor: 'c3',
      end: 'b2',
      top: 1,
      left: 1,
      bottom: 2,
      right: 2,
    });
    expect(range.keys).toEqual(['b2', 'c2', 'b3', 'c3']);
    expect(range.includes('c2')).toBe(true);
    expect(range.includes('d2')).toBe(false);
    expect(range.includes('zz')).toBe(false);
  });

  it('names the edges each cell inside sits on', () => {
    const range = cellRange(layout, 'a1', 'c3')!;
    expect(range.edges('a1')).toBe('top left');
    expect(range.edges('b1')).toBe('top');
    expect(range.edges('c2')).toBe('right');
    expect(range.edges('b2')).toBeUndefined();
    expect(range.edges('c3')).toBe('right bottom');
    expect(range.edges('d1')).toBeUndefined();
    expect(cellRange(layout, 'b2', 'b2')!.edges('b2')).toBe(
      'top right bottom left',
    );
  });

  it('is null for a key the layout lacks', () => {
    expect(cellRange(layout, 'a1', 'z9')).toBeNull();
  });

  it('skips the missing cells of a short last row', () => {
    const short = { columns: 3, keys: ['a', 'b', 'c', 'd'] };
    expect(cellRange(short, 'b', 'd')!.keys).toEqual(['a', 'b', 'd']);
  });

  it('puts an edge beside the missing cells of a short last row', () => {
    // a b c / d e f / g h
    const short = { columns: 3, keys: [...'abcdefgh'] };
    const range = cellRange(short, 'f', 'g')!;
    expect(range.edges('f')).toBe('top right bottom');
    expect(range.edges('h')).toBe('right bottom');
    expect(range.edges('e')).toBe('top');
    expect(range.edges('g')).toBe('bottom left');
    // The full rows keep theirs.
    expect(cellRange(short, 'a', 'e')!.edges('e')).toBe('right bottom');
  });
});

describe('cellRangeChanges', () => {
  it('lists the cells that join, leave or change edges', () => {
    const before = cellRange(layout, 'a1', 'b2');
    const after = cellRange(layout, 'a1', 'b3');
    // Row 3 joins; row 2 stops being the bottom edge.
    expect(cellRangeChanges(before, after).sort()).toEqual(
      ['a2', 'b2', 'a3', 'b3'].sort(),
    );
  });

  it('lists every cell of a range that appears or goes', () => {
    const range = cellRange(layout, 'c1', 'd2');
    expect(cellRangeChanges(null, range).sort()).toEqual(
      ['c1', 'c2', 'd1', 'd2'].sort(),
    );
    expect(cellRangeChanges(range, null).sort()).toEqual(
      ['c1', 'c2', 'd1', 'd2'].sort(),
    );
    expect(cellRangeChanges(range, cellRange(layout, 'd2', 'c1'))).toEqual([]);
  });
});

describe('cellsToText and textToCells', () => {
  it('turns rows into tab-separated text and back', () => {
    const rows = [
      ['Name', 'Note'],
      ['Ann', 'says "hi"'],
      ['Bob', 'two\nlines'],
      ['Cy', 'a\ttab'],
      ['', ''],
    ];
    const text = cellsToText(rows);
    expect(text).toBe(
      'Name\tNote\nAnn\t"says ""hi"""\nBob\t"two\nlines"\nCy\t"a\ttab"\n\t',
    );
    expect(textToCells(text)).toEqual(rows);
  });

  it('reads what spreadsheets copy: CRLF and a trailing newline', () => {
    expect(textToCells('a\tb\r\nc\td\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    expect(textToCells('a\rb')).toEqual([['a'], ['b']]);
    expect(textToCells('')).toEqual([['']]);
    expect(textToCells('one')).toEqual([['one']]);
  });

  it('keeps quotes that are inside a cell rather than around it', () => {
    expect(textToCells('5" disk\tok')).toEqual([['5" disk', 'ok']]);
    expect(textToCells('"a"b\tc')).toEqual([['ab', 'c']]);
  });
});
