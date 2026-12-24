/**
 * What a callback gets fits the state it sets: one date, one number, or the
 * list or pair the calendar, date picker or slider is set to (#508). `pnpm typecheck`
 * checks this file; nothing imports it.
 */

import type {
  CalendarSelectionMode,
  CalendarValue,
} from '@uniaria/core/calendar';
import type {
  DatePickerSelectionMode,
  DatePickerValue,
  DatePickerValueOf,
} from '@uniaria/core/date-picker';
import type { SliderValue } from '@uniaria/core/slider';
import { useState } from 'react';
import { expectTypeOf } from 'vitest';

import { useCalendar } from './calendar';
import { useDatePicker } from './date-picker';
import { useSlider } from './slider';

declare const mode: CalendarSelectionMode;
declare const pickerMode: DatePickerSelectionMode;

export function useCalendars() {
  const [date, setDate] = useState<string | null>(null);
  useCalendar({ value: date, onValueChange: setDate });
  useCalendar({ onValueChange: setDate, selectionMode: 'single' });

  const [dates, setDates] = useState<readonly string[]>([]);
  useCalendar({
    selectionMode: 'multiple',
    value: dates,
    onValueChange: setDates,
  });

  const [trip, setTrip] = useState<
    readonly [start: string, end: string] | null
  >(null);
  useCalendar({ selectionMode: 'range', value: trip, onValueChange: setTrip });

  // The wide type goes on working, in every mode.
  const [any, setAny] = useState<CalendarValue>(null);
  useCalendar({ value: any, onValueChange: setAny });
  useCalendar({ selectionMode: 'range', value: any, onValueChange: setAny });
  useCalendar({ selectionMode: mode, value: any, onValueChange: setAny });

  useCalendar({
    onValueChange: (next, details) => {
      expectTypeOf(next).toEqualTypeOf<string | null>();
      expectTypeOf(details.reason).toBeString();
    },
  });
  useCalendar({
    // The mode may come after the callback.
    onValueChange: (next) => {
      expectTypeOf(next).toEqualTypeOf<
        readonly [start: string, end: string] | null
      >();
    },
    selectionMode: 'range',
  });
  // @ts-expect-error A range isn't one date.
  useCalendar({ selectionMode: 'range', onValueChange: setDate });
  // @ts-expect-error There is no such mode.
  useCalendar({ selectionMode: 'several' });
  useCalendar();
}

export function useDatePickers() {
  const [date, setDate] = useState<string | null>(null);
  useDatePicker({ value: date, onValueChange: setDate });
  useDatePicker({ onValueChange: setDate, selectionMode: 'single' });

  const [trip, setTrip] = useState<DatePickerValueOf<'range'>>(null);
  useDatePicker({
    selectionMode: 'range',
    value: trip,
    onValueChange: setTrip,
  });

  // The wide type goes on working, in every mode.
  const [any, setAny] = useState<DatePickerValue>(null);
  useDatePicker({ value: any, onValueChange: setAny });
  useDatePicker({ selectionMode: 'range', value: any, onValueChange: setAny });
  useDatePicker({
    selectionMode: pickerMode,
    value: any,
    onValueChange: setAny,
  });

  useDatePicker({
    onValueChange: (next, details) => {
      expectTypeOf(next).toEqualTypeOf<string | null>();
      expectTypeOf(details.reason).toBeString();
    },
  });
  useDatePicker({
    // The mode may come after the callback.
    onValueChange: (next) => {
      // A date is missing while only the other one is typed.
      expectTypeOf(next).toEqualTypeOf<
        readonly [start: string | null, end: string | null] | null
      >();
    },
    selectionMode: 'range',
  });
  // @ts-expect-error A range isn't one date.
  useDatePicker({ selectionMode: 'range', onValueChange: setDate });
  // @ts-expect-error Several dates are a calendar's.
  useDatePicker({ selectionMode: 'multiple' });
  useDatePicker();
}

export function useSliders() {
  const [volume, setVolume] = useState(5);
  useSlider({
    value: volume,
    onValueChange: setVolume,
    onValueCommit: setVolume,
  });
  useSlider({ defaultValue: 5, onValueChange: setVolume });
  // Without a value there is one thumb.
  useSlider({ onValueChange: setVolume });

  const [prices, setPrices] = useState([20, 80]);
  useSlider({ value: prices, onValueChange: setPrices });
  useSlider({ defaultValue: [20, 80], onValueCommit: setPrices });
  const [pair, setPair] = useState<readonly [number, number]>([20, 80]);
  useSlider({ value: pair, onValueChange: setPair });

  // The wide type goes on working.
  const [any, setAny] = useState<SliderValue>(5);
  useSlider({ value: any, onValueChange: setAny });
  const [unset, setUnset] = useState<SliderValue>();
  useSlider({ value: unset, onValueChange: setUnset });

  useSlider({
    defaultValue: 5,
    onValueChange: (next) => {
      expectTypeOf(next).toEqualTypeOf<number>();
    },
  });
  useSlider({
    defaultValue: [20, 80] as const,
    onValueChange: (next) => {
      expectTypeOf(next).toEqualTypeOf<readonly [number, number]>();
    },
  });
  useSlider({
    // The value may come after the callback.
    onValueChange: (next) => {
      expectTypeOf(next).toEqualTypeOf<number[]>();
    },
    defaultValue: [20, 80],
  });
  useSlider({
    onValueChange: (next) => {
      expectTypeOf(next).toEqualTypeOf<number>();
    },
  });
  // @ts-expect-error Without a value there is one thumb, so no list.
  useSlider({ onValueChange: setPrices });
  // @ts-expect-error Two thumbs report a list.
  useSlider({ defaultValue: [20, 80], onValueChange: setVolume });
  useSlider();
}
