/**
 * Every text a calendar writes, from `Intl` in one language (Dates spec,
 * Language): the month, a day's full name, its number, the weekdays and a
 * week's short name. Dates are formatted in UTC, where they were made, and
 * always in the Gregorian calendar, which is the one the grid shows: Thai or
 * Persian would else name another year.
 */

import { addDays, dateToTime } from '../../collections/dates';
import type { ISODate, ISOMonth } from '../../collections/dates';

export type WeekdayFormat = 'narrow' | 'short' | 'long';

export interface CalendarNames {
  /** "December 2026" */
  month(month: ISOMonth): string;
  /** "Wednesday, December 23, 2026" */
  day(date: ISODate): string;
  /** "23" */
  number(date: ISODate): string;
  /** "Wed": a column's, from the first day of the week. */
  weekday(day: number, format: WeekdayFormat): string;
  /** "20 – 26", or "31" for one day. */
  week(first: ISODate, last: ISODate): string;
}

/** A Sunday, from which the weekdays are counted. */
const SUNDAY: ISODate = '2026-11-01';

export function calendarNames(locale: string): CalendarNames {
  const formatter = (options: Intl.DateTimeFormatOptions) => {
    // Made with the first text that needs it: most pages show one format.
    let made: Intl.DateTimeFormat | undefined;
    return () =>
      (made ??= new Intl.DateTimeFormat(locale, {
        ...options,
        calendar: 'gregory',
        timeZone: 'UTC',
      }));
  };
  const month = formatter({ month: 'long', year: 'numeric' });
  const day = formatter({
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const numeric = formatter({ day: 'numeric' });
  const weekdays = {
    narrow: formatter({ weekday: 'narrow' }),
    short: formatter({ weekday: 'short' }),
    long: formatter({ weekday: 'long' }),
  };
  // Japanese writes "23日": the cell shows the number alone.
  const number = (date: ISODate) =>
    numeric()
      .formatToParts(dateToTime(date))
      .find((part) => part.type === 'day')?.value ?? '';
  return {
    month: (value) => month().format(dateToTime(`${value}-01`)),
    day: (date) => day().format(dateToTime(date)),
    number,
    weekday: (value, format) =>
      (weekdays[format] ?? weekdays.short)().format(
        dateToTime(addDays(SUNDAY, value)),
      ),
    week: (first, last) =>
      first === last ? number(first) : `${number(first)} – ${number(last)}`,
  };
}
