import { describe, expect, it } from 'vitest';

import {
  addDays,
  addMonths,
  clampDate,
  dateToTime,
  daysIn,
  freeStretch,
  monthsBetween,
  endOfMonth,
  isISODate,
  isISOMonth,
  isUnavailable,
  lastDayOf,
  monthDates,
  monthOf,
  shiftMonth,
  startOfMonth,
  startOfWeek,
  todayIn,
  weekdayOf,
  weekStartOf,
} from './dates';

const MONTHS = Array.from({ length: 48 }, (_, index) =>
  shiftMonth('2024-01', index),
);

describe('reading', () => {
  it('takes dates that exist', () => {
    for (const date of ['2026-12-23', '0001-01-01', '9999-12-31']) {
      expect(isISODate(date), date).toBe(true);
    }
  });

  it('refuses the rest', () => {
    for (const value of [
      '2026-02-31',
      '2026-13-01',
      '2026-00-10',
      '2026-04-31',
      '2026-01-00',
      '0000-01-01',
      '2026-1-1',
      '2026-12-23T10:00',
      ' 2026-12-23',
      '',
      null,
      undefined,
      20261223,
      new Date(),
    ]) {
      expect(isISODate(value), String(value)).toBe(false);
    }
  });

  it('knows leap years, and those of centuries', () => {
    expect(isISODate('2024-02-29')).toBe(true);
    expect(isISODate('2000-02-29')).toBe(true);
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('1900-02-29')).toBe(false);
    expect(isISODate('2100-02-29')).toBe(false);
  });

  it('reads months', () => {
    expect(isISOMonth('2026-12')).toBe(true);
    expect(isISOMonth('2026-13')).toBe(false);
    expect(isISOMonth('2026-12-23')).toBe(false);
    expect(isISOMonth(undefined)).toBe(false);
    expect(monthOf('2026-12-23')).toBe('2026-12');
  });

  it('gives a time for the first years as they are, not in the 1900s', () => {
    expect(new Date(dateToTime('0099-03-01')).getUTCFullYear()).toBe(99);
    expect(dateToTime('1970-01-02')).toBe(86_400_000);
  });
});

describe('moving', () => {
  it('by days, over the ends of months, years and February', () => {
    expect(addDays('2026-12-23', 1)).toBe('2026-12-24');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2026-04-30', 1)).toBe('2026-05-01');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2026-01-01', 365)).toBe('2027-01-01');
  });

  it('by months, to the last day where the month is shorter', () => {
    expect(addMonths('2026-12-23', 1)).toBe('2027-01-23');
    expect(addMonths('2027-01-31', -2)).toBe('2026-11-30');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28');
    expect(addMonths('2024-02-29', 48)).toBe('2028-02-29');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -13)).toBe('2024-12');
  });

  it('stops at the first and the last year', () => {
    expect(addDays('0001-01-01', -1)).toBe('0001-01-01');
    expect(addDays('9999-12-31', 1)).toBe('9999-12-31');
    expect(addMonths('0001-01-15', -1)).toBe('0001-01-01');
    expect(addMonths('9999-12-15', 1)).toBe('9999-12-31');
  });

  it('keeps a date within the limits there are', () => {
    expect(clampDate('2026-12-23')).toBe('2026-12-23');
    expect(clampDate('2026-12-23', '2026-12-25')).toBe('2026-12-25');
    expect(clampDate('2026-12-23', undefined, '2026-12-20')).toBe('2026-12-20');
    expect(clampDate('2026-12-23', '2026-12-01', '2026-12-31')).toBe(
      '2026-12-23',
    );
  });
});

describe('weeks and months', () => {
  it('knows the day of the week', () => {
    expect(weekdayOf('2026-12-23')).toBe(3);
    expect(weekdayOf('2026-12-27')).toBe(0);
    expect(weekdayOf('1969-12-31')).toBe(3);
  });

  it('starts a week on any day', () => {
    expect(startOfWeek('2026-12-23', 0)).toBe('2026-12-20');
    expect(startOfWeek('2026-12-23', 1)).toBe('2026-12-21');
    expect(startOfWeek('2026-12-23', 3)).toBe('2026-12-23');
    expect(startOfWeek('2026-12-23', 6)).toBe('2026-12-19');
    expect(startOfWeek('2027-01-01', 0)).toBe('2026-12-27');
  });

  it('knows how a month ends', () => {
    expect(lastDayOf('2026-12')).toBe('2026-12-31');
    expect(lastDayOf('2026-02')).toBe('2026-02-28');
    expect(lastDayOf('2024-02')).toBe('2024-02-29');
    expect(lastDayOf('2026-04')).toBe('2026-04-30');
  });

  it('puts a month in 42 places, each day under its weekday', () => {
    const dates = monthDates('2026-12', { weekStart: 0 });
    expect(dates).toHaveLength(42);
    // December 1, 2026 is a Tuesday.
    expect(dates.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(dates.indexOf('2026-12-31')).toBe(32);
    expect(dates.slice(33).every((date) => date === null)).toBe(true);
    for (const month of MONTHS) {
      for (const weekStart of [0, 1, 5, 6]) {
        const places = monthDates(month, { weekStart });
        const days = places.filter((date) => date !== null);
        expect(days[0]).toBe(`${month}-01`);
        expect(days.at(-1)).toBe(lastDayOf(month));
        expect(days).toHaveLength(Number(lastDayOf(month).slice(8)));
        places.forEach((date, place) => {
          if (date !== null) {
            expect(weekdayOf(date)).toBe((weekStart + place) % 7);
          }
        });
      }
    }
  });

  it('fills the weeks with the days around, and 6 weeks on request', () => {
    const around = monthDates('2026-12', {
      weekStart: 0,
      hasAdjacentDays: true,
    });
    expect(around[0]).toBe('2026-11-29');
    expect(around[34]).toBe('2027-01-02');
    expect(around[35]).toBe(null);
    const fixed = monthDates('2026-12', {
      weekStart: 0,
      hasAdjacentDays: true,
      hasFixedWeeks: true,
    });
    expect(fixed[41]).toBe('2027-01-09');
    // February 2026 starts on a Sunday and needs exactly 4 weeks.
    const four = monthDates('2026-02', { weekStart: 0, hasAdjacentDays: true });
    expect(four[27]).toBe('2026-02-28');
    expect(four[28]).toBe(null);
  });

  it('leaves out days before the first year and after the last', () => {
    const options = {
      weekStart: 0,
      hasAdjacentDays: true,
      hasFixedWeeks: true,
    };
    const first = monthDates('0001-01', options);
    expect(first.filter((date) => date === '0001-01-01')).toHaveLength(1);
    const last = monthDates('9999-12', options);
    expect(last.filter((date) => date === '9999-12-31')).toHaveLength(1);
    expect(last[41]).toBe(null);
  });
});

describe('ranges', () => {
  it('counts both ends, over a leap day and the end of a year', () => {
    expect(daysIn('2026-12-23', '2026-12-23')).toBe(1);
    expect(daysIn('2028-02-28', '2028-03-01')).toBe(3);
    expect(daysIn('2026-12-31', '2027-01-01')).toBe(2);
    // Clocks change in between, which a date knows nothing of.
    expect(daysIn('2026-03-01', '2026-03-31')).toBe(31);
  });

  it('counts months either way', () => {
    expect(monthsBetween('2026-12', '2027-01')).toBe(1);
    expect(monthsBetween('2027-01', '2025-11')).toBe(-14);
    expect(monthsBetween('2026-12', '2026-12')).toBe(0);
  });

  it('reaches as far as every day is free, and reads each date once', () => {
    const read: string[] = [];
    const reaches = freeStretch('2026-12-14', (date) => {
      read.push(date);
      return date === '2026-12-10' || date === '2026-12-18';
    });
    expect(reaches('2026-12-14')).toBe(true);
    expect(read).toEqual([]);
    expect(reaches('2026-12-17')).toBe(true);
    expect(reaches('2026-12-18')).toBe(false);
    expect(reaches('2027-06-01')).toBe(false);
    expect(reaches('2026-12-11')).toBe(true);
    expect(reaches('2026-12-10')).toBe(false);
    expect(reaches('2026-12-01')).toBe(false);
    expect(reaches('2026-12-16')).toBe(true);
    expect(new Set(read).size).toBe(read.length);
    expect(read).toHaveLength(8);
  });

  it('stops at the last year there is', () => {
    const reaches = freeStretch('9999-12-30', () => false);
    expect(reaches('9999-12-31')).toBe(true);
  });
});

describe('unavailable dates', () => {
  it('matches dates, spans with both ends, and weekdays', () => {
    const matchers = [
      '2026-12-25',
      { start: '2026-12-29', end: '2027-01-02' },
      { weekdays: [0] },
    ];
    expect(isUnavailable('2026-12-25', matchers)).toBe(true);
    expect(isUnavailable('2026-12-24', matchers)).toBe(false);
    expect(isUnavailable('2026-12-28', matchers)).toBe(false);
    expect(isUnavailable('2026-12-29', matchers)).toBe(true);
    expect(isUnavailable('2027-01-02', matchers)).toBe(true);
    expect(isUnavailable('2026-12-27', matchers)).toBe(true);
    expect(isUnavailable('2026-12-25', undefined)).toBe(false);
  });

  it('asks a function', () => {
    const isLast = (date: string) => date.endsWith('31');
    expect(isUnavailable('2026-12-31', isLast)).toBe(true);
    expect(isUnavailable('2026-12-30', isLast)).toBe(false);
  });
});

describe('the clock and the language', () => {
  it('says which day it is in a time zone', () => {
    expect(isISODate(todayIn())).toBe(true);
    // The two are 25 hours apart, so never on the same day.
    expect(todayIn('Pacific/Kiritimati')).not.toBe(todayIn('Pacific/Midway'));
  });

  it('starts weeks as the region does', () => {
    expect(weekStartOf('en-US')).toBe(0);
    expect(weekStartOf('en')).toBe(0);
    expect(weekStartOf('de')).toBe(1);
    expect(weekStartOf('en-GB')).toBe(1);
    expect(weekStartOf('ar-EG')).toBe(6);
    expect(weekStartOf('dv-MV')).toBe(5);
  });

  it('knows the regions without week data, as Firefox', () => {
    const { prototype } = Intl.Locale as unknown as {
      prototype: Record<string, unknown>;
    };
    const held = Object.getOwnPropertyDescriptors(prototype);
    const tags = 'en-US en de en-GB ar-EG dv-MV ar-AE pt-BR ja fr-CA'.split(
      ' ',
    );
    const expected = tags.map(weekStartOf);
    try {
      delete prototype.getWeekInfo;
      delete prototype.weekInfo;
      expect(tags.map(weekStartOf)).toEqual(expected);
    } finally {
      for (const name of ['getWeekInfo', 'weekInfo']) {
        if (held[name]) Object.defineProperty(prototype, name, held[name]);
      }
    }
  });
});

describe("a month's ends", () => {
  it('are its first and last day, from any day in it', () => {
    for (const date of ['2024-02-01', '2024-02-15', '2024-02-29']) {
      expect(startOfMonth(date), date).toBe('2024-02-01');
      expect(endOfMonth(date), date).toBe('2024-02-29');
    }
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28');
    expect(endOfMonth('9999-12-01')).toBe('9999-12-31');
  });
});
