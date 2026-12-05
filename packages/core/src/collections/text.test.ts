import { describe, expect, it } from 'vitest';

import {
  canonicalLocale,
  contains,
  matchRanges,
  matchSegments,
  searchCollator,
} from './text';

const collator = searchCollator('en');

describe('canonicalLocale', () => {
  it('canonicalizes a tag, and drops a missing or invalid one', () => {
    expect(canonicalLocale('en-us')).toBe('en-US');
    expect(canonicalLocale('')).toBeUndefined();
    expect(canonicalLocale(null)).toBeUndefined();
    expect(canonicalLocale('not a tag')).toBeUndefined();
  });
});

describe('contains', () => {
  it('ignores case and accents, as Autocomplete filters', () => {
    expect(contains('Crème brûlée', 'creme', collator)).toBe(true);
    expect(contains('Crème brûlée', 'BRULEE', collator)).toBe(true);
    expect(contains('Crème brûlée', 'cake', collator)).toBe(false);
    expect(contains('anything', '', collator)).toBe(true);
  });

  it('matches decomposed text', () => {
    expect(contains('Crème', 'crème', collator)).toBe(true);
  });
});

describe('matchRanges', () => {
  it('finds every match that does not overlap an earlier one', () => {
    expect(matchRanges('Banana', 'ana', collator)).toEqual([
      { start: 1, end: 4 },
    ]);
    expect(matchRanges('Ab ab AB', 'ab', collator)).toEqual([
      { start: 0, end: 2 },
      { start: 3, end: 5 },
      { start: 6, end: 8 },
    ]);
  });

  it('finds only a match at the start with startsWith', () => {
    const options = { mode: 'startsWith' } as const;
    expect(matchRanges('Ábaco abaco', 'aba', collator, options)).toEqual([
      { start: 0, end: 3 },
    ]);
    expect(matchRanges('Cabaco', 'aba', collator, options)).toEqual([]);
  });

  it('matches nothing for an empty query, or one longer than the text', () => {
    expect(matchRanges('Apple', '', collator)).toEqual([]);
    expect(matchRanges('Ap', 'Apple', collator)).toEqual([]);
  });

  it('agrees with contains', () => {
    for (const [text, query] of [
      ['Crème brûlée', 'brulee'],
      ['Straße', 'STRASSE'],
      ['日本語', '本'],
      ['Apple', 'pear'],
    ] as const) {
      expect(matchRanges(text, query, collator).length > 0).toBe(
        contains(text, query, collator),
      );
    }
  });
});

describe('matchSegments', () => {
  it('cuts the text at the matches', () => {
    expect(matchSegments('Crème brûlée', 'RU', collator)).toEqual([
      { text: 'Crème b', isMatch: false },
      { text: 'rû', isMatch: true },
      { text: 'lée', isMatch: false },
    ]);
    expect(matchSegments('aXa', 'a', collator)).toEqual([
      { text: 'a', isMatch: true },
      { text: 'X', isMatch: false },
      { text: 'a', isMatch: true },
    ]);
  });

  it('gives the whole text as one piece when nothing matches', () => {
    expect(matchSegments('Apple', 'pear', collator)).toEqual([
      { text: 'Apple', isMatch: false },
    ]);
    expect(matchSegments('Apple', '', collator)).toEqual([
      { text: 'Apple', isMatch: false },
    ]);
  });

  it('renders decomposed text in its NFC form', () => {
    expect(matchSegments('Cre\u0300me', 'RÈ', collator)).toEqual([
      { text: 'C', isMatch: false },
      { text: 'rè', isMatch: true },
      { text: 'me', isMatch: false },
    ]);
  });
});
