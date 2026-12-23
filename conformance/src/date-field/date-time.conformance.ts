/**
 * DateField with a time, from the specs approved by @tenphi on 2026-12-23
 * (`packages/core/src/components/date-field/spec.md` and
 * `packages/core/src/components/dates.md`): what `granularity` adds to a
 * date. The places of the time and their order, a value that needs both, its
 * precision, limits that name a day or a moment, paste and copy, and forms.
 *
 * Phase 45. Every scenario here is skipped until the implementation raises
 * the adapters to it. The time's own typing and stepping are TimeField's
 * (`../time-field/time-field.conformance.ts`).
 *
 * Every scenario sets `locale` and finds a segment by what it holds.
 */

import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import type { FormProps, FormState } from '../form/types';
import {
  ascending,
  byId,
  changes,
  clipboard,
  empty,
  field,
  focusedType,
  inForm,
  lefts,
  segment,
  shown,
  texts,
  typeText,
  types,
} from '../time-field/segments';
import type { DateFieldProps, DateFieldState, DateSegmentType } from './types';

type MountedField = Mounted<DateFieldProps, DateFieldState>;

const PHASE = { phase: 45 } as const;
const COMPONENT = 'date-field';
const EVENTS = ['valueChange'];

const BASE = { locale: 'en-US', granularity: 'minute' } as const;
const MOMENT = '2026-12-23T14:30';

const due = (segments = 6, hasMessages = false) =>
  field({ label: 'Due', segments, hasMessages });

const at = (mounted: MountedField, type: DateSegmentType) =>
  segment(mounted, COMPONENT, type);

export const dateTimeFieldConformance = defineConformance<
  DateFieldProps,
  DateFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('with a time', () => {
    scenario(
      'has the places of the date and of the time, in the order of each language',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: MOMENT },
        });
        const TIME = ['hour', 'minute'];
        for (const [locale, text, order] of [
          [
            'en-US',
            '12/23/2026, 02:30 PM',
            ['month', 'day', 'year', ...TIME, 'dayPeriod'],
          ],
          ['de', '23.12.2026, 14:30', ['day', 'month', 'year', ...TIME]],
          [
            'ko',
            '2026. 12. 23. 오후 02:30',
            ['year', 'month', 'day', 'dayPeriod', ...TIME],
          ],
          ['vi', '14:30 23/12/2026', [...TIME, 'day', 'month', 'year']],
        ] as const) {
          await mounted.setProps({ locale });
          expect(shown(mounted), locale).toBe(text);
          expect(types(mounted), locale).toEqual(order);
        }
      },
      PHASE,
    );

    scenario(
      'adds the seconds, and hides the places a coarser one has no use for',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(7),
          props: {
            ...BASE,
            granularity: 'second',
            defaultValue: `${MOMENT}:05`,
          },
          events: EVENTS,
        });
        const hidden = () =>
          mounted.parts('segment').filter((each) => each.hidden).length;
        expect(shown(mounted)).toBe('12/23/2026, 02:30:05 PM');
        expect(hidden()).toBe(0);
        await mounted.setProps({ granularity: 'minute' });
        expect(shown(mounted)).toBe('12/23/2026, 02:30 PM');
        expect(hidden()).toBe(1);
        await mounted.setProps({ hourCycle: 24 });
        expect(shown(mounted)).toBe('12/23/2026, 14:30');
        expect(hidden()).toBe(2);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'is typed from the first segment to the last, and reported once it is whole, rendering nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: BASE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        at(mounted, 'month').focus();
        await typeText(keyboard, '12232026');
        expect(focusedType(mounted)).toBe('hour');
        // A day without a time isn't a value.
        expect(mounted.state()).toMatchObject({
          value: null,
          isPartial: true,
          problem: 'badInput',
        });
        expect(changes(mounted)).toEqual([]);
        await typeText(keyboard, '230p');
        expect(shown(mounted)).toBe('12/23/2026, 02:30 PM');
        expect(changes(mounted)).toEqual([MOMENT]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'can be typed as it is written',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: due(), props: BASE });
        at(mounted, 'month').focus();
        await typeText(keyboard, '4/5/2026, 9:05 am');
        expect(mounted.state().value).toBe('2026-04-05T09:05');
      },
      PHASE,
    );

    scenario(
      'an hour that goes round leaves the day alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: '2026-12-31T23:30' },
          events: EVENTS,
        });
        at(mounted, 'hour').focus();
        await keyboard.press('ArrowUp');
        at(mounted, 'month').focus();
        await keyboard.press('ArrowUp');
        expect(changes(mounted)).toEqual([
          '2026-12-31T00:30',
          '2026-01-31T00:30',
        ]);
      },
      PHASE,
    );

    scenario(
      'a value of another precision: seconds stay until an edit, and a date alone is none',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: `${MOMENT}:15` },
          events: EVENTS,
        });
        expect(shown(mounted)).toBe('12/23/2026, 02:30 PM');
        expect(mounted.state().value).toBe(`${MOMENT}:15`);
        at(mounted, 'day').focus();
        await keyboard.press('ArrowUp');
        expect(changes(mounted)).toEqual(['2026-12-24T14:30']);
        await mounted.setProps({ value: '2026-12-24T14:30:00' });
        expect(shown(mounted)).toBe('12/24/2026, 02:30 PM');
        await mounted.setProps({ value: '2026-12-23' });
        expect(texts(mounted)).toEqual(['', '', '', '', '', '']);
        expect(mounted.state().value).toBe(null);
        await mounted.setProps({ value: MOMENT, granularity: 'day' });
        expect(texts(mounted)).toEqual(['', '', '']);
        expect(mounted.state().value).toBe(null);
      },
      PHASE,
    );

    scenario(
      'a limit that is a day covers all of it, and one with a time that moment',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(7),
          props: {
            ...BASE,
            granularity: 'second',
            minValue: '2026-12-10',
            maxValue: '2026-12-20',
          },
        });
        const problemOf = async (value: string) => {
          await mounted.setProps({ value });
          return mounted.state().problem;
        };
        expect(await problemOf('2026-12-10T00:00:00')).toBe(null);
        expect(await problemOf('2026-12-09T23:59:59')).toBe('rangeUnderflow');
        expect(await problemOf('2026-12-20T23:59:59')).toBe(null);
        expect(await problemOf('2026-12-21T00:00:00')).toBe('rangeOverflow');
        await mounted.setProps({
          minValue: '2026-12-10T09:00',
          maxValue: '2026-12-20T17:00:00',
        });
        expect(await problemOf('2026-12-10T08:59:59')).toBe('rangeUnderflow');
        expect(await problemOf('2026-12-10T09:00')).toBe(null);
        expect(await problemOf('2026-12-20T17:00')).toBe(null);
        expect(await problemOf('2026-12-20T17:00:01')).toBe('rangeOverflow');
      },
      PHASE,
    );

    scenario(
      'an unavailable date is unavailable at any time',
      async ({ mount }) => {
        const asked = new Set<string>();
        const mounted = await mount({
          template: due(),
          props: {
            ...BASE,
            value: '2026-12-25T10:00',
            unavailableDates: ['2026-12-25'],
          },
        });
        expect(mounted.state().problem).toBe('unavailable');
        await mounted.setProps({ value: '2026-12-26T00:00' });
        expect(mounted.state().problem).toBe(null);
        await mounted.setProps({
          unavailableDates: (date: string) => {
            asked.add(date);
            return true;
          },
        });
        expect(mounted.state().problem).toBe('unavailable');
        expect([...asked]).toEqual(['2026-12-26']);
      },
      PHASE,
    );

    scenario(
      'is left to right in Arabic, whose dates alone are not',
      async ({ mount }) => {
        const mounted = await mount({
          template: h('div', { dir: 'rtl' }, due()),
          props: { ...BASE, locale: 'ar-EG', defaultValue: MOMENT },
        });
        const wrapper = mounted.part('wrapper');
        const isAscending = () => {
          const places = lefts(
            mounted.parts('segment').filter((each) => !each.hidden),
          );
          return places.join() === ascending(places).join();
        };
        expect(wrapper.getAttribute('dir')).toBe('ltr');
        expect(isAscending()).toBe(true);
        await mounted.setProps({ granularity: 'day', value: '2026-12-23' });
        expect(wrapper.hasAttribute('dir')).toBe(false);
        expect(isAscending()).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a paste takes a date with a time, or a date alone, which leaves the time',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: BASE,
          events: EVENTS,
        });
        const month = at(mounted, 'month');
        month.focus();
        clipboard('paste', month, '2026-12-23T14:30:15Z');
        expect(shown(mounted)).toBe('12/23/2026, 02:30 PM');
        clipboard('paste', month, '12/24/2026, 9:05 AM');
        clipboard('paste', month, '2026-12-25');
        expect(focusedType(mounted)).toBe('month');
        clipboard('paste', month, '12/26/2026');
        // A time alone, and a moment that doesn't exist.
        clipboard('paste', month, '14:30');
        clipboard('paste', month, '2026-12-23T24:30');
        expect(changes(mounted)).toEqual([
          MOMENT,
          '2026-12-24T09:05',
          '2026-12-25T09:05',
          '2026-12-26T09:05',
        ]);
        await empty(mounted, keyboard);
        month.focus();
        clipboard('paste', month, '2026-12-23');
        expect(texts(mounted)).toEqual(['12', '23', '2026', '', '', '']);
        await expect.poll(() => focusedType(mounted)).toBe('hour');
      },
      PHASE,
    );

    scenario(
      'a copy takes the date and the time, and it can be pasted back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: MOMENT },
        });
        const day = at(mounted, 'day');
        day.focus();
        const text = clipboard('copy', day);
        expect(text).toBe('12/23/2026, 02:30 PM');
        await empty(mounted, keyboard);
        clipboard('paste', day, text);
        expect(mounted.state().value).toBe(MOMENT);
      },
      PHASE,
    );

    scenario(
      'submits both under the name, and resets',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...BASE, defaultValue: MOMENT, name: 'due' },
        });
        const data = () =>
          new FormData(mounted.container.querySelector('form')!).get('due');
        expect(data()).toBe(MOMENT);
        at(mounted, 'dayPeriod').focus();
        await keyboard.press('a');
        expect(data()).toBe('2026-12-23T02:30');
        await keyboard.press('Delete');
        expect(data()).toBe('');
        await pointer.click(byId(mounted, 'reset'));
        await expect.poll(() => shown(mounted)).toBe('12/23/2026, 02:30 PM');
        expect(data()).toBe(MOMENT);
      },
      PHASE,
    );
  });
});

/** A date with a time in UniAria's Form. */
export const dateTimeFieldFormConformance = defineConformance<
  FormProps,
  FormState
>('form', ({ scenario, group }) => {
  group('date field with a time', () => {
    scenario(
      'a date without its time fails the submit, focus goes to the hour, and a limit is named',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: h(
            'form',
            { part: 'root', 'aria-label': 'Invoice' },
            nested(
              COMPONENT,
              { ...BASE, name: 'due', maxValue: '2026-12-23T17:00' },
              h(
                'div',
                { part: 'root' },
                h('span', { part: 'label' }, 'Due'),
                h(
                  'div',
                  { part: 'wrapper' },
                  ...Array.from({ length: 6 }, (_, index) =>
                    h('input', { part: 'segment', 'data-key': String(index) }),
                  ),
                ),
                h('input', { part: 'hiddenInput', type: 'hidden' }),
                h('p', { part: 'error' }, h('span', { part: 'errorText' })),
              ),
            ),
            h('button', { type: 'submit', id: 'submit' }, 'Save'),
            h('input', { id: 'after', 'aria-label': 'After' }),
          ),
        });
        const message = () =>
          mounted.container.querySelector<HTMLElement>(
            partSelector(COMPONENT, 'errorText'),
          )!.textContent;
        segment(mounted, COMPONENT, 'month').focus();
        await typeText(keyboard, '12232026');
        await pointer.click(byId(mounted, 'submit'));
        await expect.poll(message).toBe('Enter a valid date');
        const hour = segment(mounted, COMPONENT, 'hour');
        await expect.poll(() => hour.ownerDocument.activeElement).toBe(hour);
        await typeText(keyboard, '530p');
        byId(mounted, 'after').focus();
        expect(mounted.state().values).toEqual({ due: '2026-12-23T17:30' });
        await expect.poll(message).toMatch(/2026/);
      },
      PHASE,
    );
  });
});
