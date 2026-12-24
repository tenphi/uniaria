/**
 * How the bridge compares names (agent bridge spec, Running a step): whole
 * words, regardless of case and accents, so "name" finds "Display name"
 * but not "Username", and "lodz" finds "Łódź".
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/agent/agent.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

/** Letters no decomposition takes apart. */
const LETTERS: Readonly<Record<string, string>> = {
  ß: 'ss',
  ẞ: 'ss',
  ł: 'l',
  Ł: 'l',
  ø: 'o',
  Ø: 'o',
  đ: 'd',
  Đ: 'd',
  æ: 'ae',
  Æ: 'ae',
  œ: 'oe',
  Œ: 'oe',
};

/** Text as names compare: lower case, without accents. */
export function fold(text: string): string {
  return text
    .replace(/[ßẞłŁøØđĐæÆœŒ]/g, (letter) => LETTERS[letter] ?? letter)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

/**
 * Folded text as its words between single spaces, with one at each end, so
 * a match lands on whole words.
 */
export const wordsOf = (text: string): string =>
  ` ${fold(text)} `.replace(/[^\p{L}\p{N}]+/gu, ' ');

/** A row's text where it only says which row, not what the row holds. */
export const brief = (row: string): string => row.slice(0, 80);

/** A value a call sent, short enough for an error. */
export function quoted(value: unknown): string {
  const text = JSON.stringify(value) ?? 'nothing';
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Whether a state value changed, by content for a list's values. */
export const differs = (was: unknown, now: unknown): boolean =>
  !Object.is(was, now) && JSON.stringify(was) !== JSON.stringify(now);

export const isEmpty = (value: unknown): boolean =>
  value == null || value === '' || (Array.isArray(value) && !value.length);

/** Whether a value is plain enough to compare with what a step sent. */
export const isPlain = (value: unknown): boolean =>
  typeof value !== 'object' ||
  value === null ||
  (Array.isArray(value) && value.every((item) => typeof item !== 'object'));

/**
 * Whether a value could be what a step asked for: a list for a list or for
 * its one item, and text regardless of case, as a field may format it.
 */
export function sameValue(now: unknown, asked: unknown): boolean {
  const held =
    Array.isArray(now) && !Array.isArray(asked) && now.length === 1
      ? now[0]
      : now;
  if (isEmpty(held) && isEmpty(asked)) return true;
  if (typeof held === 'object' || typeof asked === 'object') {
    return !differs(held, asked);
  }
  return fold(String(held).trim()) === fold(String(asked).trim());
}

/** Dates and times in one order, with no seconds where they are `:00`. */
const datesOf = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(datesOf).sort()
    : typeof value === 'string'
      ? value.replace(/^(.*T)?(\d\d:\d\d):00$/, '$1$2')
      : value;

/**
 * Whether two values can be the same dates or times, written another way: a
 * list in another order, or `14:30:00` for `14:30`.
 */
export const sameDates = (now: unknown, asked: unknown): boolean =>
  !differs(datesOf(now), datesOf(asked));
