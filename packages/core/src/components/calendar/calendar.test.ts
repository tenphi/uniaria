/**
 * Calendar without a DOM: what it reads from its props, what the server
 * renders, and what development says about values that aren't dates.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { createInstance } from '../../runtime';
import type { PropsOf } from '../../runtime';
import { calendar } from './calendar';

const mount = (props: PropsOf<typeof calendar>) =>
  createInstance(calendar, {
    props: { today: '2026-12-23', locale: 'en-US', ...props },
  });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('values that are no dates', () => {
  it('count as none, and development says so once each', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const picker = mount({
      defaultValue: '2026-02-31',
      month: '2026-13',
      minValue: 'soon',
    });
    expect(picker.getState()).toMatchObject({
      value: null,
      month: '2026-12',
      canGoPrevious: true,
    });
    picker.connect();
    picker.setProps({ defaultValue: '2026-02-31', locale: 'de' });
    picker.getState();
    const messages = warn.mock.calls.map(([message]) => String(message));
    expect(messages).toHaveLength(3);
    expect(messages.join('\n')).toContain('value "2026-02-31" isn\'t a date');
    expect(messages.join('\n')).toContain('month "2026-13" isn\'t a month');
    expect(messages.join('\n')).toContain('minValue "soon" isn\'t a date');
  });

  it('a time zone that does not exist leaves the machine its own', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const picker = createInstance(calendar, {
      props: { timeZone: 'Mars/Olympus' },
    });
    expect(picker.getState().month).toMatch(/^\d{4}-\d\d$/);
  });
});

describe('a range', () => {
  const RANGE = { selectionMode: 'range' } as const;

  it('that is no pair of dates counts as none, and development says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const messages = () => warn.mock.calls.map(([message]) => String(message));
    const picker = mount({ ...RANGE, value: '2026-12-08' });
    expect(picker.getState().value).toBe(null);
    expect(messages().join()).toContain("isn't a pair of dates");
    warn.mockClear();
    for (const value of [null, []]) {
      expect(mount({ ...RANGE, value }).getState().value).toBe(null);
    }
    expect(messages()).toEqual([]);
  });

  it('is the same pair while its dates are the same, so nothing that reads it renders', () => {
    const picker = mount({ ...RANGE, value: ['2026-12-08', '2026-12-10'] });
    const { value } = picker.getState();
    picker.setProps({ ...RANGE, value: ['2026-12-10', '2026-12-08'] });
    expect(picker.getState().value).toBe(value);
  });
});

describe('unavailable dates', () => {
  it('that name no date match none, and development says so once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const picker = mount({
      unavailableDates: [
        '2026-12-25',
        { weekdays: [0] },
        { start: '2026-12-29', end: '2026-12-30' },
        // UI SDK's names, and no date.
        { from: '2026-12-01', to: '2026-12-02' },
        'christmas',
      ] as never,
    });
    picker.connectItem('day', '2');
    const messages = warn.mock.calls.map(([message]) => String(message));
    expect(messages).toHaveLength(2);
    expect(messages[0]).toContain('unavailableDates {"from"');
    expect(messages[1]).toContain('unavailableDates "christmas"');
  });
});

it("names a selected day plainly on the server, which can't know the platform", () => {
  const picker = mount({ defaultValue: '2026-12-23' });
  expect(picker.connectItem('day', '24').attrs).toMatchObject({
    'aria-label': 'Wednesday, December 23, 2026',
    'aria-selected': 'true',
  });
});

describe('several months', () => {
  it('are there in what the server renders, by name', () => {
    const picker = mount({ visibleMonths: 2 });
    const label = (key: string) =>
      picker.connectItem('grid', key).attrs['aria-label'];
    expect([label('0'), label('1'), label('2')]).toEqual([
      'December 2026',
      'January 2027',
      undefined,
    ]);
    expect(picker.connectItem('day', '47').attrs['aria-label']).toBe(
      'Friday, January 1, 2027',
    );
  });

  it('are at least one, whatever the number', () => {
    for (const visibleMonths of [0, -1, Number.NaN, 1.5]) {
      expect(mount({ visibleMonths }).getState().dates).toHaveLength(42);
    }
  });
});

describe('today', () => {
  it('is the date in the time zone', () => {
    vi.useFakeTimers({ now: new Date('2026-12-31T23:30:00Z') });
    const month = (timeZone: string) =>
      createInstance(calendar, { props: { timeZone } }).getState().month;
    expect(month('UTC')).toBe('2026-12');
    expect(month('Asia/Tokyo')).toBe('2027-01');
  });
});

describe('the value', () => {
  it('is the same list until a date changes', () => {
    const picker = mount({
      selectionMode: 'multiple',
      value: ['2026-12-03', '2026-12-01'],
    });
    const { value } = picker.getState();
    picker.setProps({
      selectionMode: 'multiple',
      value: ['2026-12-01', '2026-12-03'],
    });
    expect(picker.getState().value).toBe(value);
  });

  it('reads a list written as JSON, as an attribute holds it', () => {
    const picker = mount({
      selectionMode: 'multiple',
      defaultValue: '["2026-12-03","2026-12-01"]',
    });
    expect(picker.getState().value).toEqual(['2026-12-01', '2026-12-03']);
  });
});

describe('limits', () => {
  it('page to every month that is not wholly outside them', () => {
    const picker = mount({
      month: '2026-12',
      minValue: '2026-11-30',
      maxValue: '2027-01-01',
    });
    expect(picker.getState()).toMatchObject({
      canGoPrevious: true,
      canGoNext: true,
    });
  });

  it('are the first and the last year at the ends of time', () => {
    expect(mount({ month: '0001-01' }).getState().canGoPrevious).toBe(false);
    expect(mount({ month: '9999-12' }).getState().canGoNext).toBe(false);
  });
});

describe('what the server renders', () => {
  it('names the days and leaves the text to the browser', () => {
    const picker = mount({ defaultValue: '2026-12-10' });
    const day = picker.connectItem('day', '11');
    expect(day.attrs).toMatchObject({
      role: 'gridcell',
      tabindex: '0',
      'aria-label': 'Thursday, December 10, 2026',
      'aria-selected': 'true',
    });
    expect(picker.connectItem('dayNumber', '11').properties).toEqual({
      textContent: '10',
    });
  });

  it('writes nothing into a place past the month', () => {
    const picker = mount({});
    expect(picker.connectItem('day', '42').attrs).toMatchObject({
      'aria-label': undefined,
      tabindex: undefined,
      'data-empty': '',
    });
    expect(picker.connectItem('weekday', '7').properties).toEqual({
      textContent: '',
    });
  });
});
