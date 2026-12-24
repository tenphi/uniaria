/**
 * Date math for calendars and date fields (Dates spec, Date math): days,
 * weeks and months as ISO 8601 strings, in the Gregorian calendar.
 *
 * - A date is `YYYY-MM-DD` and a month is `YYYY-MM`, so both compare with
 *   `<` and `===`. There is no time and no time zone: a day is what the
 *   calendar on the wall says. Only `todayIn()` reads a clock.
 * - Years go from 0001 to 9999, what four digits hold. A move past either
 *   end stops there.
 * - `Intl` gives the names and the first day of the week. `Date` counts the
 *   days, in UTC, where every day has 24 hours.
 *
 * DOM-free.
 */

/** A date, `YYYY-MM-DD`. */
export type ISODate = string;
/** A month, `YYYY-MM`. */
export type ISOMonth = string;

/**
 * Dates that can't be picked: one date, every date from `start` to `end`
 * (both counted), or days of the week (0 is Sunday).
 */
export type DateMatcher =
  | ISODate
  | { readonly start: ISODate; readonly end: ISODate }
  | { readonly weekdays: readonly number[] };

/** Matchers, or a function that says whether a date can't be picked. */
export type UnavailableDates =
  readonly DateMatcher[] | ((date: ISODate) => boolean);

const MIN_DATE: ISODate = '0001-01-01';
const MAX_DATE: ISODate = '9999-12-31';
const DAY = 86_400_000;

const pad = (value: number, length: number) =>
  String(value).padStart(length, '0');

/** A year, a month from 1 and a day from 1, as a date. */
export const toDate = (year: number, month: number, day: number): ISODate =>
  `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

/** A date's year, month from 1 and day. */
export const partsOf = (
  date: ISODate,
): [year: number, month: number, day: number] => [
  Number(date.slice(0, 4)),
  Number(date.slice(5, 7)),
  Number(date.slice(8, 10)),
];

/** How many days a month has; `month` is from 1. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const isLeap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return isLeap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/**
 * A date as milliseconds in UTC, for `Intl` with `timeZone: 'UTC'`.
 * `Date.UTC()` reads the years 0 to 99 as 1900 to 1999, so the year is set
 * on its own.
 */
export function dateToTime(date: ISODate): number {
  const [year, month, day] = partsOf(date);
  return new Date(0).setUTCFullYear(year, month - 1, day);
}

/** Whether a value is a date that exists: `2026-02-31` isn't one. */
export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) {
    return false;
  }
  const [year, month, day] = partsOf(value);
  return (
    year >= 1 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth(year, month)
  );
}

/** Whether a value is a month, such as `2026-12`. */
export function isISOMonth(value: unknown): value is ISOMonth {
  return typeof value === 'string' && isISODate(`${value}-01`);
}

/** The month a date is in. */
export const monthOf = (date: ISODate): ISOMonth => date.slice(0, 7);

/** A date kept within the limits there are. */
export function clampDate(
  date: ISODate,
  min?: ISODate,
  max?: ISODate,
): ISODate {
  if (min !== undefined && date < min) return min;
  if (max !== undefined && date > max) return max;
  return date;
}

/** The date `days` days after, or before when negative. */
export function addDays(date: ISODate, days: number): ISODate {
  const moved = new Date(dateToTime(date) + days * DAY);
  const year = moved.getUTCFullYear();
  if (year < 1) return MIN_DATE;
  if (year > 9999) return MAX_DATE;
  return toDate(year, moved.getUTCMonth() + 1, moved.getUTCDate());
}

/**
 * The same day `months` months after, or before when negative: that month's
 * last day when it has no such day (January 31 and a month is February 28).
 */
export function addMonths(date: ISODate, months: number): ISODate {
  const [year, month, day] = partsOf(date);
  const index = year * 12 + month - 1 + months;
  const toYear = Math.floor(index / 12);
  if (toYear < 1) return MIN_DATE;
  if (toYear > 9999) return MAX_DATE;
  const toMonth = (index % 12) + 1;
  return toDate(toYear, toMonth, Math.min(day, daysInMonth(toYear, toMonth)));
}

/** The month `months` months after, or before when negative. */
export const shiftMonth = (month: ISOMonth, months: number): ISOMonth =>
  monthOf(addMonths(`${month}-01`, months));

/** How many months after `from` the month `to` is, or before when negative. */
export function monthsBetween(from: ISOMonth, to: ISOMonth): number {
  const [fromYear, fromMonth] = partsOf(`${from}-01`);
  const [toYear, toMonth] = partsOf(`${to}-01`);
  return (toYear - fromYear) * 12 + toMonth - fromMonth;
}

/** The last day of a month. */
export function lastDayOf(month: ISOMonth): ISODate {
  const [year, index] = partsOf(`${month}-01`);
  return toDate(year, index, daysInMonth(year, index));
}

/** The first day of a date's month. */
export const startOfMonth = (date: ISODate): ISODate => `${monthOf(date)}-01`;

/** The last day of a date's month. */
export const endOfMonth = (date: ISODate): ISODate => lastDayOf(monthOf(date));

/** The day of the week, 0 for Sunday. */
export const weekdayOf = (date: ISODate): number =>
  new Date(dateToTime(date)).getUTCDay();

/** How many days a range has, both ends counted: a day to itself is 1. */
export const daysIn = (start: ISODate, end: ISODate): number =>
  (dateToTime(end) - dateToTime(start)) / DAY + 1;

/**
 * Whether every date from `from`, which is free, to another one is free,
 * either way. It reads day by day and keeps how far it got, so asking for
 * each day of a month reads each date once.
 */
export function freeStretch(
  from: ISODate,
  isTaken: (date: ISODate) => boolean,
): (date: ISODate) => boolean {
  // The last free day known each way, and whether the next one is taken.
  const before = { date: from, isLast: false };
  const after = { date: from, isLast: false };
  return (date) => {
    const isBefore = date < from;
    const end = isBefore ? before : after;
    const isReached = () => (isBefore ? date >= end.date : date <= end.date);
    while (!end.isLast && !isReached()) {
      const next = addDays(end.date, isBefore ? -1 : 1);
      if (isTaken(next)) end.isLast = true;
      else end.date = next;
    }
    return isReached();
  };
}

/** The first day of a date's week, which starts on `weekStart` (0: Sunday). */
export const startOfWeek = (date: ISODate, weekStart: number): ISODate =>
  addDays(date, -((weekdayOf(date) - weekStart + 7) % 7));

/** The days in a month's fixed shape: 6 weeks of 7 days. */
export const MONTH_PLACES = 42;

export interface MonthOptions {
  /** The first day of the week, 0 for Sunday. */
  readonly weekStart: number;
  /** Fills the weeks with the days of the months around. */
  readonly hasAdjacentDays?: boolean;
  /** Keeps 6 weeks, whatever the month needs. */
  readonly hasFixedWeeks?: boolean;
}

/**
 * The date in each of a month's 42 places, week by week, `null` for an
 * empty one. A week the month doesn't reach is empty, unless both options
 * are on.
 */
export function monthDates(
  month: ISOMonth,
  { weekStart, hasAdjacentDays, hasFixedWeeks }: MonthOptions,
): (ISODate | null)[] {
  const first = `${month}-01`;
  const last = lastDayOf(month);
  const before = (weekdayOf(first) - weekStart + 7) % 7;
  const used = before + Number(last.slice(8));
  const end = hasFixedWeeks ? MONTH_PLACES : Math.ceil(used / 7) * 7;
  return Array.from({ length: MONTH_PLACES }, (_, place) => {
    const isInMonth = place >= before && place < used;
    if (!isInMonth && (!hasAdjacentDays || place >= end)) return null;
    const date = addDays(first, place - before);
    // Past the first or the last year, a move stops: there is no such day.
    return isInMonth || monthOf(date) !== month ? date : null;
  });
}

/** Whether a date is one of those that can't be picked. */
export function isUnavailable(
  date: ISODate,
  unavailable: UnavailableDates | undefined,
): boolean {
  if (!unavailable) return false;
  if (typeof unavailable === 'function') return unavailable(date);
  return unavailable.some((matcher) => {
    if (typeof matcher === 'string') return matcher === date;
    if ('weekdays' in matcher)
      return matcher.weekdays.includes(weekdayOf(date));
    return date >= matcher.start && date <= matcher.end;
  });
}

/** Today's date in a time zone, by default the one the code runs in. */
export function todayIn(timeZone?: string): ISODate {
  const parts = new Intl.DateTimeFormat('en-US', {
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    timeZone,
    // Not left to `Intl`, so a test that sets the clock sets today too.
  }).formatToParts(Date.now());
  const read = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  return toDate(read('year'), read('month'), read('day'));
}

/**
 * Where weeks don't start on Monday, by region, for browsers whose
 * `Intl.Locale` has no week data (Firefox): CLDR's `weekData`.
 */
const SATURDAY = 'AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' ');
const SUNDAY =
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW'.split(
    ' ',
  );

/** The first day of the week in a language, 0 for Sunday. */
export function weekStartOf(locale: string): number {
  // Not in TypeScript's library yet: a method in newer browsers, a getter in
  // older ones.
  const tag = new Intl.Locale(locale) as Intl.Locale & {
    getWeekInfo?(): { firstDay: number };
    readonly weekInfo?: { firstDay: number };
  };
  const info = tag.getWeekInfo?.() ?? tag.weekInfo;
  // `Intl` counts from Monday as 1 to Sunday as 7.
  if (info) return info.firstDay % 7;
  const region = tag.region ?? tag.maximize().region ?? '';
  if (region === 'MV') return 5;
  if (SATURDAY.includes(region)) return 6;
  return SUNDAY.includes(region) ? 0 : 1;
}
