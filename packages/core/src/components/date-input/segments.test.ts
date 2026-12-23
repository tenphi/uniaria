/** The segments of a date without a DOM: numbers, digits and pasted text. */

import { describe, expect, it } from 'vitest';

import {
  dateNames,
  dateOf,
  fieldsOf,
  limitsOf,
  numberFrom,
  parseDate,
  stepField,
  withRealDay,
} from './date-model';
import { digitOf, typeDigit } from './segments';
import type { Fields, SegmentType } from './segments';

const TODAY = '2026-12-23';

describe('typing a digit', () => {
  /** The segment's text after each digit, with `!` once it is finished. */
  const type = (segment: SegmentType, digits: string) => {
    let text = '';
    return [...digits].map((digit) => {
      const typed = typeDigit(
        segment,
        text,
        Number(digit),
        limitsOf(segment, {}),
      );
      text = typed.isFinished ? '' : typed.text;
      return typed.text + (typed.isFinished ? '!' : '');
    });
  };

  it('finishes once no more digits fit', () => {
    expect(type('month', '1')).toEqual(['1']);
    expect(type('month', '12')).toEqual(['1', '12!']);
    expect(type('month', '2')).toEqual(['2!']);
    expect(type('month', '04')).toEqual(['0', '04!']);
    expect(type('day', '3')).toEqual(['3']);
    expect(type('day', '4')).toEqual(['4!']);
    expect(type('year', '2026')).toEqual(['2', '20', '202', '2026!']);
  });

  it('starts over with one that does not fit, or with zeros alone', () => {
    expect(type('month', '15')).toEqual(['1', '5!']);
    expect(type('day', '32')).toEqual(['3', '2']);
    expect(type('month', '00')).toEqual(['0', '0']);
    expect(type('year', '00001')).toEqual(['0', '00', '000', '0', '01']);
  });
});

describe('the number typed digits come to', () => {
  it('is the nearest year for one or two digits', () => {
    const year = (text: string, today = TODAY) =>
      numberFrom('year', text, today);
    expect(year('26')).toBe(2026);
    expect(year('84')).toBe(1984);
    expect(year('5')).toBe(2005);
    expect(year('00')).toBe(2000);
    expect(year('75')).toBe(2075);
    // As far both ways: the earlier one.
    expect(year('76')).toBe(1976);
    expect(year('77')).toBe(1977);
    expect(year('02', '2099-01-01')).toBe(2102);
    expect(year('202')).toBe(202);
    expect(year('0026')).toBe(26);
    expect(year('0')).toBe(null);
    expect(year('000')).toBe(null);
  });

  it('is none for a zero alone', () => {
    expect(numberFrom('month', '0', TODAY)).toBe(null);
    expect(numberFrom('day', '07', TODAY)).toBe(7);
  });
});

describe('a day and its month', () => {
  const fields = (year: number | null, month: number | null, day: number) =>
    ({ year, month, day }) satisfies Fields;

  it('goes to the last one, 29 in February without a year', () => {
    expect(limitsOf('day', fields(null, null, 1)).max).toBe(31);
    expect(limitsOf('day', fields(null, 2, 1)).max).toBe(29);
    expect(limitsOf('day', fields(2026, 2, 1)).max).toBe(28);
    expect(limitsOf('day', fields(2026, 4, 1)).max).toBe(30);
  });

  it('is no date past it, until it is moved to the last', () => {
    const february = fields(2026, 2, 31);
    expect(dateOf(february)).toBe(null);
    expect(dateOf(withRealDay(february))).toBe('2026-02-28');
    const real = fieldsOf(TODAY);
    expect(withRealDay(real)).toBe(real);
  });

  it('steps from past it to the end it is at', () => {
    const february = fields(2026, 2, 31);
    expect(stepField(february, 'day', -1, 1)).toBe(28);
    expect(stepField(february, 'day', 1, 1)).toBe(1);
  });

  it('starts within the month it is in', () => {
    const empty = { year: null, month: 2, day: null };
    expect(stepField(empty, 'day', 1, 31)).toBe(29);
  });
});

describe('digits', () => {
  it('are read in every number system there is', () => {
    const systems = Intl.supportedValuesOf('numberingSystem');
    expect(systems.length).toBeGreaterThan(50);
    for (const numberingSystem of systems) {
      const text = new Intl.NumberFormat('en', {
        numberingSystem,
        useGrouping: false,
      }).format(9876543210);
      // Chinese decimals are words, not digits.
      const expected =
        numberingSystem === 'hanidec'
          ? Array(10).fill(null)
          : [9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
      expect([...text].map(digitOf), numberingSystem).toEqual(expected);
    }
  });

  it('are nothing else', () => {
    expect([...'a/²'].map(digitOf)).toEqual([null, null, null]);
  });
});

describe('a pasted text', () => {
  const read = (text: string, locale = 'en-US') => {
    const { types, separators } = dateNames(locale);
    return parseDate(text, types, separators, TODAY);
  };

  it('is an ISO date, with or without a time', () => {
    expect(read('2026-04-05')).toBe('2026-04-05');
    expect(read('2026-04-05T10:30:00Z')).toBe('2026-04-05');
    expect(read('2026-04-31')).toBe(null);
  });

  it("is three numbers in the language's order", () => {
    expect(read('4/5/2026')).toBe('2026-04-05');
    expect(read('4/5/26')).toBe('2026-04-05');
    expect(read('5.4.2026', 'de')).toBe('2026-04-05');
    expect(read('2026. 4. 5.', 'ko')).toBe('2026-04-05');
    expect(read('05.04.2026 г.', 'bg')).toBe('2026-04-05');
    // With its direction marks.
    expect(read('٥\u200f/٤\u200f/٢٠٢٦', 'ar-EG')).toBe('2026-04-05');
    expect(read('2026.4.5')).toBe('2026-04-05');
    // Full-width, slashes too, and mathematical digits.
    expect(read('４／５／２０２６')).toBe('2026-04-05');
    expect(read('𝟒/𝟓/𝟐𝟎𝟐𝟔')).toBe('2026-04-05');
  });

  it('is nothing else', () => {
    for (const text of [
      '',
      '4/5',
      '4/5/6/2026',
      '4/5/202',
      '13/5/2026',
      '04/005/2026',
      '10:20:26',
      'on 4/5/2026',
      '05.04.2026 г.',
    ]) {
      expect(read(text), text).toBe(null);
    }
  });
});

describe('a language', () => {
  it('needs its dates left to right in Hebrew and Persian, not in Arabic', () => {
    const needs = (locale: string) => dateNames(locale).isLtrInRtl;
    expect(['he', 'fa', 'ur'].map(needs)).toEqual([true, true, true]);
    expect(['ar-EG', 'en', 'ja'].map(needs)).toEqual([false, false, false]);
  });

  it('gives separators without marks, and one kind of space', () => {
    expect(dateNames('ar-EG').separators).toEqual(['/', '/', '']);
    expect(dateNames('bg').separators).toEqual(['.', '.', ' г.']);
    expect(dateNames('ko').separators).toEqual(['. ', '. ', '.']);
  });
});
