/**
 * Locale-aware text matching (issue #119): what Autocomplete filters with,
 * public, so a consumer can highlight exactly what the filter kept, or match
 * text of their own by the same rules.
 *
 * - `searchCollator(locale)` compares as Autocomplete's filter does: case
 *   and accents are ignored (`sensitivity: 'base'`).
 * - `contains()` is Autocomplete's default filter (React Aria's
 *   `useFilter().contains`): every slice as long as the query is compared,
 *   so the collator decides what counts as equal.
 * - `matchRanges()` and `matchSegments()` find the same matches, for
 *   highlighting. Both work on the text in Unicode NFC form, which is the
 *   text itself for nearly every string; render `matchSegments()` and the
 *   form never matters.
 *
 * DOM-free: `Intl` is part of JavaScript, not of the DOM.
 */

/** A BCP 47 tag `Intl` takes, or `undefined` for none or an invalid one. */
export function canonicalLocale(tag: string | null | undefined) {
  if (!tag) return undefined;
  try {
    return Intl.getCanonicalLocales(tag)[0];
  } catch {
    return undefined;
  }
}

/** The collator Autocomplete filters with, for `locale` (else the default). */
export function searchCollator(locale?: string): Intl.Collator {
  return new Intl.Collator(locale, { usage: 'search', sensitivity: 'base' });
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

/** Where a match is: `start` included, `end` excluded. */
export interface MatchRange {
  readonly start: number;
  readonly end: number;
}

export interface MatchOptions {
  /** `contains` (default) finds every match; `startsWith` only one at the start. */
  readonly mode?: 'contains' | 'startsWith';
}

/**
 * Where `query` matches in `text`, as `collator` compares: every match that
 * doesn't overlap an earlier one, in order. Indexes are into
 * `text.normalize('NFC')`. An empty query matches nothing.
 */
export function matchRanges(
  text: string,
  query: string,
  collator: Intl.Collator,
  options: MatchOptions = {},
): readonly MatchRange[] {
  const source = text.normalize('NFC');
  const sought = query.normalize('NFC');
  const length = sought.length;
  if (length === 0) return [];
  const isMatch = (at: number) =>
    collator.compare(source.slice(at, at + length), sought) === 0;
  if (options.mode === 'startsWith') {
    return length <= source.length && isMatch(0)
      ? [{ start: 0, end: length }]
      : [];
  }
  const ranges: MatchRange[] = [];
  for (let at = 0; at + length <= source.length;) {
    if (isMatch(at)) {
      ranges.push({ start: at, end: at + length });
      at += length;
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
