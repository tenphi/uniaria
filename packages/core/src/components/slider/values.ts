/*
 * Portions adapted from UI SDK (packages/core/src/components/slider/slider-values.ts,
 * packages/core/src/foundation/number/format.ts):
 * Copyright 2026 Vercel, Inc.
 * Portions adapted from React Spectrum (react-stately slider/useSliderState.ts):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Slider's arithmetic (`./spec.md`, Props and Keyboard), DOM-free: a value
 * kept on the step and between the bounds, an array of any length kept
 * sorted with its neighbours the gap apart, each thumb's own bounds (its
 * neighbours), the thumb a press or a first move picks, where a key takes a
 * thumb, and the value text's decimals. Values sit on `min + n × step`, as
 * React Aria's and UI SDK's.
 */

import { decimalsOf } from '../../dom/decimals';
import {
  addDecimal,
  clamp,
  roundToStepPrecision,
  snapToStep,
} from '../number-input/number';

/**
 * A number for one thumb, or an array with one entry per thumb: a pair for
 * a range, or more (owner, 2026-12-08, #362).
 */
export type SliderValue = number | readonly number[];

/** A list as long as `V`, with any numbers. */
type NumbersLike<V extends readonly number[]> = { [K in keyof V]: number };

/**
 * The value a slider given `V` reports, so what your state holds: a number,
 * or a list like `V` with any numbers.
 */
export type SliderValueOf<V extends SliderValue> = V extends readonly number[]
  ? NumbersLike<V>
  : number;

/** The bounds, the step and the gap neighbouring thumbs keep, in values. */
export interface SliderRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** `minStepsBetweenThumbs` steps, as a value. */
  readonly gap: number;
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** The props' bounds and step, made usable: a step above 0, max ≥ min. */
export function rangeOf(
  minValue: unknown,
  maxValue: unknown,
  step: unknown,
  minStepsBetweenThumbs: unknown,
): SliderRange {
  const min = finite(minValue, 0);
  const max = Math.max(finite(maxValue, 100), min);
  const size = finite(step, 1) > 0 ? finite(step, 1) : 1;
  const steps = Math.max(0, Math.round(finite(minStepsBetweenThumbs, 0)));
  return {
    min,
    max,
    step: size,
    gap: roundToStepPrecision(steps * size, size),
  };
}

/** The highest value on the step: `max`, or the last step below it. */
export function lastStep(range: SliderRange): number {
  return snapToStep(range.max, range.min, range.max, range.step);
}

/** A value on the step, between the bounds. */
export function snapped(value: number, range: SliderRange): number {
  return snapToStep(
    clamp(value, range.min, range.max),
    range.min,
    range.max,
    range.step,
  );
}

/** Whether a raw value is an array, which is reported as one. */
export function isArrayValue(raw: unknown): boolean {
  return Array.isArray(raw);
}

const numberOf = (raw: unknown): number | undefined => {
  const value = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
};

/**
 * The values a raw value keeps, one per thumb: on the step, between the
 * bounds, an array sorted with neighbours at least the gap apart where the
 * range has room. An entry that is no number takes the one before it.
 * Without a value, or with an empty array, one thumb at the minimum
 * (Resolved questions 7).
 */
export function valuesOf(raw: unknown, range: SliderRange): number[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [snapped(numberOf(raw) ?? range.min, range)];
  }
  let previous = range.min;
  const values = raw
    .map((entry) => {
      previous = snapped(numberOf(entry) ?? previous, range);
      return previous;
    })
    .sort((a, b) => a - b);
  // Up, then down, as a pair's ends always were: the top gives way first,
  // then each thumb below it, and the minimum wins where there is no room.
  const top = lastStep(range);
  for (let index = 1; index < values.length; index++) {
    const below = values[index - 1]!;
    if (roundToStepPrecision(values[index]! - below, range.step) < range.gap) {
      values[index] = Math.min(addDecimal(below, range.gap), top);
    }
  }
  for (let index = values.length - 2; index >= 0; index--) {
    const above = values[index + 1]!;
    if (roundToStepPrecision(above - values[index]!, range.step) < range.gap) {
      values[index] = Math.max(
        roundToStepPrecision(above - range.gap, range.step),
        range.min,
      );
    }
  }
  return values;
}

/** Values in a raw value's shape: a number, or an array. */
export function shapeOf(
  values: readonly number[],
  isArray: boolean,
): SliderValue {
  return isArray ? [...values] : (values[0] ?? 0);
}

export function sameValues(
  a: readonly number[],
  b: readonly number[],
): boolean {
  return a.length === b.length && a.every((value, at) => value === b[at]);
}

/**
 * A thumb's own bounds: the slider's, less its neighbours and the gap
 * (UI SDK's `boundsBetween`). They always hold the thumb's value: where the
 * gaps don't fit in the range, `valuesOf` keeps thumbs closer than the gap,
 * and bounds past the value would leave a native range with `min` above
 * `max`.
 */
export function thumbBounds(
  values: readonly number[],
  index: number,
  range: SliderRange,
): { readonly lower: number; readonly upper: number } {
  const top = lastStep(range);
  const value = values[index];
  const before = index > 0 ? values[index - 1] : undefined;
  const after = values[index + 1];
  const lower =
    before === undefined
      ? range.min
      : Math.min(top, addDecimal(before, range.gap));
  const upper =
    after === undefined
      ? top
      : Math.max(
          range.min,
          roundToStepPrecision(after - range.gap, range.step),
        );
  return value === undefined
    ? { lower, upper }
    : { lower: Math.min(lower, value), upper: Math.max(upper, value) };
}

/**
 * The values with one thumb moved toward `target`: on the step, and stopped
 * at its own bounds, so thumbs never cross or push.
 */
export function moveThumb(
  values: readonly number[],
  index: number,
  target: number,
  range: SliderRange,
): number[] {
  const { lower, upper } = thumbBounds(values, index, range);
  const next = [...values];
  next[index] = clamp(snapped(target, range), lower, upper);
  return next;
}

/** The thumbs that share a thumb's value, in order. */
export function stackAt(values: readonly number[], index: number): number[] {
  return values.flatMap((value, other) =>
    value === values[index] ? [other] : [],
  );
}

/**
 * The thumb a press on the track moves: the nearest by the distance before
 * snapping, the first on a tie (UI SDK). On stacked thumbs, the side of the
 * press picks; a press right on them picks none yet (`null`), and the first
 * move's direction will.
 */
export function thumbForPress(
  values: readonly number[],
  pressed: number,
): { readonly index: number | null; readonly stack: number[] } {
  let nearest = 0;
  values.forEach((value, index) => {
    const best = values[nearest] ?? value;
    if (Math.abs(value - pressed) < Math.abs(best - pressed)) nearest = index;
  });
  const stack = stackAt(values, nearest);
  const value = values[nearest] ?? pressed;
  if (stack.length === 1) return { index: nearest, stack };
  if (pressed < value) return { index: stack[0] ?? nearest, stack };
  if (pressed > value) return { index: stack[stack.length - 1]!, stack };
  return { index: null, stack };
}

/** On stacked thumbs, the one a move in `direction` takes. */
export function thumbForDirection(
  stack: readonly number[],
  direction: number,
): number {
  return (direction < 0 ? stack[0] : stack[stack.length - 1]) ?? 0;
}

/** Where a value sits, from 0 to 100, for `--slider-position`. */
export function percentOf(value: number, range: SliderRange): number {
  if (!(range.max > range.min)) return 0;
  const fraction =
    (clamp(value, range.min, range.max) - range.min) / (range.max - range.min);
  return Math.round(fraction * 100 * 10_000) / 10_000;
}

/**
 * Page Up and Page Down's step: `pageStep` on the step, or a tenth of the
 * range on the step; never less than one step (React Aria's `pageSize`).
 */
export function pageStepOf(
  range: SliderRange,
  pageStep: number | undefined,
): number {
  const size = range.max - range.min;
  const wanted =
    typeof pageStep === 'number' && Number.isFinite(pageStep) && pageStep > 0
      ? pageStep
      : size / 10;
  return Math.max(snapToStep(wanted, 0, size, range.step), range.step);
}

export interface KeyContext {
  readonly shiftKey: boolean;
  readonly isRtl: boolean;
  readonly orientation: 'horizontal' | 'vertical';
  readonly pageStep: number;
}

/**
 * Where a key takes a thumb, or `null` for a key the slider leaves alone.
 * Every arrow works in either orientation; Right goes down in a
 * right-to-left page on a horizontal slider. Shift takes a page step.
 */
export function keyTarget(
  key: string,
  context: KeyContext,
  current: number,
  bounds: { readonly lower: number; readonly upper: number },
  range: SliderRange,
): number | null {
  const isFlipped = context.isRtl && context.orientation === 'horizontal';
  const amount = context.shiftKey ? context.pageStep : range.step;
  switch (key) {
    case 'ArrowUp':
      return addDecimal(current, amount);
    case 'ArrowDown':
      return addDecimal(current, -amount);
    case 'ArrowRight':
      return addDecimal(current, isFlipped ? -amount : amount);
    case 'ArrowLeft':
      return addDecimal(current, isFlipped ? amount : -amount);
    case 'PageUp':
      return addDecimal(current, context.pageStep);
    case 'PageDown':
      return addDecimal(current, -context.pageStep);
    case 'Home':
      return bounds.lower;
    case 'End':
      return bounds.upper;
    default:
      return null;
  }
}

/**
 * The value text's options: without a maximum of the consumer's, at least
 * the step's decimals, and never fewer than Intl would show, so a step of
 * 0.0001 never reads as 0, dollars keep their cents (UI SDK) and compact
 * notation keeps "1.5M".
 */
export function displayOptions(
  options: Intl.NumberFormatOptions,
  step: number,
  defaultDecimals: number,
): Intl.NumberFormatOptions {
  if (
    options.maximumFractionDigits !== undefined ||
    options.maximumSignificantDigits !== undefined
  ) {
    return options;
  }
  const decimals = decimalsOf(step) + (options.style === 'percent' ? -2 : 0);
  // Compact notation rounds to significant digits ("1.5M"), which a
  // maximum of fraction digits would override ("2M"): it keeps Intl's
  // rounding unless the step needs more decimals.
  if (options.notation === 'compact' && decimals <= defaultDecimals) {
    return options;
  }
  return {
    ...options,
    maximumFractionDigits: Math.min(
      100,
      Math.max(options.minimumFractionDigits ?? 0, decimals, defaultDecimals),
    ),
  };
}
