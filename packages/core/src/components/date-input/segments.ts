/**
 * What segments hold and how digits fill them, for a date and for a time
 * (DateField spec; settled details under its Value and Keyboard). Pure
 * functions on plain data. What is a date's is in `./date-model.ts`, and a
 * time's in `../time-input/time-model.ts`, so a page with only a TimeField
 * carries no date math. `./names.ts` has the order, the digits and the names.
 *
 * Modelled on UI SDK's `date-input-model.ts`.
 */

import type { SegmentNames } from './names';

/** The smallest part of a value. */
export type Granularity = 'day' | 'minute' | 'second';

/** Which part of the value a segment holds. */
export type SegmentType =
  'year' | 'month' | 'day' | 'hour' | 'minute' | 'second' | 'dayPeriod';

/**
 * The number each segment holds, none for an empty one. With 12 hours, the
 * hour is the one shown, 1 to 12, and AM is 0 and PM 1.
 */
export type Fields = Readonly<Partial<Record<SegmentType, number | null>>>;

export const EMPTY_FIELDS: Fields = {};

export type HourCycle = 12 | 24;

export interface Limits {
  readonly min: number;
  readonly max: number;
}

export type RangeProblem = 'rangeUnderflow' | 'rangeOverflow';

/** What a control asks about the values it edits: a date's, or a time's. */
export interface SegmentModel {
  /** How a language writes it. */
  names(
    locale: string,
    granularity: Granularity,
    hourCycle: HourCycle | undefined,
  ): SegmentNames;
  /** Whether text is such a value. A limit may name a day alone. */
  isValue(text: string, granularity: Granularity, isLimit?: boolean): boolean;
  /** The segments of a value. */
  fieldsOf(value: string, cycle: HourCycle): Fields;
  /** The value the segments make; `null` when they don't make one. */
  valueOf(fields: Fields, names: SegmentNames): string | null;
  /** The lowest and highest a segment goes to. */
  limitsOf(type: SegmentType, fields: Fields, cycle: HourCycle): Limits;
  /** What Page Up and Page Down add. */
  pageOf(type: SegmentType): number;
  /** The segments with typed digits taken, once no more follow. */
  take(
    fields: Fields,
    type: SegmentType,
    text: string,
    cycle: HourCycle,
  ): Fields;
  /** The segments with one moved by `delta`. The limits say where an empty one starts. */
  step(
    fields: Fields,
    type: SegmentType,
    delta: number,
    cycle: HourCycle,
    min: string | undefined,
    max: string | undefined,
    today?: string,
  ): Fields;
  /** The segments of 12 hours as those of 24, or the other way. */
  recast(fields: Fields, from: HourCycle, to: HourCycle): Fields;
  /** The segments once focus leaves: a day its month has. */
  settle(fields: Fields): Fields;
  /** The segments a pasted text fills; `null` for another text. */
  parse(text: string, names: SegmentNames): Fields | null;
  /** The limit a value is outside of. */
  outside(
    value: string,
    min: string | undefined,
    max: string | undefined,
  ): RangeProblem | null;
}

export const isWhole = (
  fields: Fields,
  types: readonly SegmentType[],
): boolean => types.every((type) => typeof fields[type] === 'number');

/** How many digits a segment has when it is finished. */
export const lengthOf = (type: SegmentType): number =>
  type === 'year' ? 4 : 2;

/** One digit more in a segment whose typed digits are `text`. */
export function typeDigit(
  type: SegmentType,
  text: string,
  digit: number,
  { min, max }: Limits,
): { readonly text: string; readonly isFinished: boolean } {
  const length = lengthOf(type);
  let next = `${text}${digit}`;
  // One that doesn't fit starts over, and so do zeros alone where zero is
  // nothing: no month is 00.
  if (
    next.length > length ||
    Number(next) > max ||
    (min > 0 && next.length === length && Number(next) === 0)
  ) {
    next = String(digit);
  }
  return {
    text: next,
    isFinished: next.length === length || Number(next) * 10 > max,
  };
}

/** A number moved by `delta`, round at the ends. */
export function goRound(
  value: number,
  delta: number,
  { min, max }: Limits,
): number {
  // One past the end goes to the end it is past.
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

/** A pasted text with plain digits and letters, whatever their form. */
export function plainText(text: string): string {
  let plain = '';
  for (const char of withoutMarks(text.normalize('NFKC')))
    plain += digitOf(char) ?? char;
  return plain.trim();
}

/** The words a language puts between the numbers: "г", "klo". */
export const wordsOf = (separators: readonly string[]): string[] =>
  separators.flatMap((each) => each.match(/\p{L}+/gu) ?? []);
