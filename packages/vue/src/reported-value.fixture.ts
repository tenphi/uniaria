/**
 * What a callback gets fits the ref it writes: one date, one number, or the
 * list or pair the calendar, date picker or slider is set to (#508), with plain props and
 * with a getter. `pnpm typecheck` checks this file; nothing imports it.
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
import { ref } from 'vue';

import { useCalendar } from './calendar';
import { useDatePicker } from './date-picker';
import { useSlider } from './slider';

declare const mode: CalendarSelectionMode;
declare const pickerMode: DatePickerSelectionMode;

export function setupCalendars() {
  const date = ref<string | null>(null);
  useCalendar(() => ({
    value: date.value,
    onValueChange: (next) => (date.value = next),
  }));
  useCalendar({ onValueChange: (next) => (date.value = next) });

  const dates = ref<readonly string[]>([]);
  useCalendar(() => ({
    selectionMode: 'multiple',
    value: dates.value,
    onValueChange: (next) => (dates.value = next),
  }));

  const trip = ref<readonly [start: string, end: string] | null>(null);
  useCalendar(() => ({
    selectionMode: 'range',
    value: trip.value,
    onValueChange: (next) => (trip.value = next),
  }));

  // The wide type goes on working, in every mode.
  const any = ref<CalendarValue>(null);
  useCalendar(() => ({
    selectionMode: mode,
    value: any.value,
    onValueChange: (next) => (any.value = next),
  }));
  useCalendar(() => ({
    selectionMode: 'range',
    // @ts-expect-error A range isn't one date.
    onValueChange: (next) => (date.value = next),
  }));
  // @ts-expect-error There is no such mode.
  useCalendar({ selectionMode: 'several' });
  useCalendar();
}

export function setupDatePickers() {
  const date = ref<string | null>(null);
  useDatePicker(() => ({
    value: date.value,
    onValueChange: (next) => (date.value = next),
  }));
  useDatePicker({ onValueChange: (next) => (date.value = next) });

  const trip = ref<DatePickerValueOf<'range'>>(null);
  useDatePicker(() => ({
    selectionMode: 'range',
    value: trip.value,
    onValueChange: (next) => (trip.value = next),
  }));

  // The wide type goes on working, in every mode.
  const any = ref<DatePickerValue>(null);
  useDatePicker(() => ({
    value: any.value,
    onValueChange: (next) => (any.value = next),
  }));
  useDatePicker(() => ({
    selectionMode: 'range',
    value: any.value,
    onValueChange: (next) => (any.value = next),
  }));
  useDatePicker(() => ({
    selectionMode: pickerMode,
    value: any.value,
    onValueChange: (next) => (any.value = next),
  }));
  useDatePicker(() => ({
    selectionMode: 'range',
    // @ts-expect-error A range isn't one date.
    onValueChange: (next) => (date.value = next),
  }));
  // @ts-expect-error Several dates are a calendar's.
  useDatePicker({ selectionMode: 'multiple' });
  useDatePicker();
}

export function setupSliders() {
  const volume = ref(5);
  useSlider(() => ({
    value: volume.value,
    onValueChange: (next) => (volume.value = next),
    onValueCommit: (next) => (volume.value = next),
  }));
  useSlider({
    defaultValue: 5,
    onValueChange: (next) => (volume.value = next),
  });

  const prices = ref([20, 80]);
  useSlider(() => ({
    value: prices.value,
    onValueChange: (next) => (prices.value = next),
  }));

  // The wide type goes on working.
  const any = ref<SliderValue>(5);
  useSlider(() => ({
    value: any.value,
    onValueChange: (next) => (any.value = next),
  }));
  useSlider({
    defaultValue: [20, 80],
    // @ts-expect-error Two thumbs report a list.
    onValueChange: (next) => (volume.value = next),
  });
  useSlider();
}
