/**
 * What the segments of a date hold, and what typing, stepping and pasting do
 * to them (DateField spec; settled details under its Value and Keyboard).
 * Pure functions on plain data, in the Gregorian calendar and with no
 * language: `./names.ts` has the order, the digits and the names.
 *
 * Modelled on UI SDK's `date-input-model.ts`. A time adds its types to
 * `SegmentType` and their limits, lengths and steps here.
 */

import {
  daysInMonth,
  isISODate,
  partsOf,
  toDate,
} from '../../collections/dates';
import type { ISODate } from '../../collections/dates';

/** Which part of the date a segment holds. */
export type SegmentType = 'year' | 'month' | 'day';

/** The number each segment holds, `null` for an empty one. */
export type Fields = Readonly<Record<SegmentType, number | null>>;

export const EMPTY_FIELDS: Fields = { year: null, month: null, day: null };

/** How many digits a segment has when it is finished. */
export const LENGTHS: Readonly<Record<SegmentType, number>> = {
  year: 4,
  month: 2,
  day: 2,
};

/** What Page Up and Page Down add. */
export const PAGE_STEPS: Readonly<Record<SegmentType, number>> = {
  year: 5,
  month: 3,
  day: 7,
};

const TYPES = Object.keys(LENGTHS) as SegmentType[];

const LOWEST = 1;
/** The highest number that can be typed: the month may come after the day. */
const HIGHEST: Readonly<Record<SegmentType, number>> = {
  year: 9999,
  month: 12,
  day: 31,
};

/** The lowest and highest a segment goes to, a day by its month. */
export function limitsOf(
  type: SegmentType,
  { year, month }: Fields,
): { readonly min: number; readonly max: number } {
  return {
    min: LOWEST,
    max:
      type === 'day' && month !== null
        ? // February 29 may still come while the year is empty.
          daysInMonth(year ?? 2000, month)
        : HIGHEST[type],
  };
}

export const isWhole = (fields: Fields): boolean =>
  TYPES.every((type) => fields[type] !== null);

export const isEmpty = (fields: Fields): boolean =>
  TYPES.every((type) => fields[type] === null);

/** The segments of a date, or empty ones. */
export function fieldsOf(date: ISODate | null): Fields {
  if (date === null) return EMPTY_FIELDS;
  const [year, month, day] = partsOf(date);
  return { year, month, day };
}

/** The date the segments make; `null` when one is empty or it isn't one. */
export function dateOf({ year, month, day }: Fields): ISODate | null {
  if (year === null || month === null || day === null) return null;
  const date = toDate(year, month, day);
  return isISODate(date) ? date : null;
}

/** With a day its month has: February 31 becomes the month's last day. */
export function withRealDay(fields: Fields): Fields {
  const { max } = limitsOf('day', fields);
  return fields.day !== null && fields.day > max
    ? { ...fields, day: max }
    : fields;
}

/** One digit more in a segment whose typed digits are `text`. */
export function typeDigit(
  type: SegmentType,
  text: string,
  digit: number,
): { readonly text: string; readonly isFinished: boolean } {
  const length = LENGTHS[type];
  let next = `${text}${digit}`;
  // One that doesn't fit starts over, and so do zeros alone: no month is 00.
  if (
    next.length > length ||
    Number(next) > HIGHEST[type] ||
    (next.length === length && Number(next) === 0)
  ) {
    next = String(digit);
  }
  return {
    text: next,
    isFinished: next.length === length || Number(next) * 10 > HIGHEST[type],
  };
}

/** The year nearest to `today`'s with these last two digits. */
function nearestYear(digits: number, today: ISODate): number {
  const [now] = partsOf(today);
  const start = now - (now % 100) + digits;
  // The earliest first, so it wins when two are as far.
  return [start - 100, start, start + 100].reduce((best, year) =>
    Math.abs(year - now) < Math.abs(best - now) ? year : best,
  );
}

/** What typed digits come to once no more follow; `null` for none. */
export function numberFrom(
  type: SegmentType,
  text: string,
  today: ISODate,
): number | null {
  const value = Number(text);
  if (type === 'year' && text.length <= 2 && (value > 0 || text === '00')) {
    return nearestYear(value, today);
  }
  return value === 0 ? null : value;
}

/** A segment moved by `delta`, round at its ends; an empty one, `start`. */
export function stepField(
  fields: Fields,
  type: SegmentType,
  delta: number,
  start: number,
): number {
  const { min, max } = limitsOf(type, fields);
  const value = fields[type];
  if (value === null) return Math.min(start, max);
  // A day its month doesn't have goes to the end it is past.
  if (value > max) return delta > 0 ? min : max;
  const span = max - min + 1;
  return min + ((((value - min + delta) % span) + span) % span);
}

const isDigit = (char: string) => /^\p{Nd}$/u.test(char);

/**
 * The number a digit of any script stands for, `null` for another
 * character. Unicode has the ten digits of a set one after the other from
 * zero, and sets that touch are whole, so the place in the run says it.
 */
export function digitOf(char: string): number | null {
  if (!isDigit(char)) return null;
  const code = char.codePointAt(0)!;
  let start = code;
  while (isDigit(String.fromCodePoint(start - 1))) start--;
  return (code - start) % 10;
}

const DIRECTION_MARKS = /[\u200e\u200f\u061c\u2066-\u2069]/g;

export const withoutMarks = (text: string): string =>
  text.replace(DIRECTION_MARKS, '');

/** What may stand between the numbers of a pasted date, in any language. */
const BETWEEN = /^[\s/.,،\-‐‑–—−]*$/;

/**
 * The date a pasted text holds: an ISO one, whose time is dropped, or three
 * numbers in the order of `types`, the language's, or year first when four
 * digits say so. `separators` are the language's, which may hold words.
 */
export function parseDate(
  text: string,
  types: readonly SegmentType[],
  separators: readonly string[],
  today: ISODate,
): ISODate | null {
  let plain = '';
  for (const char of withoutMarks(text.normalize('NFKC')))
    plain += digitOf(char) ?? char;
  plain = plain.trim();
  const iso = /^(\d{4}-\d\d-\d\d)([T ]\d\d:\d\d\S*)?$/.exec(plain)?.[1];
  if (iso !== undefined) return isISODate(iso) ? iso : null;

  const numbers = plain.match(/\d+/g) ?? [];
  if (numbers.length !== types.length) return null;
  const words = separators.flatMap((each) => each.match(/\p{L}+/gu) ?? []);
  const between = plain
    .replace(/\d+/g, ' ')
    .replace(/\p{L}+/gu, (word) => (words.includes(word) ? '' : word));
  if (!BETWEEN.test(between)) return null;

  const order: readonly SegmentType[] =
    numbers[0]!.length === 4 ? ['year', 'month', 'day'] : types;
  const fields = { ...EMPTY_FIELDS };
  for (const [index, type] of order.entries()) {
    const number = numbers[index]!;
    const isLong = number.length > 2;
    if (type === 'year' ? ![2, 4].includes(number.length) : isLong) return null;
    fields[type] = numberFrom(type, number, today);
  }
  return dateOf(fields);
}
