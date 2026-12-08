/*
 * Portions adapted from UI SDK (packages/core/src/foundation/text/fuzzy.ts
 * and packages/core/src/foundation/text/match.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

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
 * - `fuzzyScore()` is Autocomplete's `fuzzy` filter (owner, 2026-12-08,
 *   #362), after UI SDK's: how well the text matches, from 0 (no match) to
 *   1 (the same text). It ranks the whole text, a prefix, a word start and
 *   any other place the query appears, then the query's letters in order,
 *   so "gp" finds "Git push". It folds each character as the collator
 *   compares it (case and accents gone at base sensitivity), keeping one
 *   UTF-16 unit for one, so a match in the folded text is the same range
 *   in the text.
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

/** Latin letters a letter NFD can't take apart (`ø`, `ł`) may fold to. */
const LATIN_LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const LATIN = /\p{Script=Latin}/u;
const MARKS = /\p{M}/gu;

/** Each collator's folded characters, decided once. */
const foldedChars = new WeakMap<Intl.Collator, Map<string, string>>();
/**
 * Each collator's folded texts. Bounded, so labels that come and go can't
 * grow it forever.
 */
const foldedTexts = new WeakMap<Intl.Collator, Map<string, string>>();
const MAX_FOLDED_TEXTS = 10_000;

/**
 * One character as `collator` compares it, in as many UTF-16 units:
 * lowercased and stripped of its accents where the collator says they
 * don't count.
 */
function foldChar(
  char: string,
  collator: Intl.Collator,
  locale: string,
): string {
  let chars = foldedChars.get(collator);
  if (!chars) foldedChars.set(collator, (chars = new Map()));
  let folded = chars.get(char);
  if (folded !== undefined) return folded;
  const isSame = (other: string) =>
    other.length === char.length &&
    (other === char || collator.compare(char, other) === 0);
  // The language lowercases: Turkish `I` is `ı`.
  const lowered = char.toLocaleLowerCase(locale);
  const stripped = char.normalize('NFD').replace(MARKS, '');
  const base = stripped.toLocaleLowerCase(locale);
  if (base !== lowered && isSame(base)) {
    folded = base;
  } else if (char >= '\u0080' && LATIN.test(char)) {
    folded = Array.from(LATIN_LETTERS).find(
      (letter) => collator.compare(char, letter) === 0,
    );
  }
  folded ??= [lowered, stripped].find(isSame) ?? char;
  chars.set(char, folded);
  return folded;
}

/**
 * `text`, in NFC, as `collator` compares it, one UTF-16 unit for one, so
 * an index into it is an index into the text.
 */
function fold(text: string, collator: Intl.Collator): string {
  let texts = foldedTexts.get(collator);
  if (!texts) foldedTexts.set(collator, (texts = new Map()));
  let folded = texts.get(text);
  if (folded !== undefined) return folded;
  const { locale } = collator.resolvedOptions();
  folded = '';
  for (const char of text) folded += foldChar(char, collator, locale);
  if (texts.size >= MAX_FOLDED_TEXTS) texts.clear();
  texts.set(text, folded);
  return folded;
}

/** A space, a punctuation mark or a symbol: what ends a word. */
const SEPARATOR = /[\s\p{P}\p{S}]/u;
const SPACE = /\s/u;

/** Whether a word starts at `index`: the start, or after a separator. */
const isWordStart = (text: string, index: number) =>
  index === 0 || SEPARATOR.test(text[index - 1]!);

/**
 * How much of the text the query covers, as a small bonus that ranks "Set"
 * above "Settings" for "set".
 */
const coverage = (needle: string, haystack: string) =>
  (0.09 * needle.length) / haystack.length;

/** Whether `needle` starts a word in `haystack`, from `from` on. */
function hasWordStart(haystack: string, needle: string, from: number) {
  for (let at = from; at !== -1; at = haystack.indexOf(needle, at + 1)) {
    if (isWordStart(haystack, at)) return true;
  }
  return false;
}

/**
 * The query's letters in order in the text, each the first after the one
 * before, or `null` when one is missing. Spaces in the query only
 * separate words, so "git ps" finds "git push".
 */
function letterPlaces(haystack: string, needle: string): MatchRange[] | null {
  const places: MatchRange[] = [];
  let position = 0;
  for (const char of needle) {
    if (SPACE.test(char)) continue;
    const found = haystack.indexOf(char, position);
    if (found === -1) return null;
    position = found + char.length;
    places.push({ start: found, end: position });
  }
  return places;
}

/**
 * The score of letters in order, 0.1 to 0.5: each letter scores more at
 * the start of a word, and again right after the one before.
 */
function letterScore(haystack: string, needle: string): number {
  const places = letterPlaces(haystack, needle);
  if (!places || places.length === 0) return 0;
  let bonus = 0;
  let previousEnd = -1;
  for (const { start, end } of places) {
    if (isWordStart(haystack, start)) bonus += 1;
    if (start === previousEnd) bonus += 1;
    previousEnd = end;
  }
  return 0.1 + (0.4 * bonus) / (2 * places.length);
}

/**
 * How well `text` matches `query`, as `collator` compares, from 0 (no
 * match) to 1 (the same text): Autocomplete's `fuzzy` filter, after UI
 * SDK's. In order: the whole text (1), the query as a prefix (0.9 and
 * up), at the start of a word (0.75 and up), anywhere else (0.6 and up),
 * then the query's letters in order (0.1 to 0.5), each scoring more at
 * the start of a word or right after the one before. A text the query
 * covers more of scores a little higher, so "Set" ranks above "Settings"
 * for "set". Spaces in the query only separate words for the letters, so
 * "git ps" finds "Git push". Both are trimmed; an empty query scores 1, as
 * `contains()` keeps every text for it.
 */
export function fuzzyScore(
  text: string,
  query: string,
  collator: Intl.Collator,
): number {
  const needle = fold(query.trim().normalize('NFC'), collator);
  if (needle === '') return 1;
  const haystack = fold(text.trim().normalize('NFC'), collator);
  if (haystack === needle) return 1;
  const index = haystack.indexOf(needle);
  if (index === 0) return 0.9 + coverage(needle, haystack);
  if (index > 0) {
    const base = hasWordStart(haystack, needle, index) ? 0.75 : 0.6;
    return base + coverage(needle, haystack);
  }
  return letterScore(haystack, needle);
}

/** Where a match is: `start` included, `end` excluded. */
export interface MatchRange {
  readonly start: number;
  readonly end: number;
}

export interface MatchOptions {
  /**
   * `contains` (default) finds every match; `startsWith` only one at the
   * start. `fuzzy` finds what `contains` does, else the query's letters in
   * order, as `fuzzyScore()` matches them, with neighbours joined.
   */
  readonly mode?: 'contains' | 'startsWith' | 'fuzzy';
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
  if (options.mode === 'fuzzy') {
    const whole = matchRanges(source, sought, collator, {
      ...options,
      mode: 'contains',
    });
    return whole.length > 0 ? whole : letterRanges(source, sought, collator);
  }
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

/**
 * The query's letters in order in `source` (NFC), as ranges with
 * neighbours joined, each taking the marks after it; none when a letter is
 * missing.
 */
function letterRanges(
  source: string,
  sought: string,
  collator: Intl.Collator,
): readonly MatchRange[] {
  const places = letterPlaces(fold(source, collator), fold(sought, collator));
  if (!places) return [];
  const ranges: { start: number; end: number }[] = [];
  for (const place of places) {
    const end = afterMarks(source, place.end);
    const last = ranges.at(-1);
    if (last && last.end === place.start) last.end = end;
    else ranges.push({ start: place.start, end });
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
