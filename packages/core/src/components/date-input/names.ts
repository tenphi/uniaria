/**
 * How a language writes a date in segments, from `Intl` (Dates spec,
 * Language): the order of the parts, what stands between them, their names,
 * the digits and the months. Always in the Gregorian calendar, which is the
 * one a value is in: Thai or Persian would else name another year.
 */

import { dateToTime } from '../../collections/dates';
import type { SegmentType } from './segments';
import { LENGTHS, withoutMarks } from './segments';

export interface DateNames {
  /** Which part of the date each place holds. */
  readonly types: readonly SegmentType[];
  /** What the language puts after each place: "/", ". ", or nothing. */
  readonly separators: readonly string[];
  /**
   * The language is written right to left, and its dates left to right: the
   * numbers of 05.04.2026 keep that order in Hebrew. Arabic puts direction
   * marks between them, which turn the order around.
   */
  readonly isLtrInRtl: boolean;
  /** "month" */
  label(type: SegmentType): string;
  /** Typed digits in the language's own. */
  digits(text: string): string;
  /** A finished number: "04", "2026". */
  number(type: SegmentType, value: number): string;
  /** What a screen reader reads for it: "4 – April". */
  spoken(type: SegmentType, value: number): string;
}

const isPart = (type: string): type is SegmentType => type in LENGTHS;

/** Whether a language is written right to left, by its script. */
const isRtlLanguage = (locale: string): boolean =>
  /^(Arab|Hebr|Syrc|Thaa|Nkoo|Adlm|Rohg|Aran)$/.test(
    new Intl.Locale(locale).maximize().script ?? '',
  );

export function dateNames(locale: string): DateNames {
  const formatter = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, {
      ...options,
      calendar: 'gregory',
      timeZone: 'UTC',
    });
  const date = formatter({
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const types: SegmentType[] = [];
  const separators: string[] = [];
  let hasMarks = false;
  for (const { type, value } of date.formatToParts(dateToTime('2026-12-23'))) {
    if (isPart(type)) {
      types.push(type);
      separators.push('');
    } else if (types.length > 0) {
      const text = withoutMarks(value);
      hasMarks ||= text !== value;
      // Engines differ on which space they put, and the server's text has
      // to be the browser's.
      separators[types.length - 1] += text.replace(/\s/g, ' ');
    }
  }

  // The language's digits, the highest first.
  const own = [
    ...new Intl.NumberFormat(locale, {
      numberingSystem: date.resolvedOptions().numberingSystem,
      useGrouping: false,
    }).format(9876543210),
  ];
  const digits = (text: string) =>
    text.replace(/\d/g, (digit) => own[9 - Number(digit)] ?? digit);

  let months: Intl.DateTimeFormat | undefined;
  let fieldNames: Intl.DisplayNames | undefined;
  return {
    types,
    separators,
    isLtrInRtl: !hasMarks && isRtlLanguage(locale),
    digits,
    label: (type) =>
      (fieldNames ??= new Intl.DisplayNames(locale, {
        type: 'dateTimeField',
      })).of(type) ?? type,
    number: (type, value) => digits(String(value).padStart(LENGTHS[type], '0')),
    spoken(type, value) {
      const number = digits(String(value));
      if (type !== 'month') return number;
      const name = (months ??= formatter({ month: 'long' })).format(
        dateToTime(`2026-${String(value).padStart(2, '0')}-01`),
      );
      // Japanese and Chinese name a month by its number.
      return name.includes(number) ? name : `${number} – ${name}`;
    },
  };
}
