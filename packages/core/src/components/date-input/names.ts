/**
 * How a language writes a date or a time in segments, from `Intl` (Dates
 * spec, Language): the order of the parts, what stands between them, their
 * names, the digits, and AM and PM. Always in the Gregorian calendar, which
 * is the one a value is in: Thai or Persian would else name another year.
 */

import type { Fields, HourCycle, SegmentType } from './segments';
import { lengthOf, withoutMarks } from './segments';

export interface SegmentNames {
  /** Which part of the value each place holds. */
  readonly types: readonly SegmentType[];
  /** What the language puts after each place: "/", ". ", or nothing. */
  readonly separators: readonly string[];
  /** 12 hours with AM and PM, or 24. */
  readonly cycle: HourCycle;
  /**
   * The language is written right to left, and its dates left to right: the
   * numbers of 05.04.2026 keep that order in Hebrew. Arabic puts direction
   * marks between them, which turn the order around. A time goes left to
   * right in each of them, and so does a date beside one.
   */
  readonly isLtrInRtl: boolean;
  /** "month" */
  label(type: SegmentType): string;
  /** Typed digits in the language's own. */
  digits(text: string): string;
  /** What a segment shows: "04", "2026", "PM". */
  text(type: SegmentType, value: number): string;
  /** What a screen reader reads for it: "4 – April", "2 PM". */
  spoken(type: SegmentType, value: number, fields: Fields): string;
  /**
   * AM (0) or PM (1) for a word, its beginning, or a letter of its own.
   * `null` for a beginning both words have, `undefined` for another text.
   */
  periodOf(text: string): 0 | 1 | null | undefined;
}

const PART = /^(year|month|day|hour|minute|second|dayPeriod)$/;
const isPart = (type: string): type is SegmentType => PART.test(type);

/** Whether a language is written right to left, by its script. */
const isRtlLanguage = (locale: string): boolean =>
  /^(Arab|Hebr|Syrc|Thaa|Nkoo|Adlm|Rohg|Aran)$/.test(
    new Intl.Locale(locale).maximize().script ?? '',
  );

/** Engines differ on which space they put, and so does the server. */
const withPlainSpaces = (text: string) => text.replace(/\s/g, ' ');

export const isLetter = (char: string): boolean => /^[\p{L}\p{M}]$/u.test(char);

/** A text's letters alone, with their marks, which can tell two words apart. */
const lettersOf = (text: string) =>
  (text.normalize('NFKC').match(/[\p{L}\p{M}]+/gu) ?? [])
    .join('')
    .toLowerCase();

/** Whether a word starts with `text`; half a composed letter counts. */
const startsWith = (word: string, text: string) =>
  word.normalize('NFKD').startsWith(text.normalize('NFKD'));

/**
 * AM or PM after one letter more, where `letters` are those typed just
 * before it. It goes on with their word if there is such a word, as the "μ"
 * in the Greek "πμ" does, and else starts over: "μ" alone is PM.
 */
export function typePeriod(
  letters: string,
  char: string,
  periodOf: SegmentNames['periodOf'],
): { readonly letters: string; readonly period: 0 | 1 | undefined } {
  let next = letters + char;
  let period = periodOf(next);
  if (period === undefined) {
    next = char;
    period = periodOf(char);
  }
  return {
    letters: period === undefined ? '' : next,
    period: period ?? undefined,
  };
}

export function formatterOf(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    calendar: 'gregory',
    timeZone: 'UTC',
  });
}

/** The names for the parts `options` has. */
export function segmentNames(
  locale: string,
  options: Intl.DateTimeFormatOptions,
  hourCycle?: HourCycle,
): SegmentNames {
  const hasTime = options.hour !== undefined;
  let cycle: HourCycle = 24;
  if (hasTime) {
    // Asked with an hour alone: `Intl` says no cycle without one.
    const own = /h1[12]/.test(
      formatterOf(locale, { hour: 'numeric' }).resolvedOptions().hourCycle ??
        '',
    );
    cycle = hourCycle ?? (own ? 12 : 24);
  }
  const pattern = formatterOf(
    locale,
    hasTime ? { ...options, hourCycle: cycle === 12 ? 'h12' : 'h23' } : options,
  );

  const types: SegmentType[] = [];
  const separators: string[] = [];
  let hasMarks = false;
  for (const { type, value } of pattern.formatToParts(
    Date.UTC(2026, 11, 23, 14, 30),
  )) {
    if (isPart(type)) {
      types.push(type);
      separators.push('');
    } else if (types.length > 0) {
      const text = withoutMarks(value);
      hasMarks ||= text !== value;
      separators[types.length - 1] += withPlainSpaces(text);
    }
  }

  // The language's digits, the highest first.
  const own = [
    ...new Intl.NumberFormat(locale, {
      numberingSystem: pattern.resolvedOptions().numberingSystem,
      useGrouping: false,
    }).format(9876543210),
  ];
  const digits = (text: string) =>
    text.replace(/\d/g, (digit) => own[9 - Number(digit)] ?? digit);

  let hours: Intl.DateTimeFormat | undefined;
  const hourParts = (hour: number) =>
    (hours ??= formatterOf(locale, {
      hour: 'numeric',
      hourCycle: 'h12',
    })).formatToParts(Date.UTC(2026, 0, 1, hour));
  const periodName = (hour: number) =>
    hourParts(hour).find(({ type }) => type === 'dayPeriod')?.value ??
    (hour < 12 ? 'AM' : 'PM');
  let periods: readonly [string, string] | undefined;
  const periodNames = () =>
    (periods ??= [
      withPlainSpaces(periodName(9)),
      withPlainSpaces(periodName(14)),
    ]);

  let fieldNames: Intl.DisplayNames | undefined;
  return {
    types,
    separators,
    cycle,
    isLtrInRtl: (hasTime || !hasMarks) && isRtlLanguage(locale),
    digits,
    label: (type) =>
      (fieldNames ??= new Intl.DisplayNames(locale, {
        type: 'dateTimeField',
      })).of(type) ?? type,
    text: (type, value) =>
      type === 'dayPeriod'
        ? periodNames()[value]!
        : digits(String(value).padStart(lengthOf(type), '0')),
    spoken(type, value, { dayPeriod }) {
      if (type === 'dayPeriod') return periodNames()[value]!;
      if (type !== 'hour' || cycle === 24 || typeof dayPeriod !== 'number') {
        return digits(String(value));
      }
      return withPlainSpaces(
        withoutMarks(
          hourParts((value % 12) + dayPeriod * 12)
            .map((part) => part.value)
            .join(''),
        ),
      );
    },
    periodOf(text) {
      const typed = lettersOf(text);
      if (typed === '') return undefined;
      const [am, pm] = periodNames().map(lettersOf) as [string, string];
      // The language's words come first: AM starts with "p" in Albanian.
      if (typed === am) return 0;
      if (typed === pm) return 1;
      const isAm = startsWith(am, typed);
      const isPm = startsWith(pm, typed);
      if (isAm !== isPm) return isAm ? 0 : 1;
      if (typed === 'a' || typed === 'am') return 0;
      if (typed === 'p' || typed === 'pm') return 1;
      if (isAm) return null;
      // A letter from inside a word: the first the two don't share.
      const [own, other] = [[...am], [...pm]];
      const index = own.findIndex((letter, place) => letter !== other[place]);
      if (typed === own[index]) return 0;
      return typed === other[index] ? 1 : undefined;
    },
  };
}
