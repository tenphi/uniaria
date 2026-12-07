import { describe, expect, it } from 'vitest';

import {
  canonicalLocale,
  contains,
  endsWith,
  matchRanges,
  matchSegments,
  searchCollator,
  startsWith,
} from './text';

const collator = searchCollator('en');

describe('canonicalLocale', () => {
  it('canonicalizes a tag, and drops a missing or invalid one', () => {
    expect(canonicalLocale('en-us')).toBe('en-US');
    expect(canonicalLocale('')).toBeUndefined();
    expect(canonicalLocale(null)).toBeUndefined();
    expect(canonicalLocale('not a tag')).toBeUndefined();
  });

  it('reads a POSIX locale as its language and region', () => {
    expect(canonicalLocale('en_US')).toBe('en-US');
    expect(canonicalLocale('de_DE.UTF-8@euro')).toBe('de-DE');
    // What headless Chromium reports on Linux.
    expect(canonicalLocale('en-US@posix')).toBe('en-US');
    expect(canonicalLocale('C')).toBeUndefined();
    expect(canonicalLocale('POSIX')).toBeUndefined();
  });
});

describe('searchCollator', () => {
  it('makes one collator per locale', () => {
    expect(searchCollator('de')).toBe(searchCollator('de'));
    expect(searchCollator('de')).not.toBe(searchCollator('fr'));
    expect(searchCollator()).toBe(searchCollator());
  });

  it('takes options, one collator per locale and options', () => {
    const accented = searchCollator('en', { sensitivity: 'accent' });
    expect(accented).toBe(searchCollator('en', { sensitivity: 'accent' }));
    expect(accented).not.toBe(searchCollator('en'));
    expect(contains('Crème', 'creme', accented)).toBe(false);
    expect(contains('Crème', 'CRÈME', accented)).toBe(true);
    // The defaults stay unless an option replaces them.
    expect(searchCollator('en', {}).resolvedOptions().usage).toBe('search');
  });
});

describe('startsWith and endsWith', () => {
  it('compare only the start or the end, as contains does', () => {
    expect(startsWith('Crème brûlée', 'CREME', collator)).toBe(true);
    expect(startsWith('Crème brûlée', 'brulee', collator)).toBe(false);
    expect(endsWith('Crème brûlée', 'BRULEE', collator)).toBe(true);
    expect(endsWith('Crème brûlée', 'creme', collator)).toBe(false);
    expect(startsWith('anything', '', collator)).toBe(true);
    expect(endsWith('anything', '', collator)).toBe(true);
    expect(startsWith('ab', 'abc', collator)).toBe(false);
    expect(endsWith('bc', 'abc', collator)).toBe(false);
  });

  it('never match a query longer than the text, as contains does', () => {
    // The collator takes ß for ss, so the whole text equals the query.
    expect(contains('Straße', 'strasse', collator)).toBe(false);
    expect(startsWith('Straße', 'strasse', collator)).toBe(false);
    expect(endsWith('Straße', 'strasse', collator)).toBe(false);
    expect(
      matchRanges('Straße', 'strasse', collator, { mode: 'startsWith' }),
    ).toEqual([]);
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

  it('keeps the combining marks after a match with it', () => {
    // A vowel sign: क matches the start of कि, and the highlight takes ि.
    expect(matchRanges('किताब', 'क', collator)).toEqual([{ start: 0, end: 2 }]);
    // A mark NFC can't combine into ę.
    expect(matchRanges('ę\u0301x', 'e', collator)).toEqual([
      { start: 0, end: 2 },
    ]);
    expect(matchRanges('किताब', 'क', collator, { mode: 'startsWith' })).toEqual(
      [{ start: 0, end: 2 }],
    );
  });

  it('trims the query, as Autocomplete filters with it', () => {
    expect(matchRanges('Red apple', ' apple ', collator)).toEqual([
      { start: 4, end: 9 },
    ]);
    expect(matchRanges('Red apple', 'red ', collator)).toEqual([
      { start: 0, end: 3 },
    ]);
    expect(matchRanges('Apple', '   ', collator)).toEqual([]);
    expect(matchSegments('Red apple', 'red ', collator)).toEqual([
      { text: 'Red', isMatch: true },
      { text: ' apple', isMatch: false },
    ]);
  });

  it('finds only the first match when asked', () => {
    const options = { shouldMatchFirstOnly: true };
    expect(matchRanges('Ab ab AB', 'ab', collator, options)).toEqual([
      { start: 0, end: 2 },
    ]);
    expect(matchSegments('aXa', 'a', collator, options)).toEqual([
      { text: 'a', isMatch: true },
      { text: 'Xa', isMatch: false },
    ]);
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
