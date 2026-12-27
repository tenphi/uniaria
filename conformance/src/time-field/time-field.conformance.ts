/**
 * TimeField conformance, from the specs approved by @tenphi on 2026-12-23
 * (`packages/core/src/components/date-field/spec.md` and
 * `packages/core/src/components/dates.md`): what a time adds to the segments
 * DateField's scenarios cover. The hours of 12 and 24, AM/PM and its letters,
 * steps, seconds, limits that go over midnight, paste and copy, forms,
 * announcements, spoken output and the agent bridge.
 *
 * Phase 45, and 80 for an owner that answers late with another time. Every
 * scenario here is skipped until the implementation raises the adapters to it.
 *
 * Every scenario sets `locale`. In `en-US` place 0 holds the hour, 1 the
 * minute and 2 AM/PM. The scenarios find a segment by what it holds.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect, vi } from 'vitest';

import type { FormProps, FormState } from '../form/types';
import {
  ascending,
  between,
  byId,
  changes,
  clipboard,
  empty,
  field,
  focusedType,
  inForm,
  isApple,
  lefts,
  segment,
  settle,
  shown,
  texts,
  typeText,
  types,
} from './segments';
import type { TimeFieldProps, TimeFieldState, TimeSegmentType } from './types';

type MountedField = Mounted<TimeFieldProps, TimeFieldState>;

const PHASE = { phase: 45 } as const;
/** An answer to an earlier change, with another value than the one asked for (#717). */
const ANSWERED = { phase: 80 } as const;
const COMPONENT = 'time-field';
const EVENTS = ['valueChange'];

const BASE = { locale: 'en-US' } as const;
/** 24 hours. */
const GERMAN = { locale: 'de' } as const;

const starts = (segments = 3, hasMessages = false) =>
  field({ label: 'Starts at', segments, hasMessages });

const at = (mounted: MountedField, type: TimeSegmentType) =>
  segment(mounted, COMPONENT, type);

const attributes = (element: HTMLElement, names: readonly string[]) =>
  Object.fromEntries(names.map((name) => [name, element.getAttribute(name)]));

/**
 * Runs `act` within the second an answer counts for, however slow the page is:
 * its clock stands still, and a timer of that second never ends.
 */
const inTime = async (act: () => Promise<void>) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const start = globalThis.setTimeout;
  const hold = vi
    .spyOn(globalThis, 'setTimeout')
    .mockImplementation(((run: () => void, ms?: number) =>
      ms === 1000 ? 0 : start(run, ms)) as typeof setTimeout);
  try {
    await act();
  } finally {
    hold.mockRestore();
    vi.useRealTimers();
  }
};

export const timeFieldConformance = defineConformance<
  TimeFieldProps,
  TimeFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    const NAMES = [
      'role',
      'aria-label',
      'aria-valuenow',
      'aria-valuemin',
      'aria-valuemax',
      'aria-valuetext',
      'placeholder',
    ];

    scenario(
      'is a group named by the label, with a spinbutton for the hour, the minute and AM/PM',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:05' },
        });
        const wrapper = mounted.part('wrapper');
        expect(wrapper.getAttribute('role')).toBe('group');
        expect(wrapper.getAttribute('aria-labelledby')).toBe(
          mounted.part('label').id,
        );
        expect(shown(mounted)).toBe('02:05 PM');
        expect(attributes(at(mounted, 'hour'), NAMES)).toEqual({
          role: 'spinbutton',
          'aria-label': 'hour',
          'aria-valuenow': '2',
          'aria-valuemin': '1',
          'aria-valuemax': '12',
          'aria-valuetext': '2 PM',
          placeholder: '––',
        });
        expect(attributes(at(mounted, 'minute'), NAMES)).toEqual({
          role: 'spinbutton',
          'aria-label': 'minute',
          'aria-valuenow': '5',
          'aria-valuemin': '0',
          'aria-valuemax': '59',
          'aria-valuetext': '5',
          placeholder: '––',
        });
        expect(attributes(at(mounted, 'dayPeriod'), NAMES)).toEqual({
          role: 'spinbutton',
          'aria-label': 'AM/PM',
          'aria-valuenow': '1',
          'aria-valuemin': '0',
          'aria-valuemax': '1',
          'aria-valuetext': 'PM',
          placeholder: '––',
        });
        // A phone shows digits for a number, and letters for AM and PM.
        expect(at(mounted, 'hour').inputMode).toBe('numeric');
        expect(at(mounted, 'minute').inputMode).toBe('numeric');
        expect(at(mounted, 'dayPeriod').inputMode).not.toBe('numeric');
      },
      PHASE,
    );

    scenario(
      'an empty one has placeholders, no value now and "Empty" as its text',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, segmentPlaceholders: { dayPeriod: 'am' } },
        });
        expect(texts(mounted)).toEqual(['', '', '']);
        for (const each of mounted.parts('segment')) {
          expect(each.hasAttribute('aria-valuenow')).toBe(false);
          expect(each.getAttribute('aria-valuetext')).toBe('Empty');
          expect(each.hasAttribute('data-empty')).toBe(true);
        }
        expect(at(mounted, 'dayPeriod').placeholder).toBe('am');
        expect(mounted.state()).toMatchObject({
          value: null,
          isPartial: false,
          problem: null,
          isInvalid: false,
        });
      },
      PHASE,
    );

    scenario(
      'has 24 hours in a language that writes them, and hides the place of AM/PM',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...GERMAN, defaultValue: '00:05' },
        });
        expect(shown(mounted)).toBe('00:05');
        expect(types(mounted)).toEqual(['hour', 'minute']);
        expect(mounted.parts('segment').map((each) => each.hidden)).toEqual([
          false,
          false,
          true,
        ]);
        expect(mounted.parts('separator')[2]!.hidden).toBe(true);
        expect(attributes(at(mounted, 'hour'), NAMES)).toEqual({
          role: 'spinbutton',
          'aria-label': 'Stunde',
          'aria-valuenow': '0',
          'aria-valuemin': '0',
          'aria-valuemax': '23',
          'aria-valuetext': '0',
          placeholder: '––',
        });
      },
      PHASE,
    );

    scenario(
      '`hourCycle` changes the hours and keeps the value, rendering only for the prop',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '00:30' },
          events: EVENTS,
        });
        const inputs = mounted.parts('segment');
        expect(shown(mounted)).toBe('12:30 AM');
        await mounted.setProps({ hourCycle: 24 });
        expect(shown(mounted)).toBe('00:30');
        await mounted.setProps({ locale: 'de', hourCycle: 12 });
        expect(shown(mounted)).toBe('12:30 AM');
        await mounted.setProps({ hourCycle: undefined });
        expect(shown(mounted)).toBe('00:30');
        expect(mounted.parts('segment')).toEqual(inputs);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'has a segment for the seconds when asked',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(4),
          props: { ...BASE, granularity: 'second', defaultValue: '14:05:09' },
          events: EVENTS,
        });
        expect(shown(mounted)).toBe('02:05:09 PM');
        expect(types(mounted)).toEqual([
          'hour',
          'minute',
          'second',
          'dayPeriod',
        ]);
        const second = at(mounted, 'second');
        expect(second.getAttribute('aria-label')).toBe('second');
        expect(second.getAttribute('aria-valuemax')).toBe('59');
        second.focus();
        await typeText(keyboard, '07');
        expect(focusedType(mounted)).toBe('dayPeriod');
        expect(changes(mounted)).toEqual(['14:05:07']);
        await mounted.setProps({ granularity: 'minute' });
        expect(shown(mounted)).toBe('02:05 PM');
        expect(mounted.parts('segment')[3]!.hidden).toBe(true);
        expect(changes(mounted)).toEqual(['14:05:07']);
      },
      PHASE,
    );
  });

  group('language', () => {
    scenario(
      'the same markup has the order, the separators and the words of each language',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:05' },
        });
        for (const [locale, text, order] of [
          ['en-US', '02:05 PM', ['hour', 'minute', 'dayPeriod']],
          ['en-GB', '14:05', ['hour', 'minute']],
          ['fi', '14.05', ['hour', 'minute']],
          ['ko', '오후 02:05', ['dayPeriod', 'hour', 'minute']],
        ] as const) {
          await mounted.setProps({ locale });
          expect(shown(mounted), locale).toBe(text);
          expect(types(mounted), locale).toEqual(order);
          expect(
            mounted.state().segments.map(({ type }) => type),
            locale,
          ).toEqual(order);
        }
      },
      PHASE,
    );

    scenario(
      'is left to right in a right-to-left page, in Hebrew and in Arabic',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h('div', { dir: 'rtl' }, starts()),
          props: { locale: 'he', hourCycle: 12, defaultValue: '14:05' },
        });
        for (const locale of ['he', 'ar-EG']) {
          await mounted.setProps({ locale });
          expect(mounted.part('wrapper').getAttribute('dir'), locale).toBe(
            'ltr',
          );
          expect(types(mounted), locale).toEqual([
            'hour',
            'minute',
            'dayPeriod',
          ]);
          const places = lefts(mounted.parts('segment'));
          expect(places, locale).toEqual(ascending(places));
          at(mounted, 'hour').focus();
          await keyboard.press('ArrowRight');
          expect(focusedType(mounted), locale).toBe('minute');
        }
      },
      PHASE,
    );
  });

  group('typing', () => {
    scenario(
      'fills the segments, moves on, and reports the time once, rendering nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: BASE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        at(mounted, 'hour').focus();
        await typeText(keyboard, '02');
        expect(focusedType(mounted)).toBe('minute');
        await typeText(keyboard, '30');
        expect(focusedType(mounted)).toBe('dayPeriod');
        // AM or PM is never guessed.
        expect(mounted.state()).toMatchObject({
          value: null,
          isPartial: true,
          problem: 'badInput',
        });
        expect(at(mounted, 'hour').getAttribute('aria-valuetext')).toBe('2');
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('p');
        expect(shown(mounted)).toBe('02:30 PM');
        expect(focusedType(mounted)).toBe('dayPeriod');
        expect(changes(mounted)).toEqual(['14:30']);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'one digit is enough for an hour from 2 with 12 hours, and from 3 with 24, and for a minute from 6',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: starts(), props: BASE });
        const after = async (type: TimeSegmentType, text: string) => {
          const element = at(mounted, type);
          element.focus();
          await keyboard.press('Delete');
          await typeText(keyboard, text);
          return [element.value, focusedType(mounted) !== type];
        };
        expect(await after('hour', '1')).toEqual(['1', false]);
        expect(await after('hour', '2')).toEqual(['02', true]);
        expect(await after('hour', '12')).toEqual(['12', true]);
        expect(await after('minute', '5')).toEqual(['5', false]);
        expect(await after('minute', '6')).toEqual(['06', true]);
        await mounted.setProps({ locale: 'en-GB' });
        expect(await after('hour', '2')).toEqual(['2', false]);
        expect(await after('hour', '3')).toEqual(['03', true]);
        expect(await after('hour', '23')).toEqual(['23', true]);
        expect(await after('hour', '00')).toEqual(['00', true]);
        // It doesn't fit, so the segment starts over.
        expect(await after('hour', '25')).toEqual(['05', true]);
      },
      PHASE,
    );

    scenario(
      'zero is an hour and a minute, one digit of it too once focus leaves',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(starts()),
          props: GERMAN,
          events: EVENTS,
        });
        at(mounted, 'hour').focus();
        await keyboard.press('0');
        await keyboard.press(':');
        expect(focusedType(mounted)).toBe('minute');
        expect(texts(mounted)).toEqual(['00', '']);
        await keyboard.press('0');
        expect(changes(mounted)).toEqual([]);
        byId(mounted, 'after').focus();
        expect(shown(mounted)).toBe('00:00');
        expect(changes(mounted)).toEqual(['00:00']);
      },
      PHASE,
    );

    scenario(
      'an hour of 24 typed with 12 hours becomes the one it is, with its AM/PM',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: BASE,
          events: EVENTS,
        });
        at(mounted, 'hour').focus();
        await typeText(keyboard, '14:30');
        expect(shown(mounted)).toBe('02:30 PM');
        at(mounted, 'hour').focus();
        await typeText(keyboard, '00');
        expect(shown(mounted)).toBe('12:30 AM');
        at(mounted, 'hour').focus();
        await typeText(keyboard, '19');
        expect(shown(mounted)).toBe('07:30 PM');
        // 12 says nothing about it.
        at(mounted, 'hour').focus();
        await typeText(keyboard, '12');
        expect(shown(mounted)).toBe('12:30 PM');
        expect(changes(mounted)).toEqual(['14:30', '00:30', '19:30', '12:30']);
      },
      PHASE,
    );

    scenario(
      '`A` and `P` set AM and PM from any segment, and focus stays there',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:30' },
          events: EVENTS,
        });
        at(mounted, 'minute').focus();
        await keyboard.press('a');
        expect(shown(mounted)).toBe('02:30 AM');
        expect(focusedType(mounted)).toBe('minute');
        // Digits typed before the letter are taken first.
        at(mounted, 'hour').focus();
        await keyboard.press('1');
        await keyboard.press('P');
        expect(shown(mounted)).toBe('01:30 PM');
        expect(focusedType(mounted)).toBe('hour');
        await keyboard.press('x');
        expect(shown(mounted)).toBe('01:30 PM');
        expect(changes(mounted)).toEqual(['02:30', '13:30']);
      },
      PHASE,
    );

    scenario(
      'letters do nothing with 24 hours, and digits do nothing in AM/PM',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...GERMAN, defaultValue: '14:30' },
          events: EVENTS,
        });
        at(mounted, 'hour').focus();
        await typeText(keyboard, 'ap');
        expect(shown(mounted)).toBe('14:30');
        await mounted.setProps({ hourCycle: 12 });
        at(mounted, 'dayPeriod').focus();
        await typeText(keyboard, '12');
        expect(shown(mounted)).toBe('02:30 PM');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      "takes the language's own letters, where the two words differ",
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { locale: 'ko', defaultValue: '02:30' },
        });
        // As a phone's keyboard and an input method write it.
        const write = (text: string) => {
          const input = at(mounted, 'dayPeriod');
          input.focus();
          input.value = text;
          input.dispatchEvent(
            new InputEvent('input', { bubbles: true, data: text }),
          );
        };
        write('오후');
        await expect.poll(() => shown(mounted)).toBe('오후 02:30');
        write('전');
        await expect.poll(() => shown(mounted)).toBe('오전 02:30');
        // The part both words have says nothing.
        write('오');
        await settle();
        expect(shown(mounted)).toBe('오전 02:30');
        write('p');
        await expect.poll(() => shown(mounted)).toBe('오후 02:30');
      },
      PHASE,
    );

    scenario(
      'AM/PM that comes first moves on once it is typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { locale: 'ko' },
          events: EVENTS,
        });
        at(mounted, 'dayPeriod').focus();
        await typeText(keyboard, 'p230');
        expect(shown(mounted)).toBe('오후 02:30');
        expect(changes(mounted)).toEqual(['14:30']);
      },
      PHASE,
    );

    scenario(
      'Backspace and Delete empty AM/PM at once, and Backspace then moves back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:30' },
          events: EVENTS,
        });
        at(mounted, 'dayPeriod').focus();
        await keyboard.press('Backspace');
        expect(texts(mounted)).toEqual(['02', '30', '']);
        expect(focusedType(mounted)).toBe('dayPeriod');
        await keyboard.press('Backspace');
        expect(focusedType(mounted)).toBe('minute');
        at(mounted, 'dayPeriod').focus();
        await keyboard.press('a');
        await keyboard.press('Delete');
        expect(texts(mounted)).toEqual(['02', '30', '']);
        expect(changes(mounted)).toEqual([null, '02:30', null]);
      },
      PHASE,
    );
  });

  group('stepping', () => {
    scenario(
      'an hour that goes round changes AM/PM, as in a native time',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '11:30' },
          events: EVENTS,
        });
        at(mounted, 'hour').focus();
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('12:30 PM');
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('01:30 PM');
        await keyboard.press('PageDown');
        expect(shown(mounted)).toBe('10:30 AM');
        expect(changes(mounted)).toEqual(['12:30', '13:30', '10:30']);
      },
      PHASE,
    );

    scenario(
      'the hour goes round at midnight, and the minute never changes the hour',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '23:59' },
          events: EVENTS,
        });
        at(mounted, 'minute').focus();
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('11:00 PM');
        await keyboard.press('ArrowDown');
        at(mounted, 'hour').focus();
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('12:59 AM');
        await keyboard.press('ArrowDown');
        expect(shown(mounted)).toBe('11:59 PM');
        await mounted.setProps({ hourCycle: 24 });
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('00:59');
        expect(changes(mounted)).toEqual([
          '23:00',
          '23:59',
          '00:59',
          '23:59',
          '00:59',
        ]);
      },
      PHASE,
    );

    scenario(
      'without AM or PM the hour goes round by itself, from 1 to 12',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: starts(), props: BASE });
        const hour = at(mounted, 'hour');
        hour.focus();
        await keyboard.press('ArrowDown');
        expect(hour.value).toBe('12');
        await keyboard.press('ArrowUp');
        expect(hour.value).toBe('01');
        await keyboard.press('ArrowDown');
        expect(hour.value).toBe('12');
        expect(at(mounted, 'dayPeriod').value).toBe('');
      },
      PHASE,
    );

    scenario(
      'an empty segment starts at its lowest or highest',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(4),
          props: { ...BASE, granularity: 'second' },
        });
        const first = async (type: TimeSegmentType, key: string) => {
          at(mounted, type).focus();
          await keyboard.press('Delete');
          await keyboard.press(key);
          return at(mounted, type).value;
        };
        const seen = async (type: TimeSegmentType) => [
          await first(type, 'ArrowUp'),
          await first(type, 'ArrowDown'),
          await first(type, 'PageUp'),
          await first(type, 'PageDown'),
        ];
        expect(await seen('hour')).toEqual(['01', '12', '01', '12']);
        expect(await seen('minute')).toEqual(['00', '59', '00', '59']);
        expect(await seen('second')).toEqual(['00', '59', '00', '59']);
        expect(await seen('dayPeriod')).toEqual(['AM', 'PM', 'AM', 'PM']);
        await mounted.setProps({ hourCycle: 24 });
        expect(await seen('hour')).toEqual(['00', '23', '00', '23']);
      },
      PHASE,
    );

    scenario(
      'Page Up and Down step 3 hours, 15 minutes and 15 seconds; Home and End go to the ends',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(4),
          props: { ...BASE, granularity: 'second', defaultValue: '22:50:10' },
        });
        const after = async (type: TimeSegmentType, key: string) => {
          at(mounted, type).focus();
          await keyboard.press(key);
          return shown(mounted);
        };
        expect(await after('hour', 'PageUp')).toBe('01:50:10 AM');
        expect(await after('minute', 'PageUp')).toBe('01:05:10 AM');
        expect(await after('second', 'PageDown')).toBe('01:05:55 AM');
        expect(await after('hour', 'End')).toBe('12:05:55 AM');
        expect(await after('hour', 'Home')).toBe('01:05:55 AM');
        expect(await after('minute', 'End')).toBe('01:59:55 AM');
        expect(await after('minute', 'Home')).toBe('01:00:55 AM');
        expect(await after('second', 'Home')).toBe('01:00:00 AM');
        expect(await after('dayPeriod', 'End')).toBe('01:00:00 PM');
        expect(await after('dayPeriod', 'Home')).toBe('01:00:00 AM');
      },
      PHASE,
    );

    scenario(
      'every arrow and page key changes AM to PM and back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '09:30' },
          events: EVENTS,
        });
        at(mounted, 'dayPeriod').focus();
        for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'PageUp']) {
          await keyboard.press(key);
        }
        expect(changes(mounted)).toEqual(['21:30', '09:30', '21:30', '09:30']);
      },
      PHASE,
    );
  });

  group('paste and copy', () => {
    scenario(
      'a paste takes a time, one of the language, or the time of a date',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: starts(), props: BASE });
        const paste = async (text: string) => {
          await empty(mounted, keyboard);
          at(mounted, 'minute').focus();
          clipboard('paste', at(mounted, 'minute'), text);
          return shown(mounted);
        };
        expect(await paste('14:30')).toBe('02:30 PM');
        // Two digits for the hour is how a value is written: 24 hours.
        expect(await paste('02:30')).toBe('02:30 AM');
        expect(await paste('2:30 PM')).toBe('02:30 PM');
        expect(await paste(' 2:30\u202fpm ')).toBe('02:30 PM');
        expect(await paste('12:15 AM')).toBe('12:15 AM');
        // Seconds that have no segment, and an offset, are dropped.
        expect(await paste('14:30:15')).toBe('02:30 PM');
        expect(await paste('2026-12-23T14:30:00Z')).toBe('02:30 PM');
        await mounted.setProps({ locale: 'ko' });
        expect(await paste('오후 2:45')).toBe('오후 02:45');
        await mounted.setProps({ locale: 'fi' });
        expect(await paste('9.05')).toBe('09.05');
      },
      PHASE,
    );

    scenario(
      'a paste without AM or PM fills the rest, and focus goes to what is missing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: BASE,
          events: EVENTS,
        });
        at(mounted, 'hour').focus();
        clipboard('paste', at(mounted, 'hour'), '2:30');
        expect(texts(mounted)).toEqual(['02', '30', '']);
        await expect.poll(() => focusedType(mounted)).toBe('dayPeriod');
        await keyboard.press('p');
        at(mounted, 'hour').focus();
        // The one that is there stays.
        clipboard('paste', at(mounted, 'hour'), '3:45');
        expect(shown(mounted)).toBe('03:45 PM');
        expect(focusedType(mounted)).toBe('hour');
        expect(changes(mounted)).toEqual(['14:30', '15:45']);
      },
      PHASE,
    );

    scenario(
      'other text, and a time that does not exist, change nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:30' },
          events: EVENTS,
        });
        at(mounted, 'hour').focus();
        for (const text of [
          '25:00',
          '12:60',
          '13:30 AM',
          '0:30 PM',
          '14',
          '1:2:3:4',
          'at 9:30',
          '2026-12-23',
          'noon',
        ]) {
          clipboard('paste', at(mounted, 'hour'), text);
          expect(shown(mounted), text).toBe('02:30 PM');
        }
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a copy takes the whole time as shown, and it can be pasted back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(4),
          props: { ...BASE, granularity: 'second', defaultValue: '14:30:05' },
        });
        const minute = at(mounted, 'minute');
        minute.focus();
        const text = clipboard('copy', minute);
        expect(text).toBe('02:30:05 PM');
        await empty(mounted, keyboard);
        clipboard('paste', minute, text);
        expect(mounted.state().value).toBe('14:30:05');
      },
      PHASE,
    );
  });

  group('value', () => {
    scenario(
      'seconds a value has are kept until an edit, and those it lacks are zero',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(4),
          props: { ...BASE, defaultValue: '14:30:15' },
          events: EVENTS,
        });
        expect(shown(mounted)).toBe('02:30 PM');
        expect(mounted.state().value).toBe('14:30:15');
        at(mounted, 'minute').focus();
        await keyboard.tab();
        expect(changes(mounted)).toEqual([]);
        at(mounted, 'minute').focus();
        await keyboard.press('ArrowUp');
        expect(changes(mounted)).toEqual(['14:31']);
        await mounted.setProps({ granularity: 'second' });
        expect(shown(mounted)).toBe('02:31:00 PM');
        at(mounted, 'second').focus();
        await keyboard.press('ArrowUp');
        expect(changes(mounted)).toEqual(['14:31', '14:31:01']);
      },
      PHASE,
    );

    scenario(
      'an answer with another time leaves the minutes that are typed since',
      async ({ mount, keyboard }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: starts(),
            props: { ...BASE, value: '13:30' },
            events: EVENTS,
          });
          at(mounted, 'hour').focus();
          await typeText(keyboard, '74');
          expect(changes(mounted)).toEqual(['19:30']);
          // Its owner is open until 5 PM.
          await mounted.setProps({ value: '17:00' });
          expect(shown(mounted)).toBe('05:4 PM');
          await typeText(keyboard, '5');
          expect(changes(mounted)).toEqual(['19:30', '17:45']);
        });
      },
      ANSWERED,
    );

    scenario(
      'an owner that writes the same time with seconds has answered: nothing is asked again',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, value: '14:30:00' },
          events: EVENTS,
        });
        at(mounted, 'minute').focus();
        await typeText(keyboard, '45');
        expect(changes(mounted)).toEqual(['14:45']);
        await mounted.setProps({ value: '14:45:00' });
        expect(shown(mounted)).toBe('02:45 PM');
        // Past the time a refused change is waited for.
        await new Promise((resolve) => setTimeout(resolve, 1200));
        expect(shown(mounted)).toBe('02:45 PM');
        // The same time typed again is no change.
        at(mounted, 'minute').focus();
        await typeText(keyboard, '45');
        expect(changes(mounted)).toEqual(['14:45']);
      },
      PHASE,
    );

    scenario(
      'text that is not a time counts as none',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, value: '24:00' },
        });
        for (const value of ['24:00', '9:30', '2026-12-23T09:30']) {
          await mounted.setProps({ value });
          expect(texts(mounted), value).toEqual(['', '', '']);
          expect(mounted.state().value, value).toBe(null);
        }
      },
      PHASE,
    );
  });

  group('limits', () => {
    scenario(
      'a time outside them is kept and invalid, however either is written',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(4, true),
          props: { ...BASE, minValue: '09:00:00', maxValue: '17:00' },
        });
        const problemOf = async (value: string) => {
          await mounted.setProps({ value });
          const { problem, isInvalid } = mounted.state();
          expect(isInvalid).toBe(problem !== null);
          expect(mounted.part('error').hidden).toBe(problem === null);
          return problem;
        };
        expect(await problemOf('09:00')).toBe(null);
        expect(await problemOf('08:59')).toBe('rangeUnderflow');
        expect(await problemOf('17:00:00')).toBe(null);
        expect(await problemOf('17:01')).toBe('rangeOverflow');
        await mounted.setProps({ granularity: 'second' });
        expect(await problemOf('17:00:01')).toBe('rangeOverflow');
      },
      PHASE,
    );

    scenario(
      'a lowest later than the highest goes over midnight',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, minValue: '22:00', maxValue: '06:00' },
        });
        const problems: unknown[] = [];
        for (const value of ['22:00', '00:00', '06:00', '06:01', '21:59']) {
          await mounted.setProps({ value });
          problems.push(mounted.state().problem);
        }
        expect(problems).toEqual([
          null,
          null,
          null,
          'rangeUnderflow',
          'rangeUnderflow',
        ]);
      },
      PHASE,
    );
  });

  group('states', () => {
    scenario(
      'a disabled one takes no focus, and a read-only one no change',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:30', isDisabled: true },
          events: EVENTS,
        });
        await pointer.click(mounted.part('label'));
        await pointer.click(mounted.part('wrapper'));
        expect(focusedType(mounted)).toBe(undefined);
        await mounted.setProps({ isDisabled: false, isReadOnly: true });
        at(mounted, 'hour').focus();
        for (const key of ['1', 'a', 'ArrowUp', 'Home', 'Delete']) {
          await keyboard.press(key);
        }
        clipboard('paste', at(mounted, 'hour'), '10:00');
        expect(shown(mounted)).toBe('02:30 PM');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press on the label focuses the first empty segment, else the first',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: starts(), props: BASE });
        await pointer.click(mounted.part('label'));
        expect(focusedType(mounted)).toBe('hour');
        await typeText(keyboard, '930');
        await pointer.click(mounted.part('label'));
        expect(focusedType(mounted)).toBe('dayPeriod');
        await keyboard.press('a');
        await pointer.click(mounted.part('label'));
        expect(focusedType(mounted)).toBe('hour');
      },
      PHASE,
    );
  });

  group('native forms', () => {
    scenario(
      'submits the time under the name, takes what is typed first, and resets',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(starts()),
          props: { ...BASE, defaultValue: '14:30', name: 'start' },
        });
        const form = mounted.container.querySelector('form')!;
        const sent: unknown[] = [];
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          sent.push(new FormData(form).get('start'));
        });
        at(mounted, 'minute').focus();
        await keyboard.press('Enter');
        await keyboard.press('5');
        await keyboard.press('Enter');
        expect(sent).toEqual(['14:30', '14:05']);
        await keyboard.press('Delete');
        expect(new FormData(form).get('start')).toBe('');
        await pointer.click(byId(mounted, 'reset'));
        await expect.poll(() => shown(mounted)).toBe('02:30 PM');
        expect(new FormData(form).get('start')).toBe('14:30');
      },
      PHASE,
    );

    scenario(
      'the form keeps the changed value when the app renders again with the same props',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(starts()),
          props: { ...BASE, defaultValue: '14:30', name: 'start' },
        });
        const form = mounted.container.querySelector('form')!;
        const sent = () => new FormData(form).get('start');
        at(mounted, 'minute').focus();
        await typeText(keyboard, '45');
        expect(sent()).toBe('14:45');
        await mounted.setProps({});
        expect(sent()).toBe('14:45');
      },
      PHASE,
    );
  });

  group('render counts', () => {
    scenario(
      'typing, stepping, pasting and clearing render nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: starts(),
          props: BASE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        at(mounted, 'hour').focus();
        await typeText(keyboard, '1130a');
        at(mounted, 'hour').focus();
        await keyboard.press('ArrowUp');
        clipboard('paste', at(mounted, 'hour'), '16:15');
        await keyboard.press('Delete');
        expect(changes(mounted)).toEqual(['11:30', '12:30', '16:15', null]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('announcements', () => {
    /** NVDA reads a number's change itself, and would say it twice. */
    const onApple = (...said: string[]) => (isApple() ? said : []);

    scenario(
      'an hour that changes AM/PM is said with it; another only where the reader does not read it',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '10:30' },
        });
        at(mounted, 'hour').focus();
        const heard = await listen();
        await keyboard.press('ArrowUp');
        await settle();
        const first = onApple('assertive: 11 AM');
        expect(await heard()).toEqual(first);
        await keyboard.press('ArrowUp');
        await expect.poll(heard).toEqual([...first, 'assertive: 12 PM']);
      },
      PHASE,
    );

    scenario(
      'an hour of 24 is said as the one it became',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({ template: starts(), props: BASE });
        at(mounted, 'hour').focus();
        const heard = await listen();
        await typeText(keyboard, '13');
        await expect
          .poll(heard)
          .toEqual([...onApple('assertive: 1'), 'assertive: 1 PM']);
      },
      PHASE,
    );

    scenario(
      'AM or PM set from another segment is said, once and only when it changes',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '10:30' },
        });
        at(mounted, 'minute').focus();
        const heard = await listen();
        await keyboard.press('p');
        await expect.poll(heard).toEqual(['assertive: PM']);
        await keyboard.press('p');
        await settle();
        expect(await heard()).toEqual(['assertive: PM']);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the group and each segment with its value',
      async ({ mount, spoken }) => {
        await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:05' },
        });
        const phrases = await spoken();
        expect(phrases).toContain('group, Starts at');
        expect(phrases).toContain(
          'spinbutton, hour, max value 12, min value 1, current value 2 PM',
        );
        expect(phrases).toContain(
          'spinbutton, minute, max value 59, min value 0, current value 5',
        );
        expect(phrases).toContain(
          'spinbutton, AM/PM, max value 1, min value 0, current value PM',
        );
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    scenario(
      'lists the field with its value, and sets and clears it for an agent, rendering nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: starts(),
          props: { ...BASE, defaultValue: '14:30' },
          events: EVENTS,
        });
        const listed = createAgent()
          .snapshot()
          .filter(({ component }) => component === 'time-input');
        expect(listed).toHaveLength(1);
        expect(listed[0]).toMatchObject({
          label: 'Starts at',
          value: '14:30',
          actions: ['setValue', 'clear'],
        });
        const renders = mounted.renderCount();
        const act = async (action: string, ...args: unknown[]) =>
          (
            await createAgent().act({
              steps: [
                { ref: 'Starts at', action, ...(args.length ? { args } : {}) },
              ],
            })
          ).ok;
        expect(await act('setValue', '09:15')).toBe(true);
        expect(shown(mounted)).toBe('09:15 AM');
        expect(await act('setValue', '24:15')).toBe(false);
        expect(await act('clear')).toBe(true);
        expect(texts(mounted)).toEqual(['', '', '']);
        expect(changes(mounted)).toEqual(['09:15', null]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    const NEEDS = { ...PHASE, needs: ['screenReader'] } as const;

    scenario(
      'Tab reads the hour in its field, then the minute, then AM/PM',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(starts()),
          props: { ...BASE, defaultValue: '14:30' },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        const hour = await screenReader.spoken();
        expect.soft(hour).toMatch(/Starts at/);
        expect.soft(hour).toMatch(/hour/);
        expect.soft(hour).toMatch(/2/);
        await screenReader.press('Tab');
        const minute = await screenReader.spoken();
        expect.soft(minute).toMatch(/minute/);
        expect.soft(minute).toMatch(/30/);
        await screenReader.press('Tab');
        const period = await screenReader.spoken();
        expect.soft(period).toMatch(/AM\/PM|AM PM|AM slash PM/i);
      },
      NEEDS,
    );

    scenario(
      'an hour that goes past noon is read with PM, once',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(starts()),
          props: { ...BASE, defaultValue: '11:30' },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.spoken();
        await screenReader.press('ArrowUp');
        const heard = await screenReader.spoken();
        expect.soft(heard).toMatch(/12\s?PM/i);
        expect.soft(heard.match(/PM/gi) ?? []).toHaveLength(1);
        expect(mounted.state().value).toBe('12:30');
      },
      NEEDS,
    );

    scenario(
      'an arrow in AM/PM reads the other one, each time',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(starts()),
          props: { ...BASE, defaultValue: '09:30' },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        for (let count = 0; count < 3; count++) {
          await screenReader.press('Tab');
          await screenReader.spoken();
        }
        await screenReader.press('ArrowUp');
        expect.soft(await screenReader.spoken()).toMatch(/PM/i);
        expect(mounted.state().value).toBe('21:30');
        // A reader may say only the first change.
        await screenReader.press('ArrowUp');
        expect.soft(await screenReader.spoken()).toMatch(/AM/i);
        expect(mounted.state().value).toBe('09:30');
      },
      NEEDS,
    );

    scenario(
      'PM typed in the hour is read',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(starts()),
          props: { ...BASE, defaultValue: '09:30' },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.spoken();
        await screenReader.type('p');
        expect.soft(await screenReader.spoken()).toMatch(/PM/i);
        expect(mounted.state().value).toBe('21:30');
      },
      NEEDS,
    );
  });
});

/** TimeField in UniAria's Form: what the form says of a time. */
export const timeFieldFormConformance = defineConformance<FormProps, FormState>(
  'form',
  ({ scenario, group }) => {
    group('time field', () => {
      type MountedForm = Mounted<FormProps, FormState>;
      const FIELD: TemplateNode = h(
        'div',
        { part: 'root' },
        h('span', { part: 'label' }, 'Starts at'),
        h(
          'div',
          { part: 'wrapper' },
          ...[0, 1, 2].map((index) =>
            h('input', { part: 'segment', 'data-key': String(index) }),
          ),
        ),
        h('input', { part: 'hiddenInput', type: 'hidden' }),
        h('p', { part: 'error' }, h('span', { part: 'errorText' })),
      );
      const meeting = (props: Readonly<Record<string, unknown>> = {}) =>
        h(
          'form',
          { part: 'root', 'aria-label': 'Meeting' },
          nested(COMPONENT, { ...BASE, name: 'start', ...props }, FIELD),
          h('button', { type: 'submit', id: 'submit' }, 'Save'),
          h('input', { id: 'after', 'aria-label': 'After' }),
        );
      const message = (mounted: MountedForm) =>
        mounted.container.querySelector<HTMLElement>(
          partSelector(COMPONENT, 'errorText'),
        )!.textContent;
      const part = (mounted: MountedForm, type: TimeSegmentType) =>
        segment(mounted, COMPONENT, type);

      scenario(
        'half a time fails the submit, and focus goes to its first empty segment',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({ template: meeting() });
          part(mounted, 'hour').focus();
          await typeText(keyboard, '230');
          await pointer.click(byId(mounted, 'submit'));
          await expect.poll(() => message(mounted)).toBe('Enter a valid time');
          const period = part(mounted, 'dayPeriod');
          await expect
            .poll(() => period.ownerDocument.activeElement)
            .toBe(period);
          await keyboard.press('p');
          expect(mounted.state().values).toEqual({ start: '14:30' });
          await expect.poll(() => message(mounted)).toBe('');
        },
        PHASE,
      );

      scenario(
        'names the limit when focus leaves the field',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: meeting({ minValue: '09:00', maxValue: '17:00' }),
          });
          part(mounted, 'hour').focus();
          await typeText(keyboard, '830a');
          byId(mounted, 'after').focus();
          await expect.poll(() => message(mounted)).toMatch(/9:00/);
          part(mounted, 'hour').focus();
          await typeText(keyboard, '10');
          byId(mounted, 'after').focus();
          await expect.poll(() => message(mounted)).toBe('');
        },
        PHASE,
      );
    });
  },
);
