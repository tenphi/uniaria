/**
 * DatePicker conformance, step B, from the specs approved by @tenphi on
 * 2026-12-23 (`packages/core/src/components/date-picker/spec.md` and
 * `packages/core/src/components/dates.md`): a range, whose two dates are one
 * row of segments and one pair in the calendar; what is wrong with one, and
 * which end shows it; a date with a time, where a picked day keeps the time
 * that was typed; the clear button and presets; a Form, spoken output and the
 * agent bridge.
 *
 * Phase 47, 80 for an owner that answers late while segments are typed in, and
 * 84 for one that does while a range is picked. Every scenario here is skipped
 * until the implementation raises the adapters to it.
 *
 * Every scenario sets `today` and `locale`. Today is Wednesday, December 23,
 * 2026. A range's end starts at place 3, and at 7 with a time.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect, vi } from 'vitest';

import { dateNameOf } from '../calendar/fixtures';
import type { FormProps, FormState } from '../form/types';
import type { FullDatePickerProps, FullDatePickerState } from './types';

type MountedPicker = Mounted<FullDatePickerProps, FullDatePickerState>;
type AnyMounted = Pick<MountedPicker, 'container'>;

const PHASE = { phase: 47 } as const;
/** An answer to an earlier change, with another value than the one asked for (#717). */
const ANSWERED = { phase: 80 } as const;
/** An answer to an earlier change, between the two presses of a range (#737). */
const HALF_PICKED = { phase: 84 } as const;

const COMPONENT = 'date-picker';
const EVENTS = ['valueChange', 'openChange'];

const TODAY = '2026-12-23';
const START = '2026-12-15';
const END = '2026-12-18';
const BASE = { today: TODAY, locale: 'en-US' } as const;
const RANGE = { ...BASE, selectionMode: 'range' } as const;
const WITH_RANGE = { ...RANGE, defaultValue: [START, END] } as const;
const TIME = { ...BASE, granularity: 'minute' } as const;

const range = (length: number, from = 0) =>
  Array.from({ length }, (_, index) => from + index);

interface PickerOptions {
  /** Places per date: 3, or 6 with a time. */
  readonly places?: number;
  /** The end's first place; without it, there is no end. */
  readonly end?: number;
  readonly presets?: readonly string[];
  readonly hasError?: boolean;
}

/** A date picker "Trip", with a clear button. */
function trip({
  places = 3,
  end,
  presets = [],
  hasError = false,
}: PickerOptions = {}): TemplateElement {
  const key = (index: number) => ({ 'data-key': String(index) });
  const segments = (from: number) =>
    range(places, from).flatMap((index) => [
      h('input', { part: 'segment', ...key(index), style: 'width: 20px' }),
      h('span', { part: 'separator', ...key(index) }),
    ]);
  return h(
    'div',
    { part: 'root' },
    h('span', { part: 'label' }, 'Trip'),
    h(
      'div',
      {
        part: 'wrapper',
        // Narrower than the page, which would else scroll sideways to the
        // button and open the popover off the screen.
        style:
          'display: flex; flex-wrap: wrap; width: 360px; padding: 10px; gap: 10px',
      },
      h('span', { part: 'startInput' }, ...segments(0)),
      ...(end === undefined
        ? []
        : [h('span', { part: 'endInput' }, ...segments(end))]),
      h('button', { part: 'clear' }, '×'),
      h('button', { part: 'trigger' }, '▾'),
    ),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
    ...(end === undefined
      ? []
      : [h('input', { part: 'endHiddenInput', type: 'hidden' })]),
    ...(hasError
      ? [h('p', { part: 'error' }, h('span', { part: 'errorText' }))]
      : []),
    h(
      'div',
      { part: 'popover', style: 'margin: 0; padding: 10px' },
      h(
        'div',
        { part: 'calendar' },
        h('button', { part: 'previous' }, '‹'),
        h('h2', { part: 'heading' }),
        h('button', { part: 'next' }, '›'),
        h(
          'table',
          { part: 'grid', ...key(0) },
          h(
            'tbody',
            {},
            ...range(6).map((week) =>
              h(
                'tr',
                { part: 'week', ...key(week) },
                ...range(7, week * 7).map((place) =>
                  h(
                    'td',
                    { part: 'day', ...key(place) },
                    h('span', { part: 'dayNumber', ...key(place) }),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
      ...presets.map((name) =>
        h('button', { part: 'preset', 'data-key': name }, name),
      ),
    ),
  );
}

const between = (node: TemplateNode): TemplateNode[] => [
  h('input', { id: 'before', 'aria-label': 'Before' }),
  node,
  h('input', { id: 'after', 'aria-label': 'After' }),
];

const byId = (mounted: AnyMounted, id: string) =>
  mounted.container.querySelector<HTMLElement>(`#${id}`)!;

function item(
  mounted: AnyMounted,
  part: string,
  key: string | number,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

const segment = (mounted: AnyMounted, place: number) =>
  item(mounted, 'segment', place) as HTMLInputElement;

/** What a date's segments show, by its first place. */
const shown = (mounted: AnyMounted, from = 0, length = 3) =>
  range(length, from)
    .map((place) => segment(mounted, place).value)
    .join('/');

function day(mounted: MountedPicker, date: string): HTMLElement {
  const place = mounted.state().dates.indexOf(date);
  if (place < 0) throw new Error(`${date} isn't shown.`);
  return item(mounted, 'day', place);
}

const active = (mounted: AnyMounted) =>
  mounted.container.ownerDocument.activeElement as HTMLElement | null;

const focusedDay = (mounted: AnyMounted): string | null => {
  const element = active(mounted);
  return element?.dataset.element === 'Day' ? dateNameOf(element) : null;
};

const changes = (mounted: MountedPicker, name = 'valueChange') =>
  mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);

const isShown = (mounted: AnyMounted) =>
  mounted.container
    .querySelector<HTMLElement>(partSelector(COMPONENT, 'popover'))!
    .checkVisibility();

const closed = (mounted: AnyMounted) =>
  expect.poll(() => isShown(mounted)).toBe(false);

async function open(
  mounted: AnyMounted,
  keyboard: KeyboardInput,
): Promise<void> {
  mounted.container
    .querySelector<HTMLElement>(partSelector(COMPONENT, 'trigger'))!
    .focus();
  await keyboard.press('Enter');
  await expect.poll(() => focusedDay(mounted)).not.toBeNull();
}

async function typeText(keyboard: KeyboardInput, text: string): Promise<void> {
  for (const char of text) await keyboard.press(char);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The places that show as invalid. */
const invalidPlaces = (mounted: MountedPicker) =>
  mounted
    .parts('segment')
    .filter((each) => each.getAttribute('aria-invalid') === 'true')
    .map((each) => Number(each.dataset.key));

const selectedDays = (mounted: MountedPicker) =>
  mounted
    .parts('day')
    .filter((each) => each.getAttribute('aria-selected') === 'true')
    .map((each) => mounted.state().dates[Number(each.dataset.key)]);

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

export const datePickerFullConformance = defineConformance<
  FullDatePickerProps,
  FullDatePickerState
>(COMPONENT, ({ scenario, group }) => {
  group('a range', () => {
    const TEMPLATE = trip({ end: 3 });

    scenario(
      'is a group per date, named by what it is, in the group of the field',
      async ({ mount }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...WITH_RANGE, name: 'trip' },
        });
        expect(mounted.part('wrapper').getAttribute('role')).toBe('group');
        expect(mounted.part('wrapper').hasAttribute('data-range')).toBe(true);
        expect(mounted.part().hasAttribute('data-range')).toBe(true);
        for (const [part, name] of [
          ['startInput', 'Start date'],
          ['endInput', 'End date'],
        ] as const) {
          expect(mounted.part(part).getAttribute('role')).toBe('group');
          expect(mounted.part(part).ariaLabel).toBe(name);
        }
        expect([shown(mounted), shown(mounted, 3)]).toEqual([
          '12/15/2026',
          '12/18/2026',
        ]);
        const [first, second] = ['hiddenInput', 'endHiddenInput'].map(
          (part) => mounted.part(part) as HTMLInputElement,
        );
        expect([first!.name, first!.value]).toEqual(['trip', START]);
        expect([second!.name, second!.value]).toEqual(['trip', END]);
        expect(mounted.part('trigger').ariaLabel).toBe(
          'Choose date, Tuesday, December 15 – Friday, December 18, 2026',
        );
        await mounted.setProps({ startLabel: 'From', endLabel: 'To' });
        expect(mounted.part('startInput').ariaLabel).toBe('From');
        expect(mounted.part('endInput').ariaLabel).toBe('To');
      },
      PHASE,
    );

    scenario(
      'is typed as one row: a full start goes on to the end, and Backspace and the arrows go back; nothing renders',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: RANGE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        segment(mounted, 0).focus();
        await typeText(keyboard, '12152026');
        expect(active(mounted)).toBe(segment(mounted, 3));
        // Half a range is a pair with a missing end.
        expect(changes(mounted)).toEqual([[START, null]]);
        await keyboard.press('Backspace');
        expect(active(mounted)).toBe(segment(mounted, 2));
        await keyboard.press('ArrowRight');
        expect(active(mounted)).toBe(segment(mounted, 3));
        await keyboard.press('ArrowLeft');
        expect(active(mounted)).toBe(segment(mounted, 2));
        await keyboard.press('ArrowRight');
        await typeText(keyboard, '12182026');
        expect(changes(mounted)).toEqual([
          [START, null],
          [START, END],
        ]);
        expect(active(mounted)).toBe(segment(mounted, 5));
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'typing one date leaves the other, and an empty range is null',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: WITH_RANGE,
          events: EVENTS,
        });
        segment(mounted, 4).focus();
        await typeText(keyboard, '20');
        expect(changes(mounted)).toEqual([[START, '2026-12-20']]);
        expect(shown(mounted)).toBe('12/15/2026');
        for (const place of range(6)) {
          segment(mounted, place).focus();
          await keyboard.press('Delete');
        }
        expect(changes(mounted).slice(1)).toEqual([[null, '2026-12-20'], null]);
      },
      PHASE,
    );

    scenario(
      'is picked with two presses: one change with both, and it closes then',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: WITH_RANGE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe('Tuesday, December 15, 2026');
        expect(selectedDays(mounted)).toEqual([
          START,
          '2026-12-16',
          '2026-12-17',
          END,
        ]);
        await pointer.click(day(mounted, '2026-12-10'));
        expect(mounted.part('calendar').hasAttribute('data-selecting')).toBe(
          true,
        );
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        expect(changes(mounted)).toEqual([]);
        // The segments show the value until there is another one.
        expect(shown(mounted)).toBe('12/15/2026');
        await pointer.click(day(mounted, '2026-12-08'));
        await closed(mounted);
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-10']]);
        expect([shown(mounted), shown(mounted, 3)]).toEqual([
          '12/08/2026',
          '12/10/2026',
        ]);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'Escape drops a first end, then closes; one left behind is gone on the next opening',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...WITH_RANGE },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        expect(mounted.part('calendar').hasAttribute('data-selecting')).toBe(
          true,
        );
        await keyboard.press('Escape');
        expect(isShown(mounted)).toBe(true);
        expect(mounted.part('calendar').hasAttribute('data-selecting')).toBe(
          false,
        );
        await keyboard.press('Enter');
        await mounted.call('close');
        await closed(mounted);
        await open(mounted, keyboard);
        expect(mounted.part('calendar').hasAttribute('data-selecting')).toBe(
          false,
        );
        expect(selectedDays(mounted)).toHaveLength(4);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'one typed in reverse is kept and invalid, the calendar selects nothing, and the button names no date',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...RANGE, defaultValue: [END, START] },
        });
        expect([shown(mounted), shown(mounted, 3)]).toEqual([
          '12/18/2026',
          '12/15/2026',
        ]);
        expect(mounted.state()).toMatchObject({
          value: [END, START],
          problem: 'rangeReversed',
          isInvalid: true,
        });
        expect(invalidPlaces(mounted)).toEqual(range(6));
        expect(mounted.part('trigger').ariaLabel).toBe('Choose date');
        await open(mounted, keyboard);
        expect(selectedDays(mounted)).toEqual([]);
        await keyboard.press('Escape');
        await closed(mounted);
        segment(mounted, 1).focus();
        await typeText(keyboard, '10');
        expect(mounted.state().problem).toBeNull();
        expect(invalidPlaces(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'only the date that is at fault shows as invalid',
      async ({ mount }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...WITH_RANGE, maxValue: '2026-12-16' },
        });
        expect(mounted.state().problem).toBe('rangeOverflow');
        expect(invalidPlaces(mounted)).toEqual([3, 4, 5]);
        await mounted.setProps({
          maxValue: undefined,
          unavailableDates: [START],
        });
        expect(mounted.state().problem).toBe('unavailable');
        expect(invalidPlaces(mounted)).toEqual([0, 1, 2]);
      },
      PHASE,
    );

    scenario(
      'one that is too short, too long or runs over an unavailable day is invalid',
      async ({ mount }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...WITH_RANGE, minDays: 5 },
        });
        expect(mounted.state().problem).toBe('tooShort');
        await mounted.setProps({ minDays: undefined, maxDays: 3 });
        expect(mounted.state().problem).toBe('tooLong');
        // Both ends count: these are four days.
        await mounted.setProps({ minDays: 4, maxDays: 4 });
        expect(mounted.state().problem).toBeNull();
        await mounted.setProps({ unavailableDates: ['2026-12-16'] });
        expect(mounted.state().problem).toBe('unavailable');
        expect(invalidPlaces(mounted)).toEqual(range(6));
        await mounted.setProps({ allowsUnavailableInRange: true });
        expect(mounted.state().problem).toBeNull();
      },
      PHASE,
    );

    scenario(
      'opens on the end when the start is missing, and shows the month of the date typed last',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: {
            ...RANGE,
            defaultValue: [null, '2027-02-03'],
            shouldOpenOnPress: true,
          },
        });
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe('Wednesday, February 3, 2027');
        await keyboard.press('Escape');
        await closed(mounted);
        segment(mounted, 0).focus();
        await typeText(keyboard, '01042027');
        await expect.poll(() => mounted.state().month).toBe('2027-01');
        await typeText(keyboard, '03');
        await expect.poll(() => mounted.state().month).toBe('2027-03');
      },
      PHASE,
    );

    scenario(
      'digits typed after a pick that is on its way build on that pick',
      async ({ mount, keyboard }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: TEMPLATE,
            props: { ...RANGE, value: [START, END] },
            events: EVENTS,
          });
          await open(mounted, keyboard);
          await keyboard.press('Enter');
          await keyboard.press('ArrowRight');
          await keyboard.press('Enter');
          await closed(mounted);
          segment(mounted, 5).focus();
          await typeText(keyboard, '20');
          await mounted.setProps({ value: [START, '2026-12-16'] });
          expect(shown(mounted, 3)).toBe('12/16/20');
          await typeText(keyboard, '27');
          expect(changes(mounted).at(-1)).toEqual([START, '2027-12-16']);
        });
      },
      ANSWERED,
    );

    scenario(
      'an answer to one date leaves the digits typed in the other',
      async ({ mount, keyboard }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: TEMPLATE,
            props: { ...RANGE, value: [START, END] },
            events: EVENTS,
          });
          segment(mounted, 4).focus();
          await typeText(keyboard, '28');
          segment(mounted, 1).focus();
          await typeText(keyboard, '2');
          expect(changes(mounted)).toEqual([[START, '2026-12-28']]);
          // Its owner keeps ranges short, and moves the start.
          await mounted.setProps({ value: ['2027-01-20', '2027-01-28'] });
          expect(shown(mounted)).toBe('01/2/2027');
          expect(shown(mounted, 3)).toBe('01/28/2027');
        });
      },
      ANSWERED,
    );

    scenario(
      'one half picked keeps its first day as an earlier change is answered, and gives way to a value of its owner',
      async ({ mount, keyboard, pointer }) => {
        const isHalf = (mounted: MountedPicker) =>
          mounted.part('calendar').hasAttribute('data-selecting');
        await inTime(async () => {
          const mounted = await mount({
            template: TEMPLATE,
            props: { ...RANGE, value: [START, END] },
            events: EVENTS,
          });
          segment(mounted, 1).focus();
          await typeText(keyboard, '14');
          expect(changes(mounted)).toEqual([['2026-12-14', END]]);
          await open(mounted, keyboard);
          await pointer.click(day(mounted, '2026-12-08'));
          await mounted.setProps({ value: ['2026-12-14', END] });
          expect(shown(mounted)).toBe('12/14/2026');
          expect(isHalf(mounted)).toBe(true);
          await pointer.click(day(mounted, '2026-12-10'));
          expect(changes(mounted).at(-1)).toEqual(['2026-12-08', '2026-12-10']);
          await mounted.setProps({ value: ['2026-12-08', '2026-12-10'] });
          await closed(mounted);
          // Nothing waits for an answer now.
          await open(mounted, keyboard);
          await pointer.click(day(mounted, '2026-12-21'));
          expect(isHalf(mounted)).toBe(true);
          await mounted.setProps({ value: [START, END] });
          expect(isHalf(mounted)).toBe(false);
        });
      },
      HALF_PICKED,
    );

    scenario(
      'one its owner brings late shows then, both dates at once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...RANGE, value: [START, END] },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual([[START, '2026-12-16']]);
        expect(shown(mounted, 3)).toBe('12/18/2026');
        await pause(300);
        await mounted.setProps({ value: [START, '2026-12-16'] });
        expect(shown(mounted, 3)).toBe('12/16/2026');
      },
      PHASE,
    );

    scenario(
      'in a form it submits both under one name, start first, resets, and Enter submits it as one field',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h('form', {}, TEMPLATE),
          props: { ...WITH_RANGE, name: 'trip' },
        });
        const form = mounted.container.querySelector('form')!;
        const sent: unknown[] = [];
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          sent.push(new FormData(form).getAll('trip'));
        });
        segment(mounted, 4).focus();
        await typeText(keyboard, '20');
        await keyboard.press('Enter');
        expect(sent).toEqual([[START, '2026-12-20']]);
        segment(mounted, 3).focus();
        await keyboard.press('Delete');
        await keyboard.press('Enter');
        // A missing date keeps its place.
        expect(sent[1]).toEqual([START, '']);
        form.reset();
        await expect.poll(() => shown(mounted, 3)).toBe('12/18/2026');
        await pause(50);
        expect(shown(mounted)).toBe('12/15/2026');
      },
      PHASE,
    );
  });

  group('a date with a time', () => {
    const TEMPLATE = trip({ places: 6 });

    scenario(
      'a picked day gets the default time, and stays open for another',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...TIME, defaultTime: '09:30' },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([`${TODAY}T09:30`]);
        expect(shown(mounted, 0, 6)).toBe('12/23/2026/09/30/AM');
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        expect(mounted.state().value).toBe('2026-12-24T09:30');
        await mounted.setProps({ shouldCloseOnSelect: true });
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await closed(mounted);
      },
      PHASE,
    );

    scenario(
      'a picked day keeps the time that is there, and without a default it is midnight',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...TIME, defaultValue: `${START}T14:45` },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe('Tuesday, December 15, 2026');
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual(['2026-12-16T14:45']);
        await mounted.call('clear');
        await keyboard.press('Enter');
        expect(changes(mounted).at(-1)).toBe('2026-12-16T00:00');
      },
      PHASE,
    );

    scenario(
      'a typed hour without AM or PM stays, neither is guessed, and there is no value yet',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...TIME, defaultTime: '10:15' },
          events: EVENTS,
        });
        segment(mounted, 3).focus();
        await keyboard.press('3');
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        await expect.poll(() => shown(mounted, 0, 6)).toBe('12/23/2026/03/15/');
        expect(mounted.state()).toMatchObject({
          value: null,
          isPartial: true,
          problem: 'badInput',
        });
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('Escape');
        await closed(mounted);
        segment(mounted, 5).focus();
        await keyboard.press('p');
        expect(changes(mounted)).toEqual([`${TODAY}T15:15`]);
      },
      PHASE,
    );

    scenario(
      'a limit with a time covers its day in the calendar, and the time decides whether a pick is valid',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: TEMPLATE,
          props: { ...TIME, minValue: `${TODAY}T12:00` },
        });
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        expect(mounted.state()).toMatchObject({
          value: `${TODAY}T00:00`,
          problem: 'rangeUnderflow',
        });
      },
      PHASE,
    );

    scenario(
      'a range takes a time for each date, counts from place 7, and the time says what is reversed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: trip({ places: 6, end: 7 }),
          props: {
            ...TIME,
            selectionMode: 'range',
            defaultTime: ['08:00', '23:59'],
          },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([
          [`${TODAY}T08:00`, `${TODAY}T23:59`],
        ]);
        expect(shown(mounted, 7, 6)).toBe('12/23/2026/11/59/PM');
        await keyboard.press('Escape');
        await closed(mounted);
        segment(mounted, 10).focus();
        await keyboard.press('7');
        segment(mounted, 12).focus();
        await keyboard.press('a');
        expect(mounted.state()).toMatchObject({
          value: [`${TODAY}T08:00`, `${TODAY}T07:59`],
          problem: 'rangeReversed',
        });
      },
      PHASE,
    );

    scenario(
      'an empty segment starts at the picker’s today',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: trip(),
          props: { ...BASE, today: '2031-07-09' },
        });
        for (const place of range(3)) {
          segment(mounted, place).focus();
          await keyboard.press('ArrowUp');
        }
        expect(mounted.state().value).toBe('2031-07-09');
      },
      PHASE,
    );
  });

  group('the clear button', () => {
    scenario(
      'shows once something is typed, empties the segments and goes to the first one, opening nothing',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: trip({ end: 3 }),
          props: { ...RANGE, shouldOpenOnPress: true, clearLabel: 'Empty it' },
          events: EVENTS,
        });
        const clear = mounted.part('clear');
        expect(clear.hidden).toBe(true);
        expect(clear.ariaLabel).toBe('Empty it');
        expect(clear.getAttribute('tabindex')).toBe('-1');
        segment(mounted, 3).focus();
        await keyboard.press('5');
        expect(clear.hidden).toBe(false);
        await keyboard.press('Escape');
        await closed(mounted);
        await pointer.click(clear);
        expect(shown(mounted, 3)).toBe('//');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 0));
        expect(clear.hidden).toBe(true);
        await pause(100);
        expect(isShown(mounted)).toBe(false);
        // Half a date was no value.
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'reports null once; clear() does too and moves no focus',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between(trip({ end: 3 })),
          props: WITH_RANGE,
          events: EVENTS,
        });
        await pointer.click(mounted.part('clear'));
        expect(changes(mounted)).toEqual([null]);
        await mounted.setProps({ value: [START, END] });
        mounted.clearEvents();
        byId(mounted, 'after').focus();
        await mounted.call('clear');
        expect(changes(mounted)).toEqual([null]);
        expect(active(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );

    scenario(
      'is hidden while read-only or disabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: trip(),
          props: { ...BASE, defaultValue: START },
        });
        const clear = mounted.part('clear');
        expect(clear.hidden).toBe(false);
        await mounted.setProps({ isReadOnly: true });
        expect(clear.hidden).toBe(true);
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        expect(clear.hidden).toBe(true);
      },
      PHASE,
    );
  });

  group('presets', () => {
    const KEYS = ['week', 'past'];
    const PRESETS = [
      {
        key: 'week',
        value: (today: string) => ['2026-12-17', today] as const,
      },
      { key: 'past', value: ['2026-11-01', '2026-11-30'] as const },
    ];

    scenario(
      'a press sets the range and closes; the one that is the value is pressed',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: trip({ end: 3, presets: KEYS }),
          props: { ...RANGE, presets: PRESETS },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        const week = item(mounted, 'preset', 'week');
        expect(week.getAttribute('type')).toBe('button');
        expect(week.ariaPressed).toBe('false');
        await pointer.click(week);
        await closed(mounted);
        expect(changes(mounted)).toEqual([['2026-12-17', TODAY]]);
        expect(shown(mounted, 3)).toBe('12/23/2026');
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
        expect(week.ariaPressed).toBe('true');
        expect(item(mounted, 'preset', 'past').ariaPressed).toBe('false');
        // Typed by hand, it is the same value.
        segment(mounted, 1).focus();
        await typeText(keyboard, '16');
        expect(week.ariaPressed).toBe('false');
      },
      PHASE,
    );

    scenario(
      'Enter works too, and Tab reaches them in the open popover',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: trip({ end: 3, presets: KEYS }),
          props: { ...RANGE, presets: PRESETS },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.tab();
        expect(active(mounted)).toBe(item(mounted, 'preset', 'week'));
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual([['2026-12-17', TODAY]]);
      },
      PHASE,
    );

    scenario(
      'one that breaks a rule is disabled',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: trip({ end: 3, presets: KEYS }),
          props: { ...RANGE, presets: PRESETS, maxDays: 7 },
        });
        await open(mounted, keyboard);
        const isOff = (key: string) =>
          (item(mounted, 'preset', key) as HTMLButtonElement).disabled;
        expect([isOff('week'), isOff('past')]).toEqual([false, true]);
        await mounted.setProps({ maxDays: undefined, minValue: '2026-12-01' });
        expect([isOff('week'), isOff('past')]).toEqual([false, true]);
        await mounted.setProps({ minValue: undefined });
        expect([isOff('week'), isOff('past')]).toEqual([false, false]);
      },
      PHASE,
    );

    scenario(
      'one without a time gets the default one and closes, unless the consumer keeps it open',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: trip({ places: 6, presets: ['now', 'late'] }),
          props: {
            ...TIME,
            defaultTime: '09:00',
            maxValue: `${TODAY}T12:00`,
            presets: [
              { key: 'now', value: (today) => today },
              { key: 'late', value: `${TODAY}T18:00` },
            ],
          },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        const now = item(mounted, 'preset', 'now');
        // Past the limit once its time counts.
        expect(
          (item(mounted, 'preset', 'late') as HTMLButtonElement).disabled,
        ).toBe(true);
        await pointer.click(now);
        await closed(mounted);
        expect(changes(mounted)).toEqual([`${TODAY}T09:00`]);
        expect(now.ariaPressed).toBe('true');
        await mounted.setProps({ shouldCloseOnSelect: false });
        await open(mounted, keyboard);
        await pointer.click(now);
        await pause(100);
        expect(isShown(mounted)).toBe(true);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads each date of a range in its group, and the grid of a range',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: trip({ end: 3 }),
          props: WITH_RANGE,
        });
        const phrases = await spoken();
        expect(phrases).toContain('group, Trip');
        expect(phrases).toContain('group, Start date');
        expect(phrases).toContain('group, End date');
        await open(mounted, keyboard);
        expect(await spoken()).toContain(
          'grid, December 2026, multi-selectable',
        );
      },
      PHASE,
    );

    scenario(
      'asks for the end once a range has its first one, in the words it is given',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: trip({ end: 3 }),
          props: { ...RANGE, rangeEndPrompt: 'And back?' },
        });
        await open(mounted, keyboard);
        const heard = await listen();
        await keyboard.press('Enter');
        await pause(500);
        expect(await heard()).toContain('polite: And back?');
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    scenario(
      'takes a range in either order, the one that is there too, and refuses what can not be picked',
      async ({ mount }) => {
        const mounted = await mount({
          template: trip({ end: 3 }),
          props: { ...RANGE, maxDays: 10 },
          events: EVENTS,
        });
        const act = async (value: unknown) =>
          (
            await createAgent().act({
              steps: [{ ref: 'Trip', action: 'setValue', args: [value] }],
            })
          ).ok;
        expect(await act([END, START])).toBe(true);
        expect(mounted.state().value).toEqual([START, END]);
        expect(await act([START, END])).toBe(true);
        expect(await act(['2026-12-01', '2026-12-31'])).toBe(false);
        expect(changes(mounted)).toEqual([[START, END]]);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    const NEEDS = { ...PHASE, needs: ['screenReader'] } as const;

    scenario(
      'Tab from the start into the end says which date it is',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(trip({ end: 3 })),
          props: WITH_RANGE,
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(/Start date/);
        await screenReader.press('Tab');
        await screenReader.press('Tab');
        await screenReader.spoken();
        await screenReader.press('Tab');
        const heard = await screenReader.spoken();
        expect.soft(heard).toMatch(/End date/);
        expect.soft(heard).toMatch(/month/);
        expect(active(mounted)).toBe(segment(mounted, 3));
      },
      NEEDS,
    );

    scenario(
      'a pick of both dates asks for the end, then reads the button with the range',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(trip({ end: 3 })),
          props: WITH_RANGE,
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        await screenReader.press('Enter');
        await screenReader.spoken();
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(/Choose the end date/);
        await screenReader.press('ArrowRight');
        await screenReader.spoken();
        await screenReader.press('Enter');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Choose date, Tuesday, December 15.*December 16, 2026/);
        expect(mounted.state().value).toEqual([START, '2026-12-16']);
      },
      NEEDS,
    );
  });
});

/** A range in UniAria's Form: one field, whose messages name what is wrong. */
export const datePickerFullFormConformance = defineConformance<
  FormProps,
  FormState
>('form', ({ scenario, group }) => {
  group('date picker with a range or a time', () => {
    const booking = (
      props: Readonly<Record<string, unknown>>,
      options: PickerOptions,
    ) =>
      h(
        'form',
        { part: 'root', 'aria-label': 'Booking' },
        nested(
          COMPONENT,
          { ...BASE, name: 'trip', ...props },
          trip({ ...options, hasError: true }),
        ),
        h('button', { type: 'submit', id: 'submit' }, 'Save'),
      );
    const message = (mounted: AnyMounted) =>
      mounted.container.querySelector<HTMLElement>(
        partSelector(COMPONENT, 'errorText'),
      )!.textContent;

    scenario(
      'half a range fails the submit and focuses the missing date, and each problem has its message',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: booking({ selectionMode: 'range', maxDays: 5 }, { end: 3 }),
          props: {
            defaultValues: { trip: [START, null] },
            handleSubmit: () => undefined,
          },
          events: ['submitted', 'submitFailed'],
        });
        const submit = byId(mounted, 'submit');
        await pointer.click(submit);
        await expect.poll(() => message(mounted)).toBe('Enter a valid date');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 3));
        await typeText(keyboard, '12102026');
        await pointer.click(submit);
        await expect
          .poll(() => message(mounted))
          .toBe('The end date must not be before the start date');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 0));
        segment(mounted, 4).focus();
        await typeText(keyboard, '28');
        await pointer.click(submit);
        await expect.poll(() => message(mounted)).toBe('Choose at most 5 days');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 0));
        segment(mounted, 4).focus();
        await typeText(keyboard, '18');
        await pointer.click(submit);
        await expect.poll(() => mounted.eventNames().at(-1)).toBe('submitted');
        expect(mounted.state().values).toEqual({ trip: [START, END] });
      },
      PHASE,
    );

    scenario(
      'an hour without AM or PM fails it, and focus goes there',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: booking({ granularity: 'minute' }, { places: 6 }),
          props: { handleSubmit: () => undefined },
          events: ['submitFailed'],
        });
        segment(mounted, 3).focus();
        await keyboard.press('3');
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        await keyboard.press('Escape');
        await closed(mounted);
        await pointer.click(byId(mounted, 'submit'));
        await expect.poll(() => message(mounted)).toBe('Enter a valid date');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 5));
      },
      PHASE,
    );
  });
});
