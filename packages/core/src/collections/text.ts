/**
 * Locale-aware text matching (issue #119): what Autocomplete filters with,
 * public, so a consumer can highlight exactly what the filter kept, or match
 * text of their own by the same rules.
 *
 * - `searchCollator(locale, options?)` compares as Autocomplete's filter
 *   does: case and accents are ignored (`sensitivity: 'base'`), unless
 *   `options` say otherwise (React Aria's `useFilter` options).
 * - `contains()` is Autocomplete's default filter (React Aria's
 *   `useFilter().contains`): every slice as long as the query is compared,
 *   so case and accents don't matter. Letters that expand under the
 *   collator (`ß` and `ss`, `æ` and `ae`) don't match, since the slice
 *   keeps the query's length, as in React Aria. `startsWith()` and
 *   `endsWith()` compare only the slice at the start or the end, and a
 *   query longer than the text never matches, so `'Straße'` doesn't start
 *   with `'strasse'` either: React Aria compares the whole text then, so
 *   its filter keeps an item `matchRanges()` can't highlight.
 * - `matchRanges()` and `matchSegments()` find the same matches, for
 *   highlighting. Both work on the text in Unicode NFC form, which is the
 *   text itself for nearly every string; render `matchSegments()` and the
 *   form never matters. A match takes the combining marks after it, so a
 *   highlight never splits a letter from its accent or vowel sign.
 *
 * DOM-free: `Intl` is part of JavaScript, not of the DOM.
 */

/**
 * A BCP 47 tag `Intl` takes, or `undefined` for none or an invalid one. A
 * POSIX locale (`en_US`, `de_DE.UTF-8@euro`, the `en-US@posix` headless
 * Chromium reports on Linux) gives its language and region.
 */
export function canonicalLocale(tag: string | null | undefined) {
  const cleaned = tag
    ?.trim()
    .replace(/[.@].*$/, '')
    .replace(/_/g, '-');
  if (!cleaned || cleaned === 'C' || cleaned === 'POSIX') return undefined;
  try {
    return Intl.getCanonicalLocales(cleaned)[0];
  } catch {
    return undefined;
  }
}

// Collators are costly to create and never change, so each locale's and
// options' is made once. A page uses a handful of each.
const collators = new Map<string, Intl.Collator>();

/**
 * The collator Autocomplete filters with, for `locale` (else the default):
 * a search that ignores case and accents. `options` change that, as React
 * Aria's `useFilter({ sensitivity: 'accent' })` does.
 */
export function searchCollator(
  locale?: string,
  options?: Intl.CollatorOptions,
): Intl.Collator {
  const settings: Intl.CollatorOptions = {
    usage: 'search',
    sensitivity: 'base',
    ...options,
  };
  const key = `${locale ?? ''}|${JSON.stringify(
    Object.entries(settings).sort(([a], [b]) => (a < b ? -1 : 1)),
  )}`;
  let collator = collators.get(key);
  if (!collator) {
    collator = new Intl.Collator(locale, settings);
    collators.set(key, collator);
  }
  return collator;
}

/** A combining mark: an accent, a vowel sign, a variation selector. */
const MARK = /\p{M}/u;

/** Where a match ending at `end` really ends: past the marks that follow. */
function afterMarks(source: string, end: number): number {
  let at = end;
  while (at < source.length && MARK.test(source[at]!)) at++;
  return at;
}

/** Whether `text` contains `query`, as `collator` compares; `''` always does. */
export function contains(
  text: string,
  query: string,
  collator: Intl.Collator,
): boolean {
  if (query === '') return true;
  const source = text.normalize('NFC');
  const sought = query.normalize('NFC');
  for (let at = 0; at + sought.length <= source.length; at++) {
    if (collator.compare(source.slice(at, at + sought.length), sought) === 0) {
      return true;
    }
  }
  return false;
}

/**
 * Whether `text` starts with `query`, as `collator` compares (React Aria's
 * `useFilter().startsWith`); `''` always does.
 */
export function startsWith(
  text: string,
  query: string,
  collator: Intl.Collator,
): boolean {
  if (query === '') return true;
  const source = text.normalize('NFC');
  const sought = query.normalize('NFC');
  // A longer query would compare with the whole text, which a letter the
  // collator expands can equal.
  if (sought.length > source.length) return false;
  return collator.compare(source.slice(0, sought.length), sought) === 0;
}

/**
 * Whether `text` ends with `query`, as `collator` compares (React Aria's
 * `useFilter().endsWith`); `''` always does.
 */
export function endsWith(
  text: string,
  query: string,
  collator: Intl.Collator,
): boolean {
  if (query === '') return true;
  const source = text.normalize('NFC');
  const sought = query.normalize('NFC');
  if (sought.length > source.length) return false;
  return collator.compare(source.slice(-sought.length), sought) === 0;
}

/** Where a match is: `start` included, `end` excluded. */
export interface MatchRange {
  readonly start: number;
  readonly end: number;
}

export interface MatchOptions {
  /** `contains` (default) finds every match; `startsWith` only one at the start. */
  readonly mode?: 'contains' | 'startsWith';
  /**
   * Find only the first match, as UI SDK highlights one; every match by
   * default, as Cube UI Kit highlights them.
   */
  readonly shouldMatchFirstOnly?: boolean;
}

/**
 * Where `query` matches in `text`, as `collator` compares: every match that
 * doesn't overlap an earlier one, in order. Indexes are into
 * `text.normalize('NFC')`. The query is trimmed first, as Autocomplete
 * filters with it trimmed (and UI SDK and Cube UI Kit highlight), so a
 * space typed after a word keeps its match. An empty query matches nothing.
 */
export function matchRanges(
  text: string,
  query: string,
  collator: Intl.Collator,
  options: MatchOptions = {},
): readonly MatchRange[] {
  const source = text.normalize('NFC');
  const sought = query.trim().normalize('NFC');
  const length = sought.length;
  if (length === 0) return [];
  const isMatch = (at: number) =>
    collator.compare(source.slice(at, at + length), sought) === 0;
  if (options.mode === 'startsWith') {
    return length <= source.length && isMatch(0)
      ? [{ start: 0, end: afterMarks(source, length) }]
      : [];
  }
  const ranges: MatchRange[] = [];
  for (let at = 0; at + length <= source.length;) {
    if (isMatch(at)) {
      const end = afterMarks(source, at + length);
      ranges.push({ start: at, end });
      if (options.shouldMatchFirstOnly) break;
      at = end;
    } else {
      at++;
    }
  }
  return ranges;
}

/** A piece of text to render, and whether it is a match. */
export interface MatchSegment {
  readonly text: string;
  readonly isMatch: boolean;
}

/**
 * `text` cut into pieces at the matches of `query`, ready to render with a
 * `<mark>` around each match. With no match, one piece: the whole text.
 */
export function matchSegments(
  text: string,
  query: string,
  collator: Intl.Collator,
  options: MatchOptions = {},
): readonly MatchSegment[] {
  const source = text.normalize('NFC');
  const segments: MatchSegment[] = [];
  let at = 0;
  for (const range of matchRanges(source, query, collator, options)) {
    if (range.start > at) {
      segments.push({ text: source.slice(at, range.start), isMatch: false });
    }
    segments.push({
      text: source.slice(range.start, range.end),
      isMatch: true,
    });
    at = range.end;
  }
  if (at < source.length || segments.length === 0) {
    segments.push({ text: source.slice(at), isMatch: false });
  }
  return segments;
}
