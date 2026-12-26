/**
 * DatePicker conformance for one date, from the specs approved by @tenphi on
 * 2026-12-23 (`packages/core/src/components/date-picker/spec.md` and
 * `packages/core/src/components/dates.md`): a date typed in segments, with a
 * button that opens a calendar in a dialog. What DateField and Calendar do on
 * their own is in their suites; this one has what is between them: the two
 * ways to open, focus on the way in and back, picking and typing, a value or
 * an `isOpen` its owner brings late or refuses, what closes it, one layer at
 * a time, forms, render counts, announcements, spoken output and the agent
 * bridge.
 *
 * Phase 46. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * Every scenario sets `today` and `locale`, so none depends on the clock or
 * the browser. Today is Wednesday, December 23, 2026, and the value, where
 * there is one, Tuesday, December 15.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import { HELD_EXIT, expectExitInState } from '../exit';
import { dateNameOf, onPlatform, saidOnce } from '../calendar/fixtures';
import type { DialogProps, DialogState } from '../dialog/types';
import type { FormProps, FormState } from '../form/types';
import type { DatePickerProps, DatePickerState } from './types';

type MountedPicker = Mounted<DatePickerProps, DatePickerState>;
type AnyMounted = Pick<MountedPicker, 'container'>;

const PHASE = { phase: 46 } as const;
/** `isExiting` in the public state (#643). */
const EXITING = { phase: 70 } as const;
const TOUCH = { phase: 46, needs: ['touch'] } as const;

const COMPONENT = 'date-picker';
const EVENTS = ['valueChange', 'openChange', 'monthChange'];

const TODAY = '2026-12-23';
const DATE = '2026-12-15';
const BASE = { today: TODAY, locale: 'en-US' } as const;
const WITH_DATE = { ...BASE, defaultValue: DATE } as const;
/** The calendar opens from the field too. */
const PRESS = { ...WITH_DATE, shouldOpenOnPress: true } as const;

const TODAY_NAME = 'Wednesday, December 23, 2026';
const DATE_NAME = 'Tuesday, December 15, 2026';
const NEXT_NAME = 'Wednesday, December 16, 2026';

const range = (length: number) => Array.from({ length }, (_, index) => index);

interface PickerOptions {
  readonly label?: 'span' | 'label' | null;
  readonly hasTrigger?: boolean;
  readonly hasMessages?: boolean;
  readonly hasClose?: boolean;
  readonly hasSelects?: boolean;
  readonly months?: number;
}

/** A date picker "Due date": the segments, the button and the calendar. */
function due({
  label = 'span',
  hasTrigger = true,
  hasMessages = false,
  hasClose = false,
  hasSelects = false,
  months = 1,
}: PickerOptions = {}): TemplateElement {
  const key = (index: number) => ({ 'data-key': String(index) });
  const grid = (month: number) =>
    h(
      'table',
      { part: 'grid', ...key(month) },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          ...range(7).map((index) =>
            h('th', { part: 'weekday', ...key(month * 7 + index) }),
          ),
        ),
      ),
      h(
        'tbody',
        {},
        ...range(6).map((week) =>
          h(
            'tr',
            { part: 'week', ...key(month * 6 + week) },
            ...range(7).map((index) => {
              const place = key(month * 42 + week * 7 + index);
              return h(
                'td',
                { part: 'day', ...place },
                h('span', { part: 'dayNumber', ...place }),
              );
            }),
          ),
        ),
      ),
    );
  return h(
    'div',
    { part: 'root' },
    ...(label ? [h(label, { part: 'label' }, 'Due date')] : []),
    h(
      'div',
      {
        part: 'wrapper',
        style: 'display: flex; width: 600px; padding: 10px',
      },
      h(
        'span',
        { part: 'startInput' },
        ...range(3).flatMap((index) => [
          h('input', {
            part: 'segment',
            ...key(index),
            style: 'width: 50px',
          }),
          h('span', { part: 'separator', ...key(index) }),
        ]),
      ),
      ...(hasTrigger ? [h('button', { part: 'trigger' }, '▾')] : []),
    ),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
    ...(hasMessages
      ? [
          h('p', { part: 'description' }, 'A working day'),
          h('p', { part: 'error' }, 'Pick another day'),
        ]
      : []),
    h(
      'div',
      { part: 'popover', style: 'margin: 0; padding: 10px' },
      h(
        'div',
        { part: 'calendar' },
        h('button', { part: 'previous' }, '‹'),
        h('h2', { part: 'heading' }),
        ...(hasSelects
          ? [
              h('select', { part: 'monthSelect' }),
              h('select', { part: 'yearSelect' }),
            ]
          : []),
        h('button', { part: 'next' }, '›'),
        ...range(months).map(grid),
      ),
      ...(hasClose ? [h('button', { part: 'close' }, 'Close')] : []),
    ),
  );
}

/** Text fields around it, for Tab. */
const between = (node: TemplateNode): TemplateNode[] => [
  h('input', { id: 'before', 'aria-label': 'Before' }),
  node,
  // Beside the calendar, so it doesn't cover the button.
  h('input', { id: 'after', 'aria-label': 'After' }),
  h(
    'button',
    {
      id: 'outside',
      type: 'button',
      style: 'position: fixed; right: 0; bottom: 0',
    },
    'Outside',
  ),
];

const byId = (mounted: AnyMounted, id: string) =>
  mounted.container.querySelector<HTMLElement>(`#${id}`)!;

function item(mounted: AnyMounted, part: string, key: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

const segment = (mounted: AnyMounted, index: number) =>
  item(mounted, 'segment', String(index)) as HTMLInputElement;

/** The whole date as the page shows it: "12/15/2026". */
const shown = (mounted: AnyMounted) =>
  range(3)
    .map((index) => segment(mounted, index).value)
    .join('/');

/** The day that shows a date, found by the public state. */
function day(mounted: MountedPicker, date: string): HTMLElement {
  const place = mounted.state().dates.indexOf(date);
  if (place < 0) throw new Error(`${date} isn't shown.`);
  return item(mounted, 'day', String(place));
}

const active = (mounted: AnyMounted) =>
  mounted.container.ownerDocument.activeElement as HTMLElement | null;

/** The day with focus, by its name; `null` when focus is elsewhere. */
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

/** Opens it from the button, and waits for focus on a day. */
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

/** Opens it under the field, with focus in a segment. */
async function openUnder(
  mounted: MountedPicker,
  pointer: { click(target: Element): Promise<void> },
  index = 1,
): Promise<void> {
  await pointer.click(segment(mounted, index));
  await expect.poll(() => isShown(mounted)).toBe(true);
}

async function altDown(keyboard: KeyboardInput): Promise<void> {
  await keyboard.down('Alt');
  await keyboard.press('ArrowDown');
  await keyboard.up('Alt');
}

async function typeText(keyboard: KeyboardInput, text: string): Promise<void> {
  for (const char of text) await keyboard.press(char);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Long enough for an announcement to reach its live region and be heard. */
const settle = () => pause(500);

/** Whether the page behind is hidden from screen readers. */
const isPageHidden = (mounted: AnyMounted) =>
  byId(mounted, 'after').closest('[aria-hidden="true"]') !== null;

export const datePickerConformance = defineConformance<
  DatePickerProps,
  DatePickerState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'is a group named by the label, with the segments, and a button that says what it opens and the date',
      async ({ mount }) => {
        const mounted = await mount({ template: due(), props: WITH_DATE });
        const wrapper = mounted.part('wrapper');
        const label = mounted.part('label');
        expect(wrapper.getAttribute('role')).toBe('group');
        expect(wrapper.getAttribute('aria-labelledby')).toBe(label.id);
        expect(shown(mounted)).toBe('12/15/2026');
        // The box around the segments tells nothing more.
        const inner = mounted.part('startInput');
        for (const name of ['role', 'aria-labelledby', 'aria-describedby']) {
          expect(inner.hasAttribute(name), name).toBe(false);
        }
        const trigger = mounted.part('trigger');
        expect(trigger.getAttribute('type')).toBe('button');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.hasAttribute('aria-controls')).toBe(false);
        expect(trigger.getAttribute('aria-label')).toBe(
          `Choose date, ${DATE_NAME}`,
        );
        expect(isShown(mounted)).toBe(false);
        expect(mounted.state()).toMatchObject({
          value: DATE,
          isOpen: false,
          month: '2026-12',
          heading: 'December 2026',
        });
      },
      PHASE,
    );

    scenario(
      'the button names only a whole date, one that is invalid too',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, maxValue: TODAY, buttonLabel: 'Pick a day' },
        });
        const name = () => mounted.part('trigger').ariaLabel;
        expect(name()).toBe('Pick a day');
        segment(mounted, 0).focus();
        await typeText(keyboard, '1231');
        expect(name()).toBe('Pick a day');
        await typeText(keyboard, '2026');
        expect(name()).toBe('Pick a day, Thursday, December 31, 2026');
        expect(mounted.state().problem).toBe('rangeOverflow');
      },
      PHASE,
    );

    scenario(
      'on iOS, which reads no groups, the label names the button too',
      async ({ mount }) => {
        await onPlatform('iPhone', async () => {
          const mounted = await mount({ template: due(), props: WITH_DATE });
          const trigger = mounted.part('trigger');
          await expect
            .poll(() => trigger.getAttribute('aria-labelledby'))
            .toBe(`${trigger.id} ${mounted.part('label').id}`);
        });
        const mounted = await onOther(mount);
        expect(mounted.part('trigger').hasAttribute('aria-labelledby')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'open, it is a dialog named by the label, controlled by the button, with a calendar that has no name of its own',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due({ hasSelects: true }),
          props: WITH_DATE,
        });
        await open(mounted, keyboard);
        const popover = mounted.part('popover');
        const trigger = mounted.part('trigger');
        expect(popover.getAttribute('role')).toBe('dialog');
        expect(popover.getAttribute('aria-labelledby')).toBe(
          mounted.part('label').id,
        );
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(popover.id);
        expect(mounted.part('calendar').hasAttribute('role')).toBe(false);
        expect(item(mounted, 'grid', '0').getAttribute('role')).toBe('grid');
        expect(mounted.part('heading').textContent).toBe('December 2026');
        expect(day(mounted, DATE).getAttribute('aria-selected')).toBe('true');
        expect((mounted.part('monthSelect') as HTMLSelectElement).value).toBe(
          '12',
        );
      },
      PHASE,
    );

    scenario(
      'is named and described by elements outside it too',
      async ({ mount }) => {
        const mounted = await mount({
          template: [
            h('b', { id: 'name' }, 'Invoice'),
            h('i', { id: 'hint' }, 'Any day'),
            due({ label: null }),
          ],
          props: { ...WITH_DATE, labelledBy: 'name', describedBy: 'hint' },
        });
        const wrapper = mounted.part('wrapper');
        expect(wrapper.getAttribute('aria-labelledby')).toBe('name');
        expect(wrapper.getAttribute('aria-describedby')).toBe('hint');
        expect(segment(mounted, 0).getAttribute('aria-describedby')).toBe(
          'hint',
        );
        expect(mounted.part('popover').getAttribute('aria-labelledby')).toBe(
          'name',
        );
      },
      PHASE,
    );

    scenario(
      'takes the names and texts of the segments and of the calendar',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due({ hasSelects: true }),
          props: {
            ...BASE,
            segmentLabels: { day: 'day of the month' },
            segmentPlaceholders: { month: 'mm' },
            emptyLabel: 'Leer',
            previousLabel: 'Back',
            nextLabel: 'Forward',
            monthLabel: 'The month',
            yearLabel: 'The year',
            weekStartsOn: 1,
            weekdayFormat: 'long',
          },
        });
        expect(segment(mounted, 1).ariaLabel).toBe('day of the month');
        expect(segment(mounted, 0).placeholder).toBe('mm');
        expect(segment(mounted, 0).ariaValueText).toBe('Leer');
        await open(mounted, keyboard);
        expect(mounted.part('previous').ariaLabel).toBe('Back');
        expect(mounted.part('next').ariaLabel).toBe('Forward');
        expect(mounted.part('monthSelect').ariaLabel).toBe('The month');
        expect(mounted.part('yearSelect').ariaLabel).toBe('The year');
        expect(item(mounted, 'weekday', '0').textContent).toBe('Monday');
      },
      PHASE,
    );

    scenario(
      'shows the days around the month, six weeks, and says a picked day its own way',
      async ({ mount, keyboard }) => {
        await onPlatform('MacIntel', async () => {
          const mounted = await mount({
            template: due(),
            props: {
              ...WITH_DATE,
              hasAdjacentDays: true,
              hasFixedWeeks: true,
              selectedLabel: 'picked',
            },
          });
          await open(mounted, keyboard);
          expect(day(mounted, '2026-11-30').hasAttribute('data-adjacent')).toBe(
            true,
          );
          expect(item(mounted, 'week', '5').hidden).toBe(false);
          expect(day(mounted, DATE).ariaLabel).toBe(`${DATE_NAME}, picked`);
        });
      },
      PHASE,
    );

    scenario(
      'follows the language in the segments, the button and the calendar',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, locale: 'de' },
        });
        expect(shown(mounted)).toBe('15/12/2026');
        expect(mounted.part('trigger').ariaLabel).toBe(
          'Choose date, Dienstag, 15. Dezember 2026',
        );
        await open(mounted, keyboard);
        expect(mounted.part('heading').textContent).toBe('Dezember 2026');
        expect(focusedDay(mounted)).toBe('Dienstag, 15. Dezember 2026');
      },
      PHASE,
    );

    scenario(
      'in a right-to-left page, Hebrew keeps its numbers left to right, and the button and the calendar follow the page',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h('div', { dir: 'rtl' }, due()),
          props: { ...WITH_DATE, locale: 'he' },
        });
        const box = (element: HTMLElement) => element.getBoundingClientRect();
        const inner = mounted.part('startInput');
        expect(shown(mounted)).toBe('15/12/2026');
        // Only the segments turn: on the box around, the button would too.
        expect(inner.getAttribute('dir')).toBe('ltr');
        expect(mounted.part('wrapper').hasAttribute('dir')).toBe(false);
        const lefts = range(3).map(
          (index) => box(segment(mounted, index)).left,
        );
        expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
        expect(box(mounted.part('trigger')).right).toBeLessThanOrEqual(
          box(inner).left,
        );
        await open(mounted, keyboard);
        expect(active(mounted)).toBe(day(mounted, DATE));
        // The next day is on the left.
        await keyboard.press('ArrowLeft');
        expect(active(mounted)).toBe(day(mounted, '2026-12-16'));
        expect(box(day(mounted, '2026-12-16')).left).toBeLessThan(
          box(day(mounted, DATE)).left,
        );
      },
      PHASE,
    );
  });

  group('opening from the button', () => {
    for (const key of ['Enter', 'Space']) {
      scenario(
        `${key} opens it, focuses the selected day and hides the page behind`,
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: between(due()),
            props: WITH_DATE,
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          mounted.part('trigger').focus();
          await keyboard.press(key);
          await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
          expect(isPageHidden(mounted)).toBe(true);
          expect(changes(mounted, 'openChange')).toEqual([true]);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    }

    scenario(
      'a press opens it, and another one closes it and leaves focus on the button',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: WITH_DATE,
          events: EVENTS,
        });
        await pointer.click(mounted.part('trigger'));
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        await pointer.click(mounted.part('trigger'));
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
        expect(changes(mounted, 'openChange')).toEqual([true, false]);
      },
      PHASE,
    );

    scenario(
      'without a value, focus goes to today, moved into the limits',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: due(), props: BASE });
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe(TODAY_NAME);
        await keyboard.press('Escape');
        await closed(mounted);
        await mounted.setProps({ minValue: '2027-02-10' });
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe('Wednesday, February 10, 2027');
        await keyboard.press('Escape');
        await closed(mounted);
        await mounted.setProps({ minValue: undefined, maxValue: '1999-03-05' });
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe('Friday, March 5, 1999');
      },
      PHASE,
    );

    scenario(
      'a value outside the limits opens on the nearest day inside, and an unavailable day takes focus',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, minValue: '2027-01-04' },
        });
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe('Monday, January 4, 2027');
        await keyboard.press('Escape');
        await closed(mounted);
        await mounted.setProps({
          minValue: undefined,
          unavailableDates: [DATE],
        });
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe(DATE_NAME);
        expect(active(mounted)!.hasAttribute('data-unavailable')).toBe(true);
      },
      PHASE,
    );

    scenario(
      'with no day to focus, the dialog takes focus and Escape closes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, minValue: '2026-12-20', maxValue: '2026-12-10' },
        });
        mounted.part('trigger').focus();
        await keyboard.press('Enter');
        await expect
          .poll(() => mounted.part('popover').contains(active(mounted)))
          .toBe(true);
        await keyboard.press('Escape');
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
      },
      PHASE,
    );

    scenario(
      'each opening starts over: the month and the day of the value, whatever was shown before',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: WITH_DATE,
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('PageDown');
        await keyboard.press('PageDown');
        expect(mounted.state().month).toBe('2027-02');
        await keyboard.press('Escape');
        await closed(mounted);
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe(DATE_NAME);
        expect(changes(mounted, 'monthChange')).toEqual([
          '2027-01',
          '2027-02',
          '2026-12',
        ]);
      },
      PHASE,
    );

    scenario(
      'without a value it starts on `defaultMonth`, and a controlled `month` is asked for',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultMonth: '2027-05' },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        expect(mounted.state().heading).toBe('May 2027');
        expect(focusedDay(mounted)).toBe('Saturday, May 1, 2027');
        await keyboard.press('Escape');
        await closed(mounted);
        await mounted.setProps({ month: '2027-06', value: DATE });
        mounted.clearEvents();
        await open(mounted, keyboard);
        expect(mounted.state().month).toBe('2027-06');
        expect(changes(mounted, 'monthChange')).toEqual(['2026-12']);
        await mounted.setProps({ month: '2026-12' });
        expect(mounted.state().heading).toBe('December 2026');
      },
      PHASE,
    );

    scenario(
      'several months open with the value in the first one, and page by one when asked to',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: due({ months: 2 }),
          props: { ...BASE, visibleMonths: 2, shouldPageByMonth: true },
        });
        await open(mounted, keyboard);
        expect(mounted.state().heading).toBe('December 2026 – January 2027');
        await keyboard.press('Escape');
        await closed(mounted);
        // January is in the second month shown: it is the first one now.
        segment(mounted, 0).focus();
        await typeText(keyboard, '01042027');
        await open(mounted, keyboard);
        expect(mounted.state().heading).toBe('January – February 2027');
        await pointer.click(mounted.part('next'));
        expect(mounted.state().heading).toBe('February – March 2027');
      },
      PHASE,
    );

    scenario(
      'Alt + Arrow Down in a segment opens it and moves focus in, and closing goes back to that segment',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due({ hasTrigger: true })),
          props: WITH_DATE,
        });
        segment(mounted, 2).focus();
        await altDown(keyboard);
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        expect(isPageHidden(mounted)).toBe(true);
        expect(shown(mounted)).toBe('12/15/2026');
        await keyboard.press('Escape');
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 2));
      },
      PHASE,
    );

    scenario(
      'Tab stays in the open calendar, in both directions',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: WITH_DATE,
        });
        await open(mounted, keyboard);
        await keyboard.tab();
        expect(active(mounted)).toBe(mounted.part('previous'));
        await keyboard.tab({ isBackward: true });
        expect(focusedDay(mounted)).toBe(DATE_NAME);
        expect(isShown(mounted)).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a press outside closes it, reaches nothing else and gives focus back',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: WITH_DATE,
        });
        const outside = byId(mounted, 'outside');
        let presses = 0;
        outside.addEventListener('click', () => presses++);
        await open(mounted, keyboard);
        await pointer.click(outside);
        await closed(mounted);
        expect(presses).toBe(0);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
        // The consumer may keep it open, or let the press act.
        await mounted.setProps({
          shouldCloseOnInteractOutside: (target) => target !== outside,
        });
        await open(mounted, keyboard);
        await pointer.click(outside);
        expect(isShown(mounted)).toBe(true);
        await mounted.setProps({
          shouldCloseOnInteractOutside: undefined,
          shouldBlockOutsidePress: false,
        });
        presses = 0;
        await pointer.click(outside);
        await closed(mounted);
        expect(presses).toBe(1);
      },
      PHASE,
    );

    scenario(
      'the close button closes it and gives focus back',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: due({ hasClose: true }),
          props: WITH_DATE,
        });
        await open(mounted, keyboard);
        await pointer.click(mounted.part('close'));
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
      },
      PHASE,
    );

    scenario(
      'opens against the whole box, on the side it is given',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h('div', { style: 'padding: 400px 100px' }, due()),
          props: WITH_DATE,
        });
        const box = () => mounted.part('wrapper').getBoundingClientRect();
        const popover = () => mounted.part('popover').getBoundingClientRect();
        await open(mounted, keyboard);
        await expect
          .poll(() => Math.abs(popover().top - box().bottom))
          .toBeLessThan(2);
        expect(Math.abs(popover().left - box().left)).toBeLessThan(2);
        await keyboard.press('Escape');
        await closed(mounted);
        await mounted.setProps({
          positionArea: 'block-start span-inline-end',
          positionTryFallbacks: 'none',
        });
        await open(mounted, keyboard);
        await expect
          .poll(() => Math.abs(popover().bottom - box().top))
          .toBeLessThan(2);
      },
      PHASE,
    );
  });

  group('picking', () => {
    scenario(
      'Enter on a day sets the value, closes and goes back to the button, which has the new name; nothing renders',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: WITH_DATE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await open(mounted, keyboard);
        await keyboard.press('ArrowRight');
        const named: (string | null)[] = [];
        const trigger = mounted.part('trigger');
        trigger.addEventListener('focus', () => named.push(trigger.ariaLabel));
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual(['2026-12-16']);
        expect(shown(mounted)).toBe('12/16/2026');
        await expect.poll(() => active(mounted)).toBe(trigger);
        // A screen reader reads the name the button has as it gets focus.
        expect(named).toEqual([`Choose date, ${NEXT_NAME}`]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'a press on a day does the same, and the hidden input has the date',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, name: 'due' },
          events: EVENTS,
        });
        await pointer.click(mounted.part('trigger'));
        await expect.poll(() => focusedDay(mounted)).toBe(TODAY_NAME);
        await pointer.click(day(mounted, '2026-12-24'));
        await closed(mounted);
        expect(changes(mounted)).toEqual(['2026-12-24']);
        expect(shown(mounted)).toBe('12/24/2026');
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
        const hidden = mounted.part('hiddenInput') as HTMLInputElement;
        expect([hidden.name, hidden.value]).toEqual(['due', '2026-12-24']);
      },
      PHASE,
    );

    scenario(
      'the date that is there already closes it too, and reports no value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: WITH_DATE,
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual([]);
        expect(changes(mounted, 'openChange')).toEqual([true, false]);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
      },
      PHASE,
    );

    scenario(
      'with `allowsEmpty` that date is taken back, and the segments empty',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, allowsEmpty: true },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual([null]);
        expect(shown(mounted)).toBe('//');
      },
      PHASE,
    );

    scenario(
      'a pick replaces what was typed halfway',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: WITH_DATE,
          events: EVENTS,
        });
        // February 15, then the 31st, which doesn't exist: it waits.
        segment(mounted, 1).focus();
        await typeText(keyboard, '31');
        segment(mounted, 0).focus();
        await keyboard.press('2');
        await altDown(keyboard);
        await expect.poll(() => focusedDay(mounted)).not.toBeNull();
        await keyboard.press('ArrowLeft');
        await keyboard.press('Enter');
        await closed(mounted);
        const value = mounted.state().value!;
        const [year, month, date] = value.split('-');
        expect(shown(mounted)).toBe(`${month}/${date}/${year}`);
        expect(mounted.state().isPartial).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a day that can not be picked leaves it open, and so does a page',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, unavailableDates: ['2026-12-17'] },
          events: EVENTS,
        });
        await pointer.click(mounted.part('trigger'));
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        await pointer.click(day(mounted, '2026-12-17'));
        await pointer.click(mounted.part('next'));
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state().month).toBe('2027-01');
      },
      PHASE,
    );

    scenario(
      'with `shouldCloseOnSelect` off it stays open with focus on the day',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, shouldCloseOnSelect: false },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        expect(focusedDay(mounted)).toBe(NEXT_NAME);
        expect(shown(mounted)).toBe('12/16/2026');
      },
      PHASE,
    );

    scenario(
      'each change says why it happened',
      async ({ mount, keyboard }) => {
        const reasons: string[] = [];
        const mounted = await mount({
          template: due(),
          props: {
            ...WITH_DATE,
            onValueChange: (_value, details) =>
              void reasons.push(details.reason),
          },
        });
        await open(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await closed(mounted);
        segment(mounted, 1).focus();
        await keyboard.press('ArrowUp');
        await typeText(keyboard, '20');
        expect(reasons).toEqual(['option', 'step', 'input']);
      },
      PHASE,
    );
  });

  group('open under the field', () => {
    scenario(
      'off by default: a press in a segment, or typing, opens nothing',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: WITH_DATE,
          events: EVENTS,
        });
        await pointer.click(segment(mounted, 1));
        await typeText(keyboard, '16');
        expect(shown(mounted)).toBe('12/16/2026');
        expect(changes(mounted, 'openChange')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press on a segment opens it, focus stays there, the page stays exposed, and nothing renders',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: PRESS,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await openUnder(mounted, pointer);
        await pause(100);
        expect(active(mounted)).toBe(segment(mounted, 1));
        expect(isPageHidden(mounted)).toBe(false);
        expect(mounted.part('trigger').ariaExpanded).toBe('true');
        expect(day(mounted, DATE).getAttribute('aria-selected')).toBe('true');
        // Another press on the open field leaves it open.
        await pointer.click(segment(mounted, 0));
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        expect(active(mounted)).toBe(segment(mounted, 0));
        expect(changes(mounted, 'openChange')).toEqual([true]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'a press beside the segments opens it too; the label, Tab and the arrow keys only focus',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: PRESS,
          events: EVENTS,
        });
        await pointer.click(mounted.part('label'));
        expect(active(mounted)).toBe(segment(mounted, 0));
        await keyboard.press('ArrowUp');
        await keyboard.press('ArrowRight');
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(active(mounted)).toBe(segment(mounted, 0));
        await pause(100);
        expect(changes(mounted, 'openChange')).toEqual([]);
        // The middle of the box, past the segments and the button.
        await pointer.click(mounted.part('wrapper'));
        await expect.poll(() => isShown(mounted)).toBe(true);
        expect(active(mounted)?.dataset.element).toBe('Segment');
      },
      PHASE,
    );

    scenario(
      'a tap opens it once the finger lifts, and leaves the page where it is',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: h('div', { style: 'padding: 600px 0' }, due()),
          props: PRESS,
        });
        mounted.part('wrapper').scrollIntoView({ block: 'center' });
        const { scrollY } = window;
        await touch.down(segment(mounted, 1));
        await pause(50);
        expect(isShown(mounted)).toBe(false);
        await touch.up();
        await expect.poll(() => isShown(mounted)).toBe(true);
        expect(active(mounted)).toBe(segment(mounted, 1));
        expect(window.scrollY).toBe(scrollY);
      },
      TOUCH,
    );

    scenario(
      'typing opens it, goes on in the segments, and a whole date shows its month, announcing no month',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, shouldOpenOnPress: true },
          events: EVENTS,
        });
        const heard = await listen();
        segment(mounted, 0).focus();
        await keyboard.press('0');
        await expect.poll(() => isShown(mounted)).toBe(true);
        expect(mounted.state().month).toBe('2026-12');
        await typeText(keyboard, '4052027');
        expect(changes(mounted)).toEqual(['2027-04-05']);
        expect(active(mounted)).toBe(segment(mounted, 2));
        expect(mounted.state().heading).toBe('April 2027');
        expect(day(mounted, '2027-04-05').getAttribute('aria-selected')).toBe(
          'true',
        );
        await settle();
        const phrases = await heard();
        expect(phrases.filter((each) => each.includes('April 2027'))).toEqual(
          [],
        );
      },
      PHASE,
    );

    scenario(
      'a date typed outside the limits shows the nearest month inside',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: { ...PRESS, maxValue: '2027-02-10' },
        });
        await openUnder(mounted, pointer, 2);
        await typeText(keyboard, '2030');
        expect(mounted.state().value).toBe('2030-12-15');
        expect(mounted.state().isInvalid).toBe(true);
        expect(mounted.state().heading).toBe('February 2027');
      },
      PHASE,
    );

    scenario(
      'Escape in a segment closes it, and typing opens it again',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: due(), props: PRESS });
        await openUnder(mounted, pointer);
        await keyboard.press('Escape');
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 1));
        expect(shown(mounted)).toBe('12/15/2026');
        await keyboard.press('Backspace');
        await expect.poll(() => isShown(mounted)).toBe(true);
      },
      PHASE,
    );

    scenario(
      'Alt + Arrow Down while it is open moves focus in and hides the page',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: PRESS,
          events: EVENTS,
        });
        await openUnder(mounted, pointer);
        await altDown(keyboard);
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        expect(isPageHidden(mounted)).toBe(true);
        expect(changes(mounted, 'openChange')).toEqual([true]);
        await keyboard.press('Escape');
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 1));
        expect(isPageHidden(mounted)).toBe(false);
      },
      PHASE,
    );

    scenario(
      'the button closes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: PRESS,
          events: EVENTS,
        });
        await openUnder(mounted, pointer);
        await pointer.click(mounted.part('trigger'));
        await closed(mounted);
        await pause(100);
        expect(changes(mounted, 'openChange')).toEqual([true, false]);
        expect(active(mounted)).toBe(mounted.part('trigger'));
      },
      PHASE,
    );

    scenario(
      'a day picked with the mouse gives focus back to the segment',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: due(), props: PRESS });
        await openUnder(mounted, pointer, 2);
        await pointer.click(day(mounted, '2026-12-16'));
        await closed(mounted);
        expect(shown(mounted)).toBe('12/16/2026');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 2));
      },
      PHASE,
    );

    scenario(
      'after a page with the mouse, a press on a segment goes on typing there',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: due(), props: PRESS });
        await openUnder(mounted, pointer);
        await pointer.click(mounted.part('next'));
        expect(mounted.state().month).toBe('2027-01');
        await pointer.click(segment(mounted, 1));
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        expect(active(mounted)).toBe(segment(mounted, 1));
        await typeText(keyboard, '16');
        expect(mounted.state()).toMatchObject({
          value: '2026-12-16',
          month: '2026-12',
        });
      },
      PHASE,
    );

    scenario(
      'Tab goes through the segments, the button and the calendar, and on past the picker, which closes',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: PRESS,
        });
        await openUnder(mounted, pointer, 0);
        const seen: (string | undefined)[] = [];
        for (let count = 0; count < 7; count++) {
          await keyboard.tab();
          const element = active(mounted)!;
          seen.push(element.dataset.element ?? element.id);
        }
        expect(seen).toEqual([
          'Segment',
          'Segment',
          'Trigger',
          'Previous',
          'Next',
          'Day',
          'after',
        ]);
        await closed(mounted);
        // A late close doesn't pull focus back.
        await pause(100);
        expect(active(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );

    scenario(
      "Shift + Tab from the calendar's first control goes to the button, and it stays open",
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: PRESS,
        });
        await openUnder(mounted, pointer, 0);
        mounted.part('previous').focus();
        await keyboard.tab({ isBackward: true });
        expect(active(mounted)).toBe(mounted.part('trigger'));
        await pause(100);
        expect(isShown(mounted)).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a press outside closes it and acts, and focus stays where it went',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: PRESS,
        });
        const outside = byId(mounted, 'outside');
        let presses = 0;
        outside.addEventListener('click', () => presses++);
        await openUnder(mounted, pointer);
        await pointer.click(outside);
        await closed(mounted);
        expect(presses).toBe(1);
        await pause(100);
        expect(active(mounted)).not.toBe(segment(mounted, 1));
      },
      PHASE,
    );

    scenario(
      'works without a button: focus goes back to the segment',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: due({ hasTrigger: false }),
          props: PRESS,
        });
        await openUnder(mounted, pointer);
        await altDown(keyboard);
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(shown(mounted)).toBe('12/16/2026');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 1));
      },
      PHASE,
    );
  });

  group('owners that decide', () => {
    scenario(
      'a value its owner brings late closes at once, and shows once it is there, without moving focus',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, value: DATE },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual(['2026-12-16']);
        expect(shown(mounted)).toBe('12/15/2026');
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
        byId(mounted, 'after').focus();
        await pause(300);
        await mounted.setProps({ value: '2026-12-16' });
        expect(shown(mounted)).toBe('12/16/2026');
        expect(mounted.part('trigger').ariaLabel).toBe(
          `Choose date, ${NEXT_NAME}`,
        );
        expect(active(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );

    scenario(
      'a pick its owner refuses closes it, and everything shows the value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: DATE, name: 'due' },
        });
        await open(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(shown(mounted)).toBe('12/15/2026');
        const hidden = mounted.part('hiddenInput') as HTMLInputElement;
        expect(hidden.value).toBe(DATE);
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe(DATE_NAME);
      },
      PHASE,
    );

    scenario(
      'a controlled `isOpen` opens and closes only when its owner says so',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, isOpen: false },
          events: EVENTS,
        });
        mounted.part('trigger').focus();
        await keyboard.press('Enter');
        await pause(100);
        expect(isShown(mounted)).toBe(false);
        expect(changes(mounted, 'openChange')).toEqual([true]);
        await mounted.setProps({ isOpen: true });
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await pause(100);
        expect(changes(mounted, 'openChange')).toEqual([true, false]);
        expect(isShown(mounted)).toBe(true);
        expect(focusedDay(mounted)).toBe(NEXT_NAME);
        await mounted.setProps({ isOpen: false });
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
      },
      PHASE,
    );

    scenario(
      'a press on the field that its owner accepts late still leaves focus in the segment',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...PRESS, isOpen: false },
          events: EVENTS,
        });
        await pointer.click(segment(mounted, 1));
        expect(changes(mounted, 'openChange')).toEqual([true]);
        await pause(300);
        await mounted.setProps({ isOpen: true });
        await expect.poll(() => isShown(mounted)).toBe(true);
        await pause(100);
        expect(active(mounted)).toBe(segment(mounted, 1));
        expect(isPageHidden(mounted)).toBe(false);
      },
      PHASE,
    );

    scenario(
      'open(), `defaultOpen` and an owner that opens it on its own move focus in, as the button does',
      async ({ mount }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...PRESS, defaultOpen: true },
        });
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        expect(isPageHidden(mounted)).toBe(true);
        await mounted.call('close');
        await closed(mounted);
        await expect.poll(() => active(mounted)).toBe(mounted.part('trigger'));
        await mounted.call('open');
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        await mounted.setProps({ isOpen: false });
        await closed(mounted);
        await mounted.setProps({ isOpen: true });
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
      },
      PHASE,
    );

    scenario(
      "the calendar's actions page and show a date while it is open",
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: due(), props: WITH_DATE });
        await open(mounted, keyboard);
        await mounted.call('next');
        expect(mounted.state().month).toBe('2027-01');
        await mounted.call('previous');
        expect(mounted.state().month).toBe('2026-12');
        await mounted.call('showDate', '2027-03-04');
        await expect
          .poll(() => focusedDay(mounted))
          .toBe('Thursday, March 4, 2027');
      },
      PHASE,
    );

    scenario(
      'focus that moved on is not pulled back by a close',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...PRESS, isOpen: true },
        });
        await expect.poll(() => focusedDay(mounted)).toBe(DATE_NAME);
        await keyboard.press('Escape');
        await mounted.setProps({ isOpen: false });
        byId(mounted, 'after').focus();
        await closed(mounted);
        await pause(100);
        expect(active(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );
  });

  group('states', () => {
    scenario(
      'disabled: nothing opens it, and one that turns disabled closes',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: { ...PRESS, isDisabled: true },
          events: EVENTS,
        });
        const trigger = mounted.part('trigger') as HTMLButtonElement;
        expect(trigger.disabled).toBe(true);
        expect(segment(mounted, 0).disabled).toBe(true);
        await pointer.click(mounted.part('wrapper'));
        await mounted.call('open');
        expect(isShown(mounted)).toBe(false);
        expect(changes(mounted, 'openChange')).toEqual([]);
        await mounted.setProps({ isDisabled: false });
        await open(mounted, keyboard);
        await mounted.setProps({ isDisabled: true });
        await closed(mounted);
        for (const part of ['root', 'label', 'wrapper', 'trigger']) {
          expect(mounted.part(part).hasAttribute('data-disabled'), part).toBe(
            true,
          );
        }
      },
      PHASE,
    );

    scenario(
      'read-only: it opens and pages, and a pick changes nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, isReadOnly: true },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('PageDown');
        expect(focusedDay(mounted)).toBe('Friday, January 15, 2027');
        await keyboard.press('Enter');
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('Escape');
        await closed(mounted);
        expect(shown(mounted)).toBe('12/15/2026');
      },
      PHASE,
    );

    scenario(
      'required, invalid and the error are the field’s, and the calendar is neither',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due({ hasMessages: true }),
          props: { ...WITH_DATE, isRequired: true, isInvalid: true },
        });
        const { id } = mounted.part('error');
        expect(mounted.part('error').hidden).toBe(false);
        expect(segment(mounted, 1).getAttribute('aria-describedby')).toContain(
          id,
        );
        expect(segment(mounted, 1).ariaInvalid).toBe('true');
        for (const part of ['root', 'wrapper', 'label']) {
          expect(mounted.part(part).hasAttribute('data-invalid'), part).toBe(
            true,
          );
          expect(mounted.part(part).hasAttribute('data-required'), part).toBe(
            true,
          );
        }
        await open(mounted, keyboard);
        expect(mounted.part('calendar').hasAttribute('data-invalid')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'open shows on the field’s parts and in the popover, and not on each day',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: due(), props: WITH_DATE });
        const PARTS = [
          'root',
          'label',
          'wrapper',
          'startInput',
          'trigger',
          'popover',
          'calendar',
          'heading',
          'previous',
          'next',
        ];
        const openOn = () =>
          PARTS.filter((part) => mounted.part(part).hasAttribute('data-open'));
        expect(openOn()).toEqual([]);
        await open(mounted, keyboard);
        expect(openOn()).toEqual(PARTS);
        expect(day(mounted, DATE).hasAttribute('data-open')).toBe(false);
        expect(segment(mounted, 0).hasAttribute('data-open')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'focus in the calendar is focus in the picker',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: WITH_DATE,
        });
        expect(mounted.state().isFocusWithin).toBe(false);
        await open(mounted, keyboard);
        expect(mounted.state().isFocusWithin).toBe(true);
        await keyboard.press('Escape');
        await closed(mounted);
        expect(mounted.state().isFocusWithin).toBe(true);
        byId(mounted, 'after').focus();
        await expect.poll(() => mounted.state().isFocusWithin).toBe(false);
      },
      PHASE,
    );
  });

  group('forms', () => {
    const inForm = (node: TemplateNode) =>
      h('form', {}, node, h('button', { type: 'reset', id: 'reset' }, 'Reset'));

    scenario(
      'Enter in a segment takes the date, closes the calendar and submits the form once',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due({ hasSelects: true })),
          props: { ...PRESS, name: 'due' },
        });
        const form = mounted.container.querySelector('form')!;
        const sent: unknown[] = [];
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          sent.push(new FormData(form).get('due'));
        });
        await openUnder(mounted, pointer, 1);
        await typeText(keyboard, '9');
        segment(mounted, 1).focus();
        await keyboard.press('Enter');
        await closed(mounted);
        expect(sent).toEqual(['2026-12-09']);
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 1));
      },
      PHASE,
    );

    scenario(
      'a pick, a page and the button submit nothing',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...WITH_DATE, name: 'due' },
        });
        const form = mounted.container.querySelector('form')!;
        let submits = 0;
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submits++;
        });
        await open(mounted, keyboard);
        await pointer.click(mounted.part('next'));
        await pointer.click(mounted.part('previous'));
        await pointer.click(day(mounted, '2026-12-16'));
        await closed(mounted);
        expect(submits).toBe(0);
        expect(new FormData(form).get('due')).toBe('2026-12-16');
      },
      PHASE,
    );

    scenario(
      'the form keeps the changed value when the app renders again with the same props',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...WITH_DATE, name: 'due' },
        });
        const form = mounted.container.querySelector('form')!;
        const sent = () => new FormData(form).get('due');
        await open(mounted, keyboard);
        await pointer.click(day(mounted, '2026-12-16'));
        await closed(mounted);
        expect(sent()).toBe('2026-12-16');
        await mounted.setProps({});
        expect(sent()).toBe('2026-12-16');
      },
      PHASE,
    );

    scenario(
      'a reset puts the default back, also after a pick',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...WITH_DATE, name: 'due' },
          events: EVENTS,
        });
        await open(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await closed(mounted);
        await pointer.click(byId(mounted, 'reset'));
        await expect.poll(() => shown(mounted)).toBe('12/15/2026');
        expect(changes(mounted)).toEqual(['2026-12-16', DATE]);
        await pause(50);
        expect(shown(mounted)).toBe('12/15/2026');
      },
      PHASE,
    );
  });

  group('time zone', () => {
    scenario(
      "today is the time zone's",
      async ({ mount, keyboard }) => {
        // They are 26 hours apart, so never on the same day.
        const names: (string | null)[] = [];
        for (const timeZone of ['Etc/GMT+12', 'Pacific/Kiritimati']) {
          const mounted = await mount({
            template: due(),
            props: { locale: 'en-US', timeZone },
          });
          await open(mounted, keyboard);
          expect(active(mounted)!.getAttribute('aria-current')).toBe('date');
          names.push(focusedDay(mounted));
          await keyboard.press('Escape');
          await closed(mounted);
        }
        expect(names[0]).not.toBe(names[1]);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the group, the segments and the button',
      async ({ mount, spoken }) => {
        await mount({
          template: due(),
          props: { ...BASE, defaultValue: TODAY },
        });
        const phrases = await spoken();
        expect(phrases).toContain('group, Due date');
        expect(phrases).toContain(
          'spinbutton, day, max value 31, min value 1, current value 23',
        );
        expect(phrases).toContain(
          `button, Choose date, ${TODAY_NAME}, not expanded, has popup dialog`,
        );
        // The closed calendar is out of reach.
        expect(phrases.some((each) => each.startsWith('gridcell'))).toBe(false);
      },
      PHASE,
    );

    scenario(
      'open, reads the dialog with its calendar, and only that',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({ template: due(), props: WITH_DATE });
        await open(mounted, keyboard);
        const phrases = saidOnce(await spoken());
        expect(phrases).toContain('dialog, Due date');
        expect(phrases).toContain('grid, December 2026');
        expect(phrases).toContain(`gridcell, ${DATE_NAME}, selected`);
        expect(phrases.some((each) => each.startsWith('spinbutton'))).toBe(
          false,
        );
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    const listed = () =>
      createAgent()
        .snapshot()
        .filter(({ component }) =>
          ['date-picker', 'date-input', 'calendar', 'popover'].includes(
            component,
          ),
        );

    scenario(
      'lists one picker, opens it, and sets and clears its value, rendering nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...WITH_DATE, maxValue: '2027-12-31' },
          events: EVENTS,
        });
        const [entry, ...others] = listed();
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'date-picker',
          label: 'Due date',
          value: DATE,
          open: false,
          // The bridge adds a press for the button inside.
          actions: expect.arrayContaining(['setValue', 'clear', 'setOpen']),
        });
        const renders = mounted.renderCount();
        const act = async (action: string, ...args: unknown[]) =>
          (
            await createAgent().act({
              steps: [
                { ref: 'Due date', action, ...(args.length ? { args } : {}) },
              ],
            })
          ).ok;
        expect(await act('setValue', '2026-12-24')).toBe(true);
        expect(shown(mounted)).toBe('12/24/2026');
        // What a person can't pick is refused, as in a calendar.
        expect(await act('setValue', '2028-01-01')).toBe(false);
        expect(await act('setOpen', true)).toBe(true);
        await expect.poll(() => isShown(mounted)).toBe(true);
        expect(await act('setOpen', false)).toBe(true);
        await closed(mounted);
        expect(await act('clear')).toBe(true);
        expect(shown(mounted)).toBe('//');
        expect(changes(mounted)).toEqual(['2026-12-24', null]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    const NEEDS = { ...PHASE, needs: ['screenReader'] } as const;

    scenario(
      'Shift + Tab from outside reads the button with its date, in its field',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(due()),
          props: WITH_DATE,
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        const heard = await screenReader.spoken();
        expect.soft(heard).toMatch(/Due date/);
        expect.soft(heard).toMatch(/Choose date, Tuesday, December 15, 2026/);
        expect(active(mounted)).toBe(mounted.part('trigger'));
      },
      NEEDS,
    );

    scenario(
      'opening reads the dialog and its day, and a pick reads the button with the new date',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(due()),
          props: WITH_DATE,
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        await screenReader.press('Enter');
        const opened = await screenReader.spoken();
        expect.soft(opened).toMatch(/Tuesday, December 15, 2026, selected/);
        await screenReader.press('ArrowRight');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Wednesday, December 16, 2026/);
        await screenReader.press('Enter');
        const picked = await screenReader.spoken();
        expect
          .soft(picked)
          .toMatch(/Choose date, Wednesday, December 16, 2026/);
        expect(active(mounted)).toBe(mounted.part('trigger'));
      },
      NEEDS,
    );
  });

  group('exit', () => {
    scenario(
      'isExiting while it closes, until its exit animation ends',
      async ({ mount }) => {
        const mounted = await mount({
          template: [HELD_EXIT, due()],
          props: WITH_DATE,
        });
        await expectExitInState(mounted, mounted.part('popover'));
      },
      EXITING,
    );
  });
});

/** A picker mounted on this machine as it is, not as an iPhone. */
async function onOther(
  mount: (request: {
    template: TemplateElement;
    props: Partial<DatePickerProps>;
  }) => Promise<MountedPicker>,
): Promise<MountedPicker> {
  return mount({ template: due(), props: WITH_DATE });
}

/**
 * DatePicker in UniAria's Form: the picker counts as one field, so going into
 * its calendar isn't leaving it.
 */
export const datePickerFormConformance = defineConformance<
  FormProps,
  FormState
>('form', ({ scenario, group }) => {
  group('date picker', () => {
    const invoice = (props: Readonly<Record<string, unknown>> = {}) =>
      h(
        'form',
        { part: 'root', 'aria-label': 'Invoice' },
        nested(
          COMPONENT,
          { ...BASE, name: 'due', ...props },
          withErrorText(due()),
        ),
        h('button', { type: 'submit', id: 'submit' }, 'Save'),
        h('input', { id: 'after', 'aria-label': 'After' }),
      );
    const message = (mounted: AnyMounted) =>
      mounted.container.querySelector<HTMLElement>(
        partSelector(COMPONENT, 'errorText'),
      )!.textContent;

    scenario(
      'the form holds the picked date, and hears no blur while focus is in the calendar',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: invoice({ isRequired: true }),
          props: { validationTrigger: 'blur' } as Partial<FormProps>,
        });
        const status = () => mounted.state().fields.due?.status;
        await open(mounted, keyboard);
        await pause(100);
        expect(status()).toBe('unvalidated');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(mounted.state().values).toEqual({ due: TODAY });
        byId(mounted, 'after').focus();
        await expect.poll(status).toBe('valid');
      },
      PHASE,
    );

    scenario(
      'Enter on half a date closes the calendar, and the form shows its error',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: invoice({ shouldOpenOnPress: true }),
          props: { handleSubmit: () => undefined },
          events: ['submitted', 'submitFailed'],
        });
        await pointer.click(segment(mounted, 0));
        await expect.poll(() => isShown(mounted)).toBe(true);
        await keyboard.press('5');
        await keyboard.press('Enter');
        await closed(mounted);
        await expect.poll(() => mounted.eventNames()).toEqual(['submitFailed']);
        await expect.poll(() => message(mounted)).toBe('Enter a valid date');
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 1));
      },
      PHASE,
    );
  });
});

/** The template with an error the form writes. */
function withErrorText(node: TemplateElement): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    ...node.children,
    h('p', { part: 'error' }, h('span', { part: 'errorText' })),
  );
}

/** DatePicker in UniAria's Dialog: Escape closes one of them at a time. */
export const datePickerDialogConformance = defineConformance<
  DialogProps,
  DialogState
>('dialog', ({ scenario, group }) => {
  group('date picker', () => {
    const trip = (props: Readonly<Record<string, unknown>> = {}) => [
      h('button', { part: 'trigger' }, 'Edit'),
      h(
        'dialog',
        { part: 'root' },
        h('h2', { part: 'title' }, 'Trip'),
        nested(COMPONENT, { ...WITH_DATE, ...props }, due()),
        h('button', { id: 'inside', type: 'button' }, 'Save'),
      ),
    ];

    scenario(
      'Escape in the calendar closes the calendar alone, then the dialog',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: trip(),
          props: { defaultOpen: true },
        });
        await expect
          .poll(() => mounted.part('root').matches(':modal'))
          .toBe(true);
        await open(mounted, keyboard);
        expect(focusedDay(mounted)).toBe(DATE_NAME);
        await keyboard.press('Escape');
        await closed(mounted);
        expect(mounted.state().isOpen).toBe(true);
        await expect
          .poll(() => active(mounted)?.dataset.element)
          .toBe('Trigger');
        await keyboard.press('Escape');
        await expect.poll(() => mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );

    scenario(
      'Escape in a segment closes the calendar under it alone, then the dialog',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: trip({ shouldOpenOnPress: true }),
          props: { defaultOpen: true },
        });
        await expect
          .poll(() => mounted.part('root').matches(':modal'))
          .toBe(true);
        await pointer.click(segment(mounted, 1));
        await expect.poll(() => isShown(mounted)).toBe(true);
        expect(active(mounted)).toBe(segment(mounted, 1));
        await keyboard.press('Escape');
        await closed(mounted);
        expect(mounted.state().isOpen).toBe(true);
        await expect.poll(() => active(mounted)).toBe(segment(mounted, 1));
        await keyboard.press('Escape');
        await expect.poll(() => mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );
  });
});
