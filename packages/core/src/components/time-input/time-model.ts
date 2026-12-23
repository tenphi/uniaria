/**
 * What the segments of a time hold, and what typing, stepping and pasting
 * do to them (DateField spec; settled details under its Value and Keyboard).
 * Pure functions on plain data. A time is `HH:mm` or `HH:mm:ss`, and with
 * 12 hours its segments hold the hour shown and AM or PM.
 */

import type { SegmentNames } from '../date-input/names';
import { segmentNames } from '../date-input/names';
import type {
  Fields,
  Granularity,
  HourCycle,
  Limits,
  RangeProblem,
  SegmentModel,
  SegmentType,
} from '../date-input/segments';
import { goRound, isWhole, plainText, wordsOf } from '../date-input/segments';

/** What Page Up and Page Down add. */
export const timePageOf = (type: SegmentType): number =>
  type === 'dayPeriod' ? 1 : type === 'hour' ? 3 : 15;

export const isTime = (text: string): boolean =>
  /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(text);

const pad = (value: number) => String(value).padStart(2, '0');

/** `14:30` and `14:30:00` are one time: with its seconds, they compare. */
export const withSeconds = (value: string): string =>
  value.split(':').length === 2 ? `${value}:00` : value;

/** What a time adds to the parts `Intl` writes. */
export const timeOptions = (
  granularity: Granularity,
): Intl.DateTimeFormatOptions =>
  granularity === 'day'
    ? {}
    : {
        hour: '2-digit',
        minute: '2-digit',
        ...(granularity === 'second' ? { second: '2-digit' } : {}),
      };

/** The segments with an hour of 24. */
export const withHour = (
  fields: Fields,
  hour: number,
  cycle: HourCycle,
): Fields =>
  cycle === 24
    ? { ...fields, hour, dayPeriod: null }
    : { ...fields, hour: hour % 12 || 12, dayPeriod: hour < 12 ? 0 : 1 };

/** The hour of 24 the segments hold; `null` when one is empty. */
function hourOf({ hour, dayPeriod }: Fields, cycle: HourCycle): number | null {
  if (typeof hour !== 'number') return null;
  if (cycle === 24) return hour;
  return typeof dayPeriod === 'number' ? (hour % 12) + dayPeriod * 12 : null;
}

/** The segments of 12 hours as those of 24, or the other way. */
export function recast(fields: Fields, from: HourCycle, to: HourCycle): Fields {
  const hour = hourOf(fields, from);
  return from === to || hour === null ? fields : withHour(fields, hour, to);
}

export function timeFieldsOf(time: string, cycle: HourCycle): Fields {
  const [hour, minute, second = 0] = time.split(':').map(Number);
  return withHour({ minute: minute!, second }, hour!, cycle);
}

export function timeOf(
  fields: Fields,
  { types, cycle }: SegmentNames,
): string | null {
  const hour = hourOf(fields, cycle);
  const rest = types.filter((type) => type === 'minute' || type === 'second');
  if (hour === null || !isWhole(fields, rest)) return null;
  return [hour, ...rest.map((type) => fields[type]!)].map(pad).join(':');
}

export function timeLimitsOf(type: SegmentType, cycle: HourCycle): Limits {
  if (type === 'dayPeriod') return { min: 0, max: 1 };
  if (type !== 'hour') return { min: 0, max: 59 };
  return cycle === 12 ? { min: 1, max: 12 } : { min: 0, max: 23 };
}

/** Digits taken: 13 to 19, and 00, say AM or PM themselves. */
export function takeTime(
  fields: Fields,
  type: SegmentType,
  text: string,
  cycle: HourCycle,
): Fields {
  const value = Number(text);
  return type === 'hour' && cycle === 12 && (value === 0 || value > 12)
    ? withHour(fields, value, cycle)
    : { ...fields, [type]: value };
}

/**
 * A segment of the time moved by `delta`, round at its ends; an empty one
 * starts at the end it comes from. An hour that goes round changes AM and
 * PM, as in Chromium's `<input type="time">`.
 */
export function stepTime(
  fields: Fields,
  type: SegmentType,
  delta: number,
  cycle: HourCycle,
): Fields {
  const limits = timeLimitsOf(type, cycle);
  const value = fields[type];
  if (typeof value !== 'number') {
    return { ...fields, [type]: delta > 0 ? limits.min : limits.max };
  }
  const hour = type === 'hour' ? hourOf(fields, cycle) : null;
  return hour === null
    ? { ...fields, [type]: goRound(value, delta, limits) }
    : withHour(fields, goRound(hour, delta, timeLimitsOf('hour', 24)), cycle);
}

/**
 * The segments a time in plain text fills: `14:30`, `2:30 PM`, or as the
 * language writes it. Without AM or PM, an hour of two digits is one of 24,
 * as a value has it, and a lower one of a single digit leaves the choice.
 */
export function parseTime(
  text: string,
  { separators, cycle, periodOf }: SegmentNames,
): Fields | null {
  const [hours, minutes, seconds = '00', ...more] = text.match(/\d+/g) ?? [];
  if (!hours || !minutes || more.length > 0) return null;
  if (hours.length > 2 || !/^[0-5]\d$/.test(minutes)) return null;
  if (!/^[0-5]\d$/.test(seconds)) return null;

  const words = wordsOf(separators);
  let letters = '';
  const between = text
    .replace(/\d+/g, ' ')
    .replace(/\p{M}/gu, '')
    .replace(/\p{L}+/gu, (word) => {
      if (!words.includes(word)) letters += word;
      return '';
    });
  if (!/^[\s:.]*$/.test(between)) return null;

  const rest: Fields = { minute: Number(minutes), second: Number(seconds) };
  const hour = Number(hours);
  if (letters !== '') {
    const period = periodOf(letters);
    if (period === undefined || hour < 1 || hour > 12) return null;
    return withHour(rest, (hour % 12) + period * 12, cycle);
  }
  if (hour > 23) return null;
  return cycle === 12 && hours.length === 1 && hour > 0
    ? { ...rest, hour }
    : withHour(rest, hour, cycle);
}

/** The time of an ISO date with a time; an offset or a zone is dropped. */
export const ISO_MOMENT =
  /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(?::\d\d)?)(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)?$/;

/** A time of day: TimeInput's values. */
export const timeModel: SegmentModel = {
  names: (locale, granularity, hourCycle) =>
    segmentNames(locale, timeOptions(granularity), hourCycle),
  isValue: isTime,
  fieldsOf: timeFieldsOf,
  valueOf: timeOf,
  limitsOf: (type, _fields, cycle) => timeLimitsOf(type, cycle),
  pageOf: timePageOf,
  take: takeTime,
  step: stepTime,
  recast,
  settle: (fields) => fields,
  parse(text, names) {
    const plain = plainText(text);
    const iso = ISO_MOMENT.exec(plain)?.[2];
    return parseTime(iso ?? plain, names);
  },
  outside(value, min, max): RangeProblem | null {
    const time = withSeconds(value);
    const isEarly = min !== undefined && time < withSeconds(min);
    const isLate = max !== undefined && time > withSeconds(max);
    // From 22:00 to 06:00, over midnight: only what is outside both.
    if (min && max && withSeconds(min) > withSeconds(max)) {
      return isEarly && isLate ? 'rangeUnderflow' : null;
    }
    if (isEarly) return 'rangeUnderflow';
    return isLate ? 'rangeOverflow' : null;
  },
};
