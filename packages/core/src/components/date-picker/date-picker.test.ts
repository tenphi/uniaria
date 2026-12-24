/**
 * DatePicker without a DOM: what the server renders, that the days cost
 * nothing while it is closed, and what Calendar tells a picker around it.
 */

import { afterEach, expect, it, vi } from 'vitest';

import { createInstance } from '../../runtime';
import type { PropsOf } from '../../runtime';
import { calendar } from '../calendar/calendar';
import { datePicker } from './date-picker';

const mount = (props: PropsOf<typeof datePicker>) =>
  createInstance(datePicker, { id: 'due', props });

afterEach(() => {
  vi.useRealTimers();
});

const BASE = { locale: 'en-US', today: '2026-12-23' } as const;

it('has the date and the closed dialog on the server, and no days', () => {
  const picker = mount({ ...BASE, defaultValue: '2026-04-05', name: 'day' });
  const parts = picker.connect();
  expect(picker.connectItem('segment', '0').properties?.value).toBe('04');
  expect(parts.hiddenInput.properties?.value).toBe('2026-04-05');
  expect(parts.popover.attrs.popover).toBe('manual');
  expect(parts.trigger.attrs['aria-label']).toBe(
    'Choose date, Sunday, April 5, 2026',
  );
  const day = picker.connectItem('day', '10');
  expect(day.attrs['aria-label']).toBeUndefined();
  // Bound as the frameworks render it, for once it is open.
  expect(day.on?.keydown).toBeTypeOf('function');
  expect(picker.connectItem('dayNumber', '10').properties).toBeUndefined();
});

it('has the days on the server when it starts open', () => {
  const picker = mount({
    ...BASE,
    defaultValue: '2026-04-05',
    defaultOpen: true,
  });
  const place = String(picker.getState().dates.indexOf('2026-04-05'));
  expect(picker.connectItem('day', place).attrs['aria-label']).toMatch(
    /April 5/,
  );
});

it('has both dates of a range on the server, a time and presets', () => {
  const picker = mount({
    ...BASE,
    selectionMode: 'range',
    granularity: 'minute',
    defaultTime: '["09:00", "18:00"]',
    defaultValue: ['2026-12-17T09:00', '2026-12-23T18:00:00'],
    presets: [{ key: 'week', value: (today) => ['2026-12-17', today] }],
    name: 'trip',
  });
  const parts = picker.connect();
  expect(parts.endHiddenInput.properties?.value).toBe('2026-12-23T18:00:00');
  expect(parts.endInput.attrs.role).toBe('group');
  expect(picker.connectItem('segment', '1').properties?.value).toBe('17');
  // The end starts at 7, whether there are seconds or not.
  expect(picker.connectItem('segment', '8').properties?.value).toBe('23');
  // The same time, written shorter.
  expect(picker.connectItem('preset', 'week').attrs['aria-pressed']).toBe(
    'true',
  );
});

it('works out no day again for what is typed while it is closed', () => {
  // Each day that is written asks whether it can be picked.
  const unavailableDates = vi.fn(() => false);
  const picker = mount({
    ...BASE,
    defaultValue: '2026-04-05',
    unavailableDates,
  });
  const api = picker.api as ReturnType<typeof datePicker.setup>;
  const DAYS = Array.from({ length: 42 }, (_, index) => String(index));
  /** Changes the date, and writes what a page does after it. */
  const callsFor = (date: string) => {
    api.setValue(date);
    unavailableDates.mockClear();
    picker.connect();
    for (const key of DAYS) picker.connectItem('day', key);
    return unavailableDates.mock.calls.length;
  };
  picker.start();
  expect(callsFor('2026-04-06')).toBeLessThan(10);
  picker.actions.open();
  expect(callsFor('2026-04-07')).toBeGreaterThanOrEqual(30);
  picker.actions.close();
  expect(callsFor('2026-04-08')).toBeLessThan(10);
  picker.stop();
});

// Calendar's side, internal to its `api`.
const mountCalendar = (props: PropsOf<typeof calendar>) => {
  const instance = createInstance(calendar, {
    id: 'days',
    props: { ...BASE, ...props },
  });
  instance.start();
  return {
    instance,
    api: instance.api as ReturnType<typeof calendar.setup>,
  };
};

it('a calendar starts over on a date: its month first, by the clock of the moment', () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 31, 12) });
  const { instance, api } = mountCalendar({
    visibleMonths: 2,
    today: undefined,
  });
  expect(instance.getState().month).toBe('2026-12');
  // It is shown already, in the second month.
  api.restart('2027-01-04');
  expect(instance.getState().month).toBe('2027-01');
  api.restart(null, '2025-03');
  expect(instance.getState().month).toBe('2025-03');
  // Left closed past midnight.
  vi.setSystemTime(new Date(2027, 1, 1, 12));
  api.restart(null);
  expect(instance.getState().month).toBe('2027-02');
  instance.stop();
});
