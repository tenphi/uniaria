/**
 * DateField without a DOM: what the server renders, and what development
 * says about values that aren't dates.
 */

import { afterEach, expect, it, vi } from 'vitest';

import { createInstance } from '../../runtime';
import type { PropsOf } from '../../runtime';
import { dateField } from './date-field';

const mount = (props: PropsOf<typeof dateField>) =>
  createInstance(dateField, { id: 'due', props });

afterEach(() => vi.restoreAllMocks());

const PLACES = ['0', '1', '2'];

it('has the whole date on the server, in the language it is given', () => {
  const field = mount({
    locale: 'de',
    defaultValue: '2026-04-05',
    name: 'day',
  });
  const segments = PLACES.map((key) => field.connectItem('segment', key));
  expect(segments.map(({ properties }) => properties?.value)).toEqual([
    '05',
    '04',
    '2026',
  ]);
  expect(segments[1]!.attrs).toMatchObject({
    role: 'spinbutton',
    'aria-label': 'Monat',
    'aria-valuetext': '4 – April',
  });
  expect(
    PLACES.map(
      (key) => field.connectItem('separator', key).properties?.textContent,
    ),
  ).toEqual(['.', '.', '']);
  const { wrapper, hiddenInput } = field.connect();
  expect(wrapper.attrs.role).toBe('group');
  expect(hiddenInput.attrs.name).toBe('day');
  expect(hiddenInput.properties?.value).toBe('2026-04-05');
});

it('is in English without one', () => {
  const field = mount({ defaultValue: '2026-04-05' });
  expect(field.getState().segments.map(({ type }) => type)).toEqual([
    'month',
    'day',
    'year',
  ]);
});

it('counts text that is no date as none, and development says so once', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const field = mount({
    defaultValue: '2026-02-31',
    minValue: 'soon',
    locale: 'en-US',
  });
  expect(field.getState()).toMatchObject({ value: null, problem: null });
  field.setProps({ defaultValue: '2026-02-31', locale: 'de' });
  field.getState();
  const messages = warn.mock.calls.map(([message]) => String(message));
  expect(messages).toHaveLength(1);
  expect(messages[0]).toContain('value "2026-02-31" isn\'t a date');
});

it('keeps the same segments while nothing in them changes', () => {
  const field = mount({ locale: 'en-US', defaultValue: '2026-04-05' });
  const { segments } = field.getState();
  field.setProps({ locale: 'en-US', defaultValue: '2026-04-05', name: 'day' });
  expect(field.getState().segments).toBe(segments);
});
