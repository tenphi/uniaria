/**
 * What the segments of a date hold, alone or with a time, and what typing,
 * stepping and pasting do to them (DateField spec; settled details under its
 * Value and Keyboard). Pure functions on plain data, in the Gregorian
 * calendar. The time's segments are `../time-input/time-model.ts`'s.
 */

import {
  clampDate,
  dateToTime,
  daysInMonth,
  isISODate,
  partsOf,
  toDate,
  todayIn,
} from '../../collections/dates';
import type { ISODate } from '../../collections/dates';
import {
  ISO_MOMENT,
  isTime,
  parseTime,
  recast,
  stepTime,
  takeTime,
  timeFieldsOf,
  timeLimitsOf,
  timeOf,
  timeOptions,
  timePageOf,
  withSeconds,
} from '../time-input/time-model';
import type { SegmentNames } from './names';
import { formatterOf, segmentNames } from './names';
import type {
  Fields,
  Granularity,
  HourCycle,
  Limits,
  SegmentModel,
  SegmentType,
} from './segments';
import { goRound, plainText, wordsOf } from './segments';

type DateType = 'year' | 'month' | 'day';

const LOWEST = 1;
/** The highest number that can be typed: the month may come after the day. */
const HIGHEST: Readonly<Record<DateType, number>> = {
  year: 9999,
  month: 12,
  day: 31,
};

/** What Page Up and Page Down add. */
const PAGES: Readonly<Record<DateType, number>> = {
  year: 5,
  month: 3,
  day: 7,
};

export const isDatePart = (type: SegmentType): type is DateType =>
  type in HIGHEST;

export function dateNames(
  locale: string,
  granularity: Granularity = 'day',
  hourCycle?: HourCycle,
): SegmentNames {
  const names = segmentNames(
    locale,
    {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      ...timeOptions(granularity),
    },
    hourCycle,
  );
  let months: Intl.DateTimeFormat | undefined;
  return {
    ...names,
    spoken(type, value, fields) {
      const text = names.spoken(type, value, fields);
      if (type !== 'month') return text;
      const name = (months ??= formatterOf(locale, { month: 'long' })).format(
        dateToTime(toDate(2026, value, 1)),
      );
      // Japanese and Chinese name a month by its number.
      return name.includes(text) ? name : `${text} – ${name}`;
    },
  };
}

/** The lowest and highest a segment goes to, a day by its month. */
export function limitsOf(
  type: SegmentType,
  { year, month }: Fields,
  cycle: HourCycle = 24,
): Limits {
  if (!isDatePart(type)) return timeLimitsOf(type, cycle);
  return {
    min: LOWEST,
    max:
      type === 'day' && typeof month === 'number'
        ? // February 29 may still come while the year is empty.
          daysInMonth(year ?? 2000, month)
        : HIGHEST[type],
  };
}

/** The segments of a date. */
export function fieldsOf(date: ISODate): Fields {
  const [year, month, day] = partsOf(date);
  return { year, month, day };
}

/** The date the segments make; `null` when one is empty or it isn't one. */
export function dateOf({ year, month, day }: Fields): ISODate | null {
  if (!year || !month || !day) return null;
  const date = toDate(year, month, day);
  return isISODate(date) ? date : null;
}

/** With a day its month has: February 31 becomes the month's last day. */
export function withRealDay(fields: Fields): Fields {
  const { max } = limitsOf('day', fields);
  return typeof fields.day === 'number' && fields.day > max
    ? { ...fields, day: max }
    : fields;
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
  const limits = limitsOf(type, fields);
  const value = fields[type];
  return typeof value === 'number'
    ? goRound(value, delta, limits)
    : Math.min(start, limits.max);
}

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
  const plain = plainText(text);
  const iso = /^(\d{4}-\d\d-\d\d)([T ]\d\d:\d\d\S*)?$/.exec(plain)?.[1];
  if (iso !== undefined) return isISODate(iso) ? iso : null;

  const numbers = plain.match(/\d+/g) ?? [];
  const own = types.filter(isDatePart);
  if (numbers.length !== own.length) return null;
  const words = wordsOf(separators);
  const between = plain
    .replace(/\d+/g, ' ')
    .replace(/\p{L}+/gu, (word) => (words.includes(word) ? '' : word));
  if (!BETWEEN.test(between)) return null;

  const order: readonly SegmentType[] =
    numbers[0]!.length === 4 ? ['year', 'month', 'day'] : own;
  const fields: Partial<Record<SegmentType, number | null>> = {};
  for (const [index, type] of order.entries()) {
    const number = numbers[index]!;
    const isLong = number.length > 2;
    if (type === 'year' ? ![2, 4].includes(number.length) : isLong) return null;
    fields[type] = numberFrom(type, number, today);
  }
  return dateOf(fields);
}

/**
 * The segments a pasted text fills where a date has a time: both, or a date
 * alone, which leaves the time as it is.
 */
function parseMoment(text: string, names: SegmentNames): Fields | null {
  const { types, separators } = names;
  const plain = plainText(text);
  const [, isoDate, isoTime] = ISO_MOMENT.exec(plain) ?? [];
  let datePart = isoDate ?? plain;
  let timePart = isoTime;
  const numbers = [...plain.matchAll(/\d+/g)];
  if (isoDate === undefined && numbers.length > 3) {
    // Three numbers are the date's; the rest is the time, on the side the
    // language puts it.
    const isDateFirst = isDatePart(types[0]!);
    const last = numbers[2]!;
    const cut = isDateFirst
      ? last.index + last[0].length
      : numbers.at(-3)!.index;
    const parts = [plain.slice(0, cut), plain.slice(cut)] as const;
    [datePart, timePart] = isDateFirst ? parts : [parts[1], parts[0]];
    timePart = timePart.replace(/[,،]/g, ' ');
  }
  const date = parseDate(datePart, types, separators, todayIn());
  if (date === null) return null;
  if (timePart === undefined) return fieldsOf(date);
  if (isoTime !== undefined && !isTime(isoTime)) return null;
  const time = parseTime(timePart, names);
  return time && { ...fieldsOf(date), ...time };
}

/** A date, `YYYY-MM-DD`, or one with a time: DateInput's values. */
export const dateModel: SegmentModel = {
  names: dateNames,
  isValue(text, granularity, isLimit) {
    const [date, time, ...more] = text.split('T');
    if (!isISODate(date) || more.length > 0) return false;
    if (time === undefined) return granularity === 'day' || isLimit === true;
    return granularity !== 'day' && isTime(time);
  },
  fieldsOf(value, cycle) {
    const [date, time] = value.split('T');
    return {
      ...fieldsOf(date!),
      ...(time ? timeFieldsOf(time, cycle) : undefined),
    };
  },
  valueOf(fields, names) {
    const date = dateOf(fields);
    if (date === null || !names.types.includes('hour')) return date;
    const time = timeOf(fields, names);
    return time === null ? null : `${date}T${time}`;
  },
  limitsOf,
  take: (fields, type, text, cycle) =>
    isDatePart(type)
      ? { ...fields, [type]: numberFrom(type, text, todayIn()) }
      : takeTime(fields, type, text, cycle),
  step(fields, type, delta, cycle, min, max, today = todayIn()) {
    if (!isDatePart(type)) return stepTime(fields, type, delta, cycle);
    // An empty one starts at today, within the limits.
    const start = fieldsOf(
      clampDate(today, min?.slice(0, 10), max?.slice(0, 10)),
    )[type]!;
    return { ...fields, [type]: stepField(fields, type, delta, start) };
  },
  pageOf: (type) => (isDatePart(type) ? PAGES[type] : timePageOf(type)),
  recast,
  settle: withRealDay,
  parse(text, names) {
    if (names.types.includes('hour')) return parseMoment(text, names);
    const date = parseDate(text, names.types, names.separators, todayIn());
    return date === null ? null : fieldsOf(date);
  },
  outside(value, min, max) {
    // A limit that is a day covers all of it.
    const beside = (limit: string): [string, string] =>
      limit.length === 10
        ? [value.slice(0, 10), limit]
        : [withSeconds(value), withSeconds(limit)];
    const isPast = (limit: string | undefined, sign: 1 | -1) => {
      if (limit === undefined) return false;
      const [own, end] = beside(limit);
      return sign > 0 ? own > end : own < end;
    };
    if (isPast(min, -1)) return 'rangeUnderflow';
    return isPast(max, 1) ? 'rangeOverflow' : null;
  },
};
