/** The segments of a time without a DOM: hours, AM and PM, and pasted text. */

import { describe, expect, it } from 'vitest';

import { dateModel } from '../date-input/date-model';
import type { Fields, Granularity, HourCycle } from '../date-input/segments';
import { isLetter, typePeriod } from '../date-input/names';
import {
  isTime,
  recast,
  stepTime,
  takeTime,
  timeFieldsOf,
  timeModel,
} from './time-model';

const namesOf = (
  locale: string,
  granularity: Granularity = 'minute',
  hourCycle?: HourCycle,
) => timeModel.names(locale, granularity, hourCycle);

describe('a time', () => {
  it('is hours and minutes, with seconds or without', () => {
    for (const text of ['00:00', '23:59', '14:30:05']) {
      expect(isTime(text), text).toBe(true);
    }
    for (const text of ['24:00', '9:30', '12:60', '12:00:60', '12', '12:00Z']) {
      expect(isTime(text), text).toBe(false);
    }
  });

  it('comes back from its segments, in 12 hours and in 24', () => {
    for (const cycle of [12, 24] as const) {
      const names = namesOf('en-US', 'minute', cycle);
      for (let hour = 0; hour < 24; hour++) {
        const time = `${String(hour).padStart(2, '0')}:05`;
        expect(timeModel.valueOf(timeFieldsOf(time, cycle), names)).toBe(time);
      }
    }
  });

  it('has the seconds the segments show', () => {
    const fields = timeFieldsOf('14:30:15', 12);
    expect(timeModel.valueOf(fields, namesOf('en-US'))).toBe('14:30');
    const names = namesOf('en-US', 'second');
    expect(timeModel.valueOf(fields, names)).toBe('14:30:15');
    expect(timeModel.valueOf(timeFieldsOf('14:30', 12), names)).toBe(
      '14:30:00',
    );
  });

  it('is none with an empty segment, AM and PM too', () => {
    const names = namesOf('en-US');
    expect(timeModel.valueOf({ hour: 2, minute: 30 }, names)).toBe(null);
    expect(timeModel.valueOf({ hour: 2, dayPeriod: 1 }, names)).toBe(null);
  });

  it('keeps its hour when the cycle changes, and half of one its number', () => {
    const noon = timeFieldsOf('12:30', 24);
    expect(recast(noon, 24, 12)).toMatchObject({ hour: 12, dayPeriod: 1 });
    expect(recast(recast(noon, 24, 12), 12, 24)).toMatchObject({ hour: 12 });
    expect(recast({ hour: 3 }, 12, 24)).toEqual({ hour: 3 });
  });
});

describe('typed and stepped hours', () => {
  it('say AM or PM where 12 hours have no such number', () => {
    const take = (text: string, fields: Fields = {}) =>
      takeTime(fields, 'hour', text, 12);
    expect(take('13')).toEqual({ hour: 1, dayPeriod: 1 });
    expect(take('00', { dayPeriod: 1 })).toEqual({ hour: 12, dayPeriod: 0 });
    expect(take('12', { dayPeriod: 0 })).toEqual({ hour: 12, dayPeriod: 0 });
    expect(takeTime({}, 'hour', '00', 24)).toEqual({ hour: 0 });
  });

  it('go through the whole day, and never touch the minutes', () => {
    let fields = timeFieldsOf('00:59', 12);
    const seen: string[] = [];
    for (let count = 0; count < 24; count++) {
      fields = stepTime(fields, 'hour', 1, 12);
      seen.push(timeModel.valueOf(fields, namesOf('en-US'))!);
    }
    expect(new Set(seen).size).toBe(24);
    expect(seen.at(-1)).toBe('00:59');
    expect(stepTime(fields, 'minute', 1, 12)).toMatchObject({
      hour: 12,
      minute: 0,
      dayPeriod: 0,
    });
  });
});

describe('a pasted time', () => {
  const read = (text: string, locale = 'en-US', cycle?: HourCycle) => {
    const names = namesOf(locale, 'second', cycle);
    const fields = timeModel.parse(text, names);
    return fields && (timeModel.valueOf(fields, names) ?? 'partial');
  };

  it('is one of 24 hours, or has AM or PM in any form', () => {
    expect(read('14:30')).toBe('14:30:00');
    expect(read('02:30')).toBe('02:30:00');
    expect(read('0:30')).toBe('00:30:00');
    expect(read('2:30:15 PM')).toBe('14:30:15');
    expect(read('2:30 p.m.')).toBe('14:30:00');
    expect(read('12:00 am')).toBe('00:00:00');
    expect(read('2:30 pm', 'de')).toBe('14:30:00');
    expect(read('２：３０ ＰＭ')).toBe('14:30:00');
  });

  it('is as the language writes it', () => {
    expect(read('9.05', 'fi')).toBe('09:05:00');
    expect(read('14 h 05', 'fr-CA')).toBe('14:05:00');
    expect(read('午後2:30', 'ja', 12)).toBe('14:30:00');
    expect(read('2:30 μ.μ.', 'el')).toBe('14:30:00');
    expect(read('٢:٣٠ م', 'ar-EG')).toBe('14:30:00');
    // Its two words differ only in a mark.
    expect(read('2:30 ප.ව.', 'si')).toBe('14:30:00');
    expect(read('2:30 පෙ.ව.', 'si')).toBe('02:30:00');
  });

  it('is partial with 12 hours and neither AM nor PM', () => {
    expect(read('2:30')).toBe('partial');
    expect(read('2:30', 'de')).toBe('02:30:00');
  });

  it('is nothing else', () => {
    for (const text of ['', '14', '1430', '2:3', '2:30 xm', '14 h 05', '-2:30'])
      expect(read(text), text).toBe(null);
  });
});

describe('a pasted date with a time', () => {
  const read = (text: string, locale = 'en-US', cycle?: HourCycle) => {
    const names = dateModel.names(locale, 'minute', cycle);
    const fields = dateModel.parse(text, names);
    return fields && (dateModel.valueOf(fields, names) ?? 'partial');
  };

  it('is what a copy gives, in any language', () => {
    for (const cycle of [undefined, 12, 24] as const) {
      for (const locale of [
        'en-US',
        'de',
        'ko',
        'ja',
        'vi',
        'fi',
        'bg',
        'fr-CA',
        'fa',
        'he',
        'ar-EG',
      ]) {
        const names = dateModel.names(locale, 'minute', cycle);
        const fields = dateModel.fieldsOf('2026-04-05T14:09', names.cycle);
        const text = names.types
          .map((type, place) => {
            return names.text(type, fields[type]!) + names.separators[place];
          })
          .join('');
        expect(read(text, locale, cycle), `${locale}: ${text}`).toBe(
          '2026-04-05T14:09',
        );
      }
    }
  });

  it('is an ISO one, without its zone', () => {
    expect(read('2026-04-05T14:09')).toBe('2026-04-05T14:09');
    expect(read('2026-04-05 14:09:30.123+02:00')).toBe('2026-04-05T14:09');
    expect(read('2026-04-05T24:09')).toBe(null);
    expect(read('2026-04-31T14:09')).toBe(null);
  });

  it('may lack the time, and nothing else', () => {
    expect(read('4/5/2026')).toBe('partial');
    expect(read('14:09')).toBe(null);
    expect(read('4/5/2026 at 14:09')).toBe(null);
  });
});

/** Every language the runtime has words for AM and PM in. */
const LANGUAGES = Intl.DateTimeFormat.supportedLocalesOf(
  'af am ar as az be bg bn bo br bs ca ccp ce cs cy da de dz ee el en es et eu fa ff fi fil fo fr fur fy ga gd gl gu ha he hi hr hu hy ia id ig is it ja jv ka kk km kn ko ks ku ky lb ln lo lt lv mai mg mi mk ml mn mni mr ms mt my ne nl no om or pa pl ps pt qu rm ro ru sa sd se si sk sl so sq sr su sv sw ta te tg th ti tk to tr tt ug uk ur uz vi wo xh yi yo zh zh-Hant zu'.split(
    ' ',
  ),
);

describe('AM and PM', () => {
  it('are the letters A and P, and the first the words of a language differ in', () => {
    const read = (locale: string, ...letters: string[]) =>
      letters.map((each) => namesOf(locale, 'minute', 12).periodOf(each));
    expect(read('en-US', 'a', 'P', 'm', 'x')).toEqual([
      0,
      1,
      undefined,
      undefined,
    ]);
    expect(read('ko', '전', '후', '오', 'a')).toEqual([0, 1, null, 0]);
    expect(read('ja', '前', '後', '午')).toEqual([0, 1, null]);
    expect(read('el', 'π', 'μ')).toEqual([0, 1]);
    // Both start with "p" in Lithuanian: P is PM until the next letter.
    expect(read('lt', 'r', 'o', 'p', 'pr', 'po')).toEqual([0, 1, 1, 0, 1]);
    // In Albanian only AM does.
    expect(read('sq', 'p', 'm', 'a')).toEqual([0, 1, 0]);
  });

  it("are a language's own words, typed letter by letter", () => {
    expect(LANGUAGES.length).toBeGreaterThan(80);
    const wrong: string[] = [];
    for (const locale of LANGUAGES) {
      const { text, periodOf } = namesOf(locale, 'minute', 12);
      for (const period of [0, 1] as const) {
        const word = text('dayPeriod', period);
        // The same word for both, or none in letters, can't be told apart.
        if (text('dayPeriod', 0) === text('dayPeriod', 1)) continue;
        if (!/\p{L}/u.test(word)) continue;
        // After the other one, whose letters are still remembered.
        let letters = '';
        let typed: 0 | 1 | undefined;
        for (const char of text('dayPeriod', period === 0 ? 1 : 0) + word) {
          if (!isLetter(char)) continue;
          const next = typePeriod(letters, char, periodOf);
          ({ letters } = next);
          typed = next.period ?? typed;
        }
        if (typed !== period) wrong.push(`${locale}: ${word}`);
        if (periodOf(word) !== period) wrong.push(`${locale}: ${word}, whole`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('are read with the hour, in the language', () => {
    const spoken = (locale: string, cycle?: HourCycle) => {
      const names = namesOf(locale, 'minute', cycle);
      const fields = timeFieldsOf('14:30', names.cycle);
      return names.spoken('hour', fields.hour!, fields);
    };
    expect(spoken('en-US')).toBe('2 PM');
    expect(spoken('en-GB')).toBe('14');
    expect(spoken('ja', 12)).toBe('午後2時');
    const names = namesOf('en-US');
    expect(names.spoken('hour', 2, { hour: 2 })).toBe('2');
  });
});

describe('limits', () => {
  it('compare however they are written', () => {
    expect(timeModel.outside('17:00', undefined, '17:00:00')).toBe(null);
    expect(timeModel.outside('17:00:00', '17:00', undefined)).toBe(null);
    expect(timeModel.outside('16:59:59', '17:00', undefined)).toBe(
      'rangeUnderflow',
    );
    expect(timeModel.outside('23:00', '22:00', '06:00')).toBe(null);
    expect(timeModel.outside('12:00', '22:00', '06:00')).toBe('rangeUnderflow');
  });
});
