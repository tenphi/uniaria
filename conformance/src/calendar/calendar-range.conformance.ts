/**
 * Calendar conformance, step 2, from the specs approved by @tenphi on
 * 2026-12-23 (`packages/core/src/components/calendar/spec.md` and
 * `packages/core/src/components/dates.md`): picking a range with two
 * presses, keys or a mouse drag, its preview and its rules; several months
 * side by side, whose places go on counting; the month and year selects;
 * announcements, spoken output, render counts, the agent bridge, a Form and
 * a dialog around it. Also a selected day's name on Apple's devices and on
 * Windows, which changes step 1 too (`selectedLabel`; owner, 2026-12-23).
 *
 * Phase 43. Every scenario here is skipped until the implementation raises
 * the adapters to it. Step 1's are in `calendar.conformance.ts`.
 *
 * Every scenario sets `today` and `locale`. December 2026 starts on a
 * Tuesday, and `en-US` weeks on Sunday: December 1 is in place 2. January 1,
 * 2027 is a Friday: place 5 of its own grid, so 47 as the second month.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateElement, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import type { DialogProps, DialogState } from '../dialog/types';
import type { FormProps, FormState } from '../form/types';
import { dateNameOf, onPlatform, saidOnce, SELECTED } from './fixtures';
import type { CalendarProps, CalendarState } from './types';

type MountedCalendar = Mounted<CalendarProps, CalendarState>;

const PHASE = { phase: 43 } as const;
const TOUCH = { phase: 43, needs: ['touch'] } as const;

const COMPONENT = 'calendar';
const EVENTS = ['valueChange', 'monthChange'];

const TODAY = '2026-12-23';
const BASE = { today: TODAY, locale: 'en-US' } as const;
const RANGE = { ...BASE, selectionMode: 'range' } as const;

const times = (length: number) => Array.from({ length }, (_, index) => index);

interface CalendarMarkup {
  /** How many months the markup has. */
  readonly months?: number;
  readonly hasHeading?: boolean;
  readonly hasGridHeadings?: boolean;
  readonly hasSelects?: boolean;
}

/** A calendar "Stay": the buttons, the heading and each month's places. */
function calendar({
  months = 1,
  hasHeading = true,
  hasGridHeadings = false,
  hasSelects = false,
}: CalendarMarkup = {}): TemplateElement {
  const day = (place: number) =>
    h(
      'td',
      { part: 'day', 'data-key': String(place) },
      h('span', { part: 'dayNumber', 'data-key': String(place) }),
    );
  const grid = (index: number) => [
    ...(hasGridHeadings
      ? [h('h3', { part: 'gridHeading', 'data-key': String(index) })]
      : []),
    h(
      'table',
      { part: 'grid', 'data-key': String(index) },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          ...times(7).map((column) =>
            h('th', {
              part: 'weekday',
              'data-key': String(index * 7 + column),
            }),
          ),
        ),
      ),
      h(
        'tbody',
        {},
        ...times(6).map((row) => {
          const week = index * 6 + row;
          return h(
            'tr',
            { part: 'week', 'data-key': String(week) },
            ...times(7).map((column) => day(week * 7 + column)),
          );
        }),
      ),
    ),
  ];
  return h(
    'div',
    { part: 'root', 'aria-label': 'Stay' },
    h('button', { part: 'previous' }, '‹'),
    ...(hasSelects
      ? [
          h('select', { part: 'monthSelect' }),
          h('select', { part: 'yearSelect' }),
        ]
      : []),
    ...(hasHeading ? [h('h2', { part: 'heading' })] : []),
    h('button', { part: 'next' }, '›'),
    ...times(months).flatMap(grid),
  );
}

/** Text fields and plain text around the calendar. */
const between = (node: TemplateNode): TemplateNode[] => [
  h('input', { id: 'before', 'aria-label': 'Before' }),
  h('p', { id: 'text' }, 'Pick your stay'),
  node,
  h('input', { id: 'after', 'aria-label': 'After' }),
];

const byId = (mounted: { readonly container: HTMLElement }, id: string) =>
  mounted.container.querySelector<HTMLElement>(`#${id}`)!;

function itemPart(
  mounted: { readonly container: HTMLElement },
  part: string,
  key: string | number,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

/** The day of a date, found by the public state. */
function day(mounted: MountedCalendar, date: string): HTMLElement {
  const place = mounted.state().dates.indexOf(date);
  if (place < 0) throw new Error(`${date} isn't shown.`);
  return itemPart(mounted, 'day', place);
}

const dateOf = (mounted: MountedCalendar, element: HTMLElement) =>
  mounted.state().dates[Number(element.dataset.key)] ?? null;

/** The dates whose day has an attribute. */
const datesWith = (mounted: MountedCalendar, attribute: string) =>
  mounted
    .parts('day')
    .filter((element) => element.hasAttribute(attribute))
    .map((element) => dateOf(mounted, element));

/** The dates from one to another of the same month, as `2026-12`, 3, 5. */
const span = (month: string, from: number, to: number) =>
  times(to - from + 1).map(
    (index) => `${month}-${String(from + index).padStart(2, '0')}`,
  );

const tabStop = (mounted: MountedCalendar) => {
  const stops = mounted
    .parts('day')
    .filter((element) => element.getAttribute('tabindex') === '0');
  expect(stops.length, 'tab stops').toBeLessThanOrEqual(1);
  return stops[0] ? dateOf(mounted, stops[0]) : undefined;
};

const activeElement = (mounted: { readonly container: HTMLElement }) =>
  mounted.container.ownerDocument.activeElement as HTMLElement | null;

const nameOf = (date: string) =>
  new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

/** The date of the day with focus, checked by its accessible name. */
function focusedDate(mounted: MountedCalendar): string | null {
  const active = activeElement(mounted);
  if (active?.dataset.element !== 'Day') return null;
  const date = dateOf(mounted, active);
  expect(dateNameOf(active)).toBe(date && nameOf(date));
  return date;
}

const details = (mounted: MountedCalendar, name: string) =>
  mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
const changes = (mounted: MountedCalendar) => details(mounted, 'valueChange');
const months = (mounted: MountedCalendar) => details(mounted, 'monthChange');

const isSelecting = (mounted: MountedCalendar) =>
  mounted.part('root').hasAttribute('data-selecting');

/** Records why each change was asked for, as `value: option`. */
const withReasons = () => {
  const reasons: string[] = [];
  const record = (name: string) => (_detail: unknown, change: unknown) => {
    reasons.push(`${name}: ${(change as { reason: string }).reason}`);
  };
  return {
    reasons,
    props: {
      onValueChange: record('value'),
      onMonthChange: record('month'),
    } as Partial<CalendarProps>,
  };
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Long enough for an announcement to reach its live region and be heard. */
const settle = () => pause(500);

/** What a select offers, as its texts. */
const optionTexts = (select: HTMLElement) =>
  Array.from((select as HTMLSelectElement).options).map((each) => each.text);
const chosen = (select: HTMLElement) => {
  const { selectedOptions } = select as HTMLSelectElement;
  return selectedOptions[0]?.text;
};
/** Chooses an option as the browser's own list does. */
function choose(select: HTMLElement, text: string): void {
  const element = select as HTMLSelectElement;
  const option = Array.from(element.options).find((each) => each.text === text);
  if (!option) throw new Error(`No option "${text}".`);
  element.focus();
  option.selected = true;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

export const calendarRangeConformance = defineConformance<
  CalendarProps,
  CalendarState
>(COMPONENT, ({ scenario, group }) => {
  group('picking a range', () => {
    scenario(
      'two presses pick it, and only the second is reported',
      async ({ mount, pointer }) => {
        const { reasons, props } = withReasons();
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, ...props },
          events: EVENTS,
        });
        expect(mounted.part('grid').getAttribute('aria-multiselectable')).toBe(
          'true',
        );
        expect(mounted.state().value).toBe(null);
        expect(isSelecting(mounted)).toBe(false);
        await pointer.click(day(mounted, '2026-12-08'));
        expect(isSelecting(mounted)).toBe(true);
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state().value).toBe(null);
        await pointer.click(day(mounted, '2026-12-11'));
        expect(isSelecting(mounted)).toBe(false);
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-11']]);
        expect(mounted.state().value).toEqual(['2026-12-08', '2026-12-11']);
        expect(mounted.state().preview).toBe(null);
        expect(reasons).toEqual(['value: option']);
        expect(focusedDate(mounted)).toBe('2026-12-11');
      },
      PHASE,
    );

    scenario(
      'every day of it is selected, and its ends are marked, on the day and its number',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, defaultValue: ['2026-12-08', '2026-12-11'] },
        });
        const all = span('2026-12', 8, 11);
        expect(datesWith(mounted, 'data-in-range')).toEqual(all);
        expect(datesWith(mounted, 'data-selected')).toEqual(all);
        expect(datesWith(mounted, 'aria-selected')).toEqual(all);
        expect(day(mounted, '2026-12-09').getAttribute('aria-selected')).toBe(
          'true',
        );
        expect(datesWith(mounted, 'data-range-start')).toEqual(['2026-12-08']);
        expect(datesWith(mounted, 'data-range-end')).toEqual(['2026-12-11']);
        expect(tabStop(mounted)).toBe('2026-12-08');
        for (const cell of mounted.parts('day')) {
          const number = itemPart(mounted, 'dayNumber', cell.dataset.key!);
          for (const name of [
            'data-in-range',
            'data-range-start',
            'data-range-end',
            'data-selected',
          ]) {
            expect(number.hasAttribute(name), name).toBe(
              cell.hasAttribute(name),
            );
          }
        }
      },
      PHASE,
    );

    scenario(
      'the second end may come before the first',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-11'));
        await pointer.click(day(mounted, '2026-12-08'));
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-11']]);
      },
      PHASE,
    );

    scenario(
      'the same day twice is a range of one day, with allowsEmpty too',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, allowsEmpty: true },
          events: EVENTS,
        });
        const cell = day(mounted, '2026-12-08');
        await pointer.click(cell);
        await pointer.click(cell);
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-08']]);
        expect(cell.hasAttribute('data-range-start')).toBe(true);
        expect(cell.hasAttribute('data-range-end')).toBe(true);
        // A press on the range starts a new one, and clears nothing.
        await pointer.click(cell);
        expect(isSelecting(mounted)).toBe(true);
        expect(changes(mounted)).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'while one end is picked, it alone is selected, and the value stays as it was',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, defaultValue: ['2026-12-08', '2026-12-11'] },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-16'));
        for (const name of [
          'aria-selected',
          'data-selected',
          'data-in-range',
          'data-range-start',
          'data-range-end',
        ]) {
          expect(datesWith(mounted, name), name).toEqual(['2026-12-16']);
        }
        expect(mounted.state().value).toEqual(['2026-12-08', '2026-12-11']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Enter and Space pick both ends, on into another month',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        day(mounted, '2026-12-30').focus();
        await keyboard.press('Enter');
        expect(isSelecting(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        expect(focusedDate(mounted)).toBe('2027-01-06');
        expect(isSelecting(mounted)).toBe(true);
        expect(mounted.state().preview).toEqual(['2026-12-30', '2027-01-06']);
        expect(datesWith(mounted, 'data-in-range')).toEqual(
          span('2027-01', 1, 6),
        );
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([['2026-12-30', '2027-01-06']]);
      },
      PHASE,
    );

    scenario(
      'a press on a day of the month after picks the end and shows its month',
      async ({ mount, pointer }) => {
        const { reasons, props } = withReasons();
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, hasAdjacentDays: true, ...props },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-30'));
        await pointer.click(day(mounted, '2027-01-02'));
        expect(changes(mounted)).toEqual([['2026-12-30', '2027-01-02']]);
        expect(mounted.state().month).toBe('2027-01');
        expect(focusedDate(mounted)).toBe('2027-01-02');
        expect(datesWith(mounted, 'data-selected')).toEqual([
          // Its month's days around show too.
          '2026-12-30',
          '2026-12-31',
          '2027-01-01',
          '2027-01-02',
        ]);
        expect(reasons).toEqual(['value: option', 'month: option']);
      },
      PHASE,
    );
  });

  group('the preview', () => {
    scenario(
      'follows the pointer or focus, whichever moved last, and selects nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        await pointer.move(day(mounted, '2026-12-10'));
        expect(mounted.state().preview).toBe(null);
        await pointer.click(day(mounted, '2026-12-09'));
        expect(mounted.state().preview).toEqual(['2026-12-09', '2026-12-09']);
        await pointer.move(day(mounted, '2026-12-11'));
        expect(mounted.state().preview).toEqual(['2026-12-09', '2026-12-11']);
        expect(datesWith(mounted, 'data-in-range')).toEqual(
          span('2026-12', 9, 11),
        );
        expect(datesWith(mounted, 'data-range-end')).toEqual(['2026-12-11']);
        expect(datesWith(mounted, 'aria-selected')).toEqual(['2026-12-09']);
        // Focus is still on the first end.
        await keyboard.press('ArrowLeft');
        expect(mounted.state().preview).toEqual(['2026-12-08', '2026-12-09']);
        expect(datesWith(mounted, 'data-range-start')).toEqual(['2026-12-08']);
        expect(datesWith(mounted, 'data-range-end')).toEqual(['2026-12-09']);
        await pointer.move(day(mounted, '2026-12-14'));
        expect(mounted.state().preview).toEqual(['2026-12-09', '2026-12-14']);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'goes back to the focused day when the pointer leaves the calendar',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: between(calendar()),
          props: RANGE,
        });
        await pointer.click(day(mounted, '2026-12-09'));
        await keyboard.press('ArrowRight');
        await pointer.move(day(mounted, '2026-12-17'));
        expect(mounted.state().preview).toEqual(['2026-12-09', '2026-12-17']);
        await pointer.move(byId(mounted, 'text'));
        expect(mounted.state().preview).toEqual(['2026-12-09', '2026-12-10']);
        // No day has focus: only the first end shows.
        mounted.part('next').focus();
        await pointer.move(day(mounted, '2026-12-17'));
        await pointer.move(byId(mounted, 'text'));
        expect(mounted.state().preview).toBe(null);
        expect(datesWith(mounted, 'data-in-range')).toEqual(['2026-12-09']);
      },
      PHASE,
    );
  });

  group('dropping the first end', () => {
    scenario(
      'Escape drops it and is taken, from a day and from Next; the next Escape is left alone',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, defaultValue: ['2026-12-08', '2026-12-11'] },
          events: EVENTS,
        });
        const taken: boolean[] = [];
        const { ownerDocument } = mounted.container;
        const onKeyDown = (event: KeyboardEvent) => {
          if (event.key === 'Escape') taken.push(event.defaultPrevented);
        };
        ownerDocument.addEventListener('keydown', onKeyDown);
        await pointer.click(day(mounted, '2026-12-16'));
        await keyboard.press('Escape');
        expect(isSelecting(mounted)).toBe(false);
        expect(datesWith(mounted, 'data-selected')).toEqual(
          span('2026-12', 8, 11),
        );
        expect(focusedDate(mounted)).toBe('2026-12-16');
        await keyboard.press('Escape');
        await pointer.click(day(mounted, '2026-12-16'));
        mounted.part('next').focus();
        await keyboard.press('Escape');
        expect(isSelecting(mounted)).toBe(false);
        ownerDocument.removeEventListener('keydown', onKeyDown);
        expect(taken).toEqual([true, false, true]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'focus leaving the calendar drops it, by Tab and by a press on nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: between(calendar()),
          props: RANGE,
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-16'));
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        expect(isSelecting(mounted)).toBe(false);
        await pointer.click(day(mounted, '2026-12-16'));
        expect(isSelecting(mounted)).toBe(true);
        await pointer.click(byId(mounted, 'text'));
        await expect.poll(() => isSelecting(mounted)).toBe(false);
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state().value).toBe(null);
      },
      PHASE,
    );

    scenario(
      'Previous, Next, a select and a press between the days keep it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between(calendar({ hasSelects: true })),
          props: RANGE,
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-30'));
        await pointer.click(mounted.part('next'));
        expect(isSelecting(mounted)).toBe(true);
        await pointer.click(mounted.part('heading'));
        await pause(50);
        expect(isSelecting(mounted)).toBe(true);
        choose(mounted.part('monthSelect'), 'February');
        expect(isSelecting(mounted)).toBe(true);
        await pointer.click(day(mounted, '2027-02-04'));
        expect(changes(mounted)).toEqual([['2026-12-30', '2027-02-04']]);
      },
      PHASE,
    );

    scenario(
      'a calendar that stops picking ranges drops it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        const changed: readonly Partial<CalendarProps>[] = [
          { isDisabled: true },
          { isReadOnly: true },
          { selectionMode: 'single' },
          // It can't be an end any more.
          { minValue: '2026-12-20' },
          { unavailableDates: ['2026-12-16'] },
        ];
        for (const props of changed) {
          await pointer.click(day(mounted, '2026-12-16'));
          expect(isSelecting(mounted)).toBe(true);
          await mounted.setProps(props);
          const name = Object.keys(props)[0]!;
          expect(isSelecting(mounted), name).toBe(false);
          expect(datesWith(mounted, 'data-in-range'), name).toEqual([]);
          await mounted.setProps({
            isDisabled: false,
            isReadOnly: false,
            selectionMode: 'range',
            minValue: undefined,
            unavailableDates: undefined,
          });
          expect(isSelecting(mounted), name).toBe(false);
        }
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('the rules of a range', () => {
    scenario(
      'days that would make it too short or too long cannot end it, and keep focus',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, minDays: 3, maxDays: 5 },
          events: EVENTS,
        });
        expect(datesWith(mounted, 'aria-disabled')).toEqual([]);
        await pointer.click(day(mounted, '2026-12-16'));
        const free = ['2026-12-12', '2026-12-13', '2026-12-14']
          .concat('2026-12-16')
          .concat('2026-12-18', '2026-12-19', '2026-12-20');
        const others = span('2026-12', 1, 31).filter(
          (date) => !free.includes(date),
        );
        expect(datesWith(mounted, 'aria-disabled')).toEqual(others);
        expect(datesWith(mounted, 'data-disabled')).toEqual(others);
        expect(datesWith(mounted, 'data-unavailable')).toEqual([]);
        // Too short by itself.
        expect(mounted.state().preview).toBe(null);
        await pointer.click(day(mounted, '2026-12-16'));
        await pointer.click(day(mounted, '2026-12-17'));
        await pointer.click(day(mounted, '2026-12-21'));
        expect(changes(mounted)).toEqual([]);
        expect(isSelecting(mounted)).toBe(true);
        // The arrows go on past them.
        expect(focusedDate(mounted)).toBe('2026-12-21');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state().preview).toBe(null);
        expect(datesWith(mounted, 'data-in-range')).toEqual(['2026-12-16']);
        await keyboard.press('ArrowLeft');
        expect(mounted.state().preview).toEqual(['2026-12-16', '2026-12-20']);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['2026-12-16', '2026-12-20']]);
        expect(datesWith(mounted, 'aria-disabled')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a range cannot run over an unavailable day, either way',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, unavailableDates: ['2026-12-10', '2026-12-18'] },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-14'));
        expect(datesWith(mounted, 'data-disabled')).toEqual([
          ...span('2026-12', 1, 10),
          ...span('2026-12', 18, 31),
        ]);
        expect(datesWith(mounted, 'data-unavailable')).toEqual([
          '2026-12-10',
          '2026-12-18',
        ]);
        await pointer.click(day(mounted, '2026-12-21'));
        await pointer.click(day(mounted, '2026-12-09'));
        expect(changes(mounted)).toEqual([]);
        await pointer.click(day(mounted, '2026-12-17'));
        expect(changes(mounted)).toEqual([['2026-12-14', '2026-12-17']]);
      },
      PHASE,
    );

    scenario(
      'allowsUnavailableInRange lets it, but never ends on one, and those inside are not selected',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: {
            ...RANGE,
            unavailableDates: ['2026-12-10', '2026-12-18'],
            allowsUnavailableInRange: true,
          },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-18'));
        expect(isSelecting(mounted)).toBe(false);
        await pointer.click(day(mounted, '2026-12-14'));
        await pointer.click(day(mounted, '2026-12-10'));
        expect(changes(mounted)).toEqual([]);
        await pointer.click(day(mounted, '2026-12-08'));
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-14']]);
        expect(datesWith(mounted, 'data-in-range')).toEqual(
          span('2026-12', 8, 14),
        );
        const picked = span('2026-12', 8, 14).filter(
          (date) => date !== '2026-12-10',
        );
        expect(datesWith(mounted, 'aria-selected')).toEqual(picked);
        expect(datesWith(mounted, 'data-selected')).toEqual(picked);
      },
      PHASE,
    );
  });

  group('the value of a range', () => {
    scenario(
      'a pair is sorted, equal ends are one day, and one outside the limits is shown',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, value: ['2026-12-11', '2026-12-08'] },
        });
        expect(mounted.state().value).toEqual(['2026-12-08', '2026-12-11']);
        await mounted.setProps({ value: ['2026-12-09', '2026-12-09'] });
        expect(datesWith(mounted, 'data-selected')).toEqual(['2026-12-09']);
        await mounted.setProps({
          value: ['2026-12-03', '2026-12-06'],
          minValue: '2026-12-05',
          maxDays: 2,
        });
        expect(mounted.state().value).toEqual(['2026-12-03', '2026-12-06']);
        expect(datesWith(mounted, 'data-selected')).toEqual(
          span('2026-12', 3, 6),
        );
      },
      PHASE,
    );

    scenario(
      'anything but two dates counts as none',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, value: '2026-12-08' },
        });
        for (const value of [
          '2026-12-08',
          [],
          ['2026-12-08'],
          ['2026-12-08', '2026-02-31'],
          ['2026-12-08', '2026-12-09', '2026-12-10'],
          null,
        ]) {
          await mounted.setProps({ value });
          expect(mounted.state().value, JSON.stringify(value)).toBe(null);
          expect(datesWith(mounted, 'data-in-range')).toEqual([]);
        }
      },
      PHASE,
    );

    scenario(
      'a controlled range changes only when the consumer changes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, value: ['2026-12-08', '2026-12-11'] },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-16'));
        await pointer.click(day(mounted, '2026-12-18'));
        expect(changes(mounted)).toEqual([['2026-12-16', '2026-12-18']]);
        expect(isSelecting(mounted)).toBe(false);
        expect(datesWith(mounted, 'data-selected')).toEqual(
          span('2026-12', 8, 11),
        );
        await mounted.setProps({ value: ['2026-12-16', '2026-12-18'] });
        expect(datesWith(mounted, 'data-selected')).toEqual(
          span('2026-12', 16, 18),
        );
      },
      PHASE,
    );

    scenario(
      'a value set from outside drops the first end, but the range asked for that arrives late does not, nor does it move focus',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, value: null },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-08'));
        await mounted.setProps({ value: ['2026-12-01', '2026-12-02'] });
        expect(isSelecting(mounted)).toBe(false);
        expect(datesWith(mounted, 'data-selected')).toEqual([
          '2026-12-01',
          '2026-12-02',
        ]);
        await pointer.click(day(mounted, '2026-12-08'));
        await pointer.click(day(mounted, '2026-12-11'));
        // The consumer saves it first, while the person starts another one.
        await pointer.click(day(mounted, '2026-12-16'));
        await keyboard.press('ArrowRight');
        await mounted.setProps({ value: ['2026-12-08', '2026-12-11'] });
        expect(isSelecting(mounted)).toBe(true);
        expect(focusedDate(mounted)).toBe('2026-12-17');
        expect(mounted.state().preview).toEqual(['2026-12-16', '2026-12-17']);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([
          ['2026-12-08', '2026-12-11'],
          ['2026-12-16', '2026-12-17'],
        ]);
      },
      PHASE,
    );
  });

  group('the mouse drag', () => {
    scenario(
      'picks both ends at once, reported on release, rendering nothing',
      async ({ mount, pointer }) => {
        const { reasons, props } = withReasons();
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, ...props },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await pointer.down(day(mounted, '2026-12-08'));
        await pointer.move(day(mounted, '2026-12-09'));
        expect(isSelecting(mounted)).toBe(true);
        await pointer.move(day(mounted, '2026-12-17'));
        expect(mounted.state().preview).toEqual(['2026-12-08', '2026-12-17']);
        expect(day(mounted, '2026-12-08').hasAttribute('data-pressed')).toBe(
          false,
        );
        expect(mounted.eventNames()).toEqual([]);
        await pointer.up();
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-17']]);
        expect(reasons).toEqual(['value: drag']);
        expect(isSelecting(mounted)).toBe(false);
        expect(focusedDate(mounted)).toBe('2026-12-17');
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'on an end of the range moves that end, past the other one too',
      async ({ mount, pointer }) => {
        const { reasons, props } = withReasons();
        const mounted = await mount({
          template: calendar(),
          props: {
            ...RANGE,
            defaultValue: ['2026-12-08', '2026-12-11'],
            ...props,
          },
          events: EVENTS,
        });
        const drag = async (from: string, to: string) => {
          await pointer.down(day(mounted, from));
          await pointer.move(day(mounted, to));
          await pointer.up();
        };
        await drag('2026-12-11', '2026-12-14');
        await drag('2026-12-08', '2026-12-17');
        // From inside it, a new one.
        await drag('2026-12-15', '2026-12-16');
        expect(changes(mounted)).toEqual([
          ['2026-12-08', '2026-12-14'],
          ['2026-12-14', '2026-12-17'],
          ['2026-12-15', '2026-12-16'],
        ]);
        expect(reasons).toEqual(['value: drag', 'value: drag', 'value: drag']);
      },
      PHASE,
    );

    scenario(
      'back on the first day it is a range of one day; within one day it is a press',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        const cell = day(mounted, '2026-12-08');
        await pointer.down(cell);
        await pointer.move(day(mounted, '2026-12-09'));
        await pointer.move(cell);
        await pointer.up();
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-08']]);
        // Its number isn't the cell's centre.
        await pointer.down(itemPart(mounted, 'dayNumber', cell.dataset.key!));
        await pointer.move(cell);
        await pointer.up();
        expect(isSelecting(mounted)).toBe(true);
        expect(changes(mounted)).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'off the days, the last day reached counts; off the first day alone, nothing is picked',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        await pointer.down(day(mounted, '2026-12-01'));
        await pointer.move(mounted.part('heading'));
        await pointer.up();
        expect(isSelecting(mounted)).toBe(false);
        expect(changes(mounted)).toEqual([]);
        await pointer.down(day(mounted, '2026-12-08'));
        await pointer.move(day(mounted, '2026-12-02'));
        await pointer.move(mounted.part('heading'));
        expect(mounted.state().preview).toEqual(['2026-12-02', '2026-12-08']);
        await pointer.up();
        expect(changes(mounted)).toEqual([['2026-12-02', '2026-12-08']]);
      },
      PHASE,
    );

    scenario(
      'on a day that cannot end it, nothing changes, and none starts on a day that cannot be picked',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: {
            ...RANGE,
            defaultValue: ['2026-12-01', '2026-12-02'],
            unavailableDates: ['2026-12-10'],
          },
          events: EVENTS,
        });
        await pointer.down(day(mounted, '2026-12-08'));
        await pointer.move(day(mounted, '2026-12-09'));
        await pointer.move(day(mounted, '2026-12-14'));
        expect(mounted.state().preview).toBe(null);
        await pointer.up();
        await pointer.down(day(mounted, '2026-12-10'));
        await pointer.move(day(mounted, '2026-12-14'));
        await pointer.up();
        expect(isSelecting(mounted)).toBe(false);
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state().value).toEqual(['2026-12-01', '2026-12-02']);
      },
      PHASE,
    );

    scenario(
      'with one end picked, it ends the range on the day it is released on',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-08'));
        await pointer.down(day(mounted, '2026-12-14'));
        await pointer.move(day(mounted, '2026-12-16'));
        await pointer.up();
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-16']]);
      },
      PHASE,
    );

    scenario(
      'on a day of the month after, the release shows its month',
      async ({ mount, pointer }) => {
        const { reasons, props } = withReasons();
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, hasAdjacentDays: true, ...props },
          events: EVENTS,
        });
        await pointer.down(day(mounted, '2026-12-30'));
        await pointer.move(day(mounted, '2027-01-02'));
        expect(mounted.state().month).toBe('2026-12');
        await pointer.up();
        expect(changes(mounted)).toEqual([['2026-12-30', '2027-01-02']]);
        expect(mounted.state().month).toBe('2027-01');
        expect(focusedDate(mounted)).toBe('2027-01-02');
        expect(reasons).toEqual(['value: drag', 'month: drag']);
      },
      PHASE,
    );

    scenario(
      'Escape cancels it, and so does the window losing focus',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, defaultValue: ['2026-12-08', '2026-12-11'] },
          events: EVENTS,
        });
        const taken: boolean[] = [];
        const { ownerDocument } = mounted.container;
        const onKeyDown = (event: KeyboardEvent) => {
          taken.push(event.defaultPrevented);
        };
        ownerDocument.addEventListener('keydown', onKeyDown);
        await pointer.down(day(mounted, '2026-12-11'));
        await pointer.move(day(mounted, '2026-12-14'));
        await keyboard.press('Escape');
        ownerDocument.removeEventListener('keydown', onKeyDown);
        expect(taken).toEqual([true]);
        expect(isSelecting(mounted)).toBe(false);
        await pointer.up();
        await pointer.down(day(mounted, '2026-12-11'));
        await pointer.move(day(mounted, '2026-12-14'));
        ownerDocument.defaultView!.dispatchEvent(new Event('blur'));
        await pointer.up();
        expect(isSelecting(mounted)).toBe(false);
        expect(changes(mounted)).toEqual([]);
        expect(datesWith(mounted, 'data-selected')).toEqual(
          span('2026-12', 8, 11),
        );
      },
      PHASE,
    );

    scenario(
      'none in a disabled or read-only calendar, nor when one date is picked',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...RANGE, isReadOnly: true },
          events: EVENTS,
        });
        for (const props of [
          { isReadOnly: true },
          { isReadOnly: false, isDisabled: true },
          { isDisabled: false, selectionMode: 'single' },
        ] as const) {
          await mounted.setProps(props);
          await pointer.down(day(mounted, '2026-12-08'));
          await pointer.move(day(mounted, '2026-12-14'));
          expect(isSelecting(mounted)).toBe(false);
          await pointer.up();
        }
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('touch', () => {
    scenario(
      'two taps pick a range, and a finger that moves drags none',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: calendar(),
          props: RANGE,
          events: EVENTS,
        });
        await touch.down(day(mounted, '2026-12-08'));
        await touch.move(day(mounted, '2026-12-17'));
        await touch.up();
        await pause(100);
        expect(isSelecting(mounted)).toBe(false);
        await touch.tap(day(mounted, '2026-12-08'));
        await expect.poll(() => isSelecting(mounted)).toBe(true);
        await touch.tap(day(mounted, '2026-12-11'));
        await expect
          .poll(() => changes(mounted))
          .toEqual([['2026-12-08', '2026-12-11']]);
      },
      TOUCH,
    );
  });

  group('several months', () => {
    const TWO = { ...BASE, visibleMonths: 2 } as const;

    scenario(
      'show side by side, their places counted on, each grid named by its month',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: TWO,
        });
        const { dates, month, heading } = mounted.state();
        expect(month).toBe('2026-12');
        expect(heading).toBe('December 2026 – January 2027');
        expect(mounted.part('heading').textContent).toBe(heading);
        expect(dates).toHaveLength(84);
        expect(dates[2]).toBe('2026-12-01');
        expect(dates[46]).toBe(null);
        expect(dates[47]).toBe('2027-01-01');
        expect(itemPart(mounted, 'dayNumber', 47).textContent).toBe('1');
        expect(itemPart(mounted, 'weekday', 7).textContent).toBe('Sun');
        expect(itemPart(mounted, 'weekday', 13).textContent).toBe('Sat');
        expect(itemPart(mounted, 'week', 6).getAttribute('aria-label')).toBe(
          '1 – 2',
        );
        const names = mounted
          .parts('grid')
          .map((grid) => grid.getAttribute('aria-label'));
        expect(names).toEqual(['December 2026', 'January 2027']);
        expect(itemPart(mounted, 'grid', 1).getAttribute('role')).toBe('grid');
        // One tab stop in all.
        expect(tabStop(mounted)).toBe(TODAY);
      },
      PHASE,
    );

    scenario(
      'a grid heading has its month and names its grid, and the heading spans one year',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar({ months: 2, hasGridHeadings: true }),
          props: { ...TWO, defaultMonth: '2026-11' },
        });
        expect(mounted.state().heading).toBe('November – December 2026');
        const headings = mounted.parts('gridHeading');
        expect(headings.map((each) => each.textContent)).toEqual([
          'November 2026',
          'December 2026',
        ]);
        mounted.parts('grid').forEach((grid, index) => {
          expect(headings[index]!.id).not.toBe('');
          expect(grid.getAttribute('aria-labelledby')).toBe(
            headings[index]!.id,
          );
          expect(grid.hasAttribute('aria-label')).toBe(false);
        });
        expect(headings[0]!.id).not.toBe(headings[1]!.id);
      },
      PHASE,
    );

    scenario(
      'days of the months around show only at the outer ends, so a date is there once',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: { ...TWO, hasAdjacentDays: true, hasFixedWeeks: true },
        });
        const shown = mounted.state().dates.filter((date) => date !== null);
        expect(new Set(shown).size).toBe(shown.length);
        expect(shown[0]).toBe('2026-11-29');
        expect(shown.at(-1)).toBe('2027-02-06');
        // After December and before January.
        expect(mounted.state().dates.slice(33, 47)).toEqual(
          times(14).map(() => null),
        );
        expect(itemPart(mounted, 'week', 5).hidden).toBe(false);
        expect(datesWith(mounted, 'data-adjacent')).toEqual([
          '2026-11-29',
          '2026-11-30',
          ...span('2027-02', 1, 6),
        ]);
      },
      PHASE,
    );

    scenario(
      'Previous and Next move by all of them, or by one month with shouldPageByMonth',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: TWO,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await pointer.click(mounted.part('next'));
        await pointer.click(mounted.part('previous'));
        expect(months(mounted)).toEqual(['2027-02', '2026-12']);
        expect(mounted.renderCount()).toBe(renders);
        await mounted.setProps({ shouldPageByMonth: true });
        await pointer.click(mounted.part('next'));
        await mounted.call('next');
        await mounted.call('previous');
        expect(months(mounted).slice(2)).toEqual([
          '2027-01',
          '2027-02',
          '2027-01',
        ]);
      },
      PHASE,
    );

    scenario(
      'paging stops at a limit, so no month wholly outside shows',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: { ...TWO, minValue: '2026-11-10', maxValue: '2027-02-10' },
          events: EVENTS,
        });
        await pointer.click(mounted.part('next'));
        expect(mounted.state()).toMatchObject({
          month: '2027-01',
          canGoPrevious: true,
          canGoNext: false,
        });
        expect(mounted.part('next').getAttribute('aria-disabled')).toBe('true');
        await pointer.click(mounted.part('previous'));
        await pointer.click(mounted.part('previous'));
        expect(mounted.state()).toMatchObject({
          month: '2026-11',
          canGoPrevious: false,
          canGoNext: true,
        });
        expect(months(mounted)).toEqual(['2027-01', '2026-11']);
      },
      PHASE,
    );

    scenario(
      'open on the value or today, moved back at the last limit, but on a month asked for as asked',
      async ({ mount }) => {
        const template = calendar({ months: 2 });
        const today = await mount({
          template,
          props: { ...TWO, maxValue: TODAY },
        });
        expect(today.state()).toMatchObject({
          month: '2026-11',
          canGoNext: false,
        });
        expect(tabStop(today)).toBe(TODAY);
        const value = await mount({
          template,
          props: {
            ...TWO,
            selectionMode: 'range',
            defaultValue: ['2026-08-10', '2026-09-10'],
            maxValue: TODAY,
          },
        });
        expect(value.state().month).toBe('2026-08');
        // Fewer months than the markup has: from the first one.
        const few = await mount({
          template,
          props: { ...TWO, minValue: '2026-12-01', maxValue: '2026-12-31' },
        });
        expect(few.state()).toMatchObject({
          month: '2026-12',
          canGoPrevious: false,
          canGoNext: false,
        });
        const asked = await mount({
          template,
          props: { ...TWO, defaultMonth: '2026-12', maxValue: TODAY },
        });
        expect(asked.state()).toMatchObject({
          month: '2026-12',
          canGoPrevious: true,
          canGoNext: false,
        });
      },
      PHASE,
    );

    scenario(
      'keys go from grid to grid without paging, then page as Next does',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: TWO,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        day(mounted, '2026-12-31').focus();
        await keyboard.press('ArrowRight');
        expect(focusedDate(mounted)).toBe('2027-01-01');
        await keyboard.press('ArrowLeft');
        await keyboard.press('PageDown');
        expect(focusedDate(mounted)).toBe('2027-01-31');
        expect(months(mounted)).toEqual([]);
        await keyboard.press('ArrowRight');
        expect(focusedDate(mounted)).toBe('2027-02-01');
        await keyboard.press('ArrowLeft');
        expect(focusedDate(mounted)).toBe('2027-01-31');
        expect(months(mounted)).toEqual(['2027-02', '2026-12']);
        expect(mounted.renderCount()).toBe(renders);
        await mounted.setProps({ shouldPageByMonth: true });
        await keyboard.press('ArrowRight');
        // Just far enough.
        expect(focusedDate(mounted)).toBe('2027-02-01');
        expect(mounted.state().month).toBe('2027-01');
        await keyboard.press('PageUp');
        await keyboard.press('PageUp');
        expect(focusedDate(mounted)).toBe('2026-12-01');
        expect(mounted.state().month).toBe('2026-12');
      },
      PHASE,
    );

    scenario(
      'focus on a date that is still shown after paging follows it to its new grid',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: { ...TWO, shouldPageByMonth: true },
        });
        const cell = day(mounted, '2027-01-14');
        cell.focus();
        await mounted.call('next');
        expect(focusedDate(mounted)).toBe('2027-01-14');
        expect(activeElement(mounted)).not.toBe(cell);
        expect(tabStop(mounted)).toBe('2027-01-14');
        // Its month is gone: the day Tab lands on.
        await mounted.call('next');
        expect(focusedDate(mounted)).toBe('2027-02-01');
      },
      PHASE,
    );

    scenario(
      'focus follows a controlled month once the consumer shows it, and stays where it went meanwhile',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(calendar({ months: 2 })),
          props: { ...TWO, month: '2026-12' },
          events: EVENTS,
        });
        day(mounted, '2027-01-31').focus();
        await keyboard.press('ArrowRight');
        expect(months(mounted)).toEqual(['2027-02']);
        expect(focusedDate(mounted)).toBe('2027-01-31');
        await pause(300);
        await mounted.setProps({ month: '2027-02' });
        expect(focusedDate(mounted)).toBe('2027-02-01');
        await keyboard.press('ArrowLeft');
        byId(mounted, 'after').focus();
        await pause(300);
        await mounted.setProps({ month: '2026-12' });
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );

    scenario(
      'showDate() leaves the months as they are for a date in any of them',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: TWO,
          events: EVENTS,
        });
        await mounted.call('showDate', '2027-01-20');
        expect(tabStop(mounted)).toBe('2027-01-20');
        expect(months(mounted)).toEqual([]);
        await mounted.call('showDate', '2027-03-20');
        expect(tabStop(mounted)).toBe('2027-03-20');
        expect(months(mounted)).toEqual(['2027-02']);
      },
      PHASE,
    );

    scenario(
      'a range runs from one grid to the next, by presses and by a drag',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar({ months: 2 }),
          props: { ...TWO, selectionMode: 'range' },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-30'));
        await pointer.click(day(mounted, '2027-01-02'));
        expect(datesWith(mounted, 'data-in-range')).toEqual([
          '2026-12-30',
          '2026-12-31',
          '2027-01-01',
          '2027-01-02',
        ]);
        expect(datesWith(mounted, 'data-range-end')).toEqual(['2027-01-02']);
        await pointer.down(day(mounted, '2026-12-10'));
        await pointer.move(day(mounted, '2027-01-05'));
        await pointer.up();
        expect(changes(mounted)).toEqual([
          ['2026-12-30', '2027-01-02'],
          ['2026-12-10', '2027-01-05'],
        ]);
        expect(months(mounted)).toEqual([]);
        expect(focusedDate(mounted)).toBe('2027-01-05');
      },
      PHASE,
    );
  });

  group('the month and year selects', () => {
    const template = calendar({ hasSelects: true, hasHeading: false });

    scenario(
      'list the months and the years around, choose the ones shown, and take other names',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template, props: BASE });
        const month = mounted.part('monthSelect');
        const year = mounted.part('yearSelect');
        expect(month.getAttribute('aria-label')).toBe('Month');
        expect(year.getAttribute('aria-label')).toBe('Year');
        expect(optionTexts(month)).toHaveLength(12);
        expect(optionTexts(month)[0]).toBe('January');
        expect(chosen(month)).toBe('December');
        expect(optionTexts(year)).toEqual(
          times(21).map((index) => String(2016 + index)),
        );
        expect(chosen(year)).toBe('2026');
        await pointer.click(mounted.part('next'));
        expect(chosen(month)).toBe('January');
        expect(chosen(year)).toBe('2027');
        await mounted.setProps({
          monthLabel: 'Monat',
          yearLabel: 'Jahr',
          locale: 'de',
        });
        expect(month.getAttribute('aria-label')).toBe('Monat');
        expect(year.getAttribute('aria-label')).toBe('Jahr');
        expect(chosen(month)).toBe('Januar');
      },
      PHASE,
    );

    scenario(
      'show the month chosen, keep focus and render nothing',
      async ({ mount }) => {
        const { reasons, props } = withReasons();
        const mounted = await mount({
          template,
          props: { ...BASE, ...props },
          events: EVENTS,
        });
        const month = mounted.part('monthSelect');
        const renders = mounted.renderCount();
        choose(month, 'March');
        expect(mounted.state().month).toBe('2026-03');
        expect(mounted.state().dates).toContain('2026-03-31');
        expect(activeElement(mounted)).toBe(month);
        choose(mounted.part('yearSelect'), '2028');
        expect(months(mounted)).toEqual(['2026-03', '2028-03']);
        expect(reasons).toEqual(['month: option', 'month: option']);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'keep within the limits: months outside are disabled, and a year goes to the nearest month inside',
      async ({ mount }) => {
        const mounted = await mount({
          template,
          props: { ...BASE, minValue: '2025-03-10', maxValue: '2027-02-20' },
          events: EVENTS,
        });
        const month = mounted.part('monthSelect') as HTMLSelectElement;
        const year = mounted.part('yearSelect');
        const disabled = () =>
          Array.from(month.options)
            .filter((option) => option.disabled)
            .map((option) => option.text);
        expect(optionTexts(year)).toEqual(['2025', '2026', '2027']);
        expect(disabled()).toEqual([]);
        choose(year, '2027');
        expect(mounted.state().month).toBe('2027-02');
        expect(disabled()).toEqual([
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ]);
        choose(year, '2025');
        expect(mounted.state().month).toBe('2025-03');
        expect(disabled()).toEqual(['January', 'February']);
      },
      PHASE,
    );

    scenario(
      'go back to the month shown when a controlled month refuses, until the consumer shows it',
      async ({ mount }) => {
        const mounted = await mount({
          template,
          props: { ...BASE, month: '2026-12' },
          events: EVENTS,
        });
        const month = mounted.part('monthSelect');
        choose(month, 'March');
        expect(months(mounted)).toEqual(['2026-03']);
        expect(chosen(month)).toBe('December');
        await mounted.setProps({ month: '2026-03' });
        expect(chosen(month)).toBe('March');
      },
      PHASE,
    );

    scenario(
      'set the first of several months, as asked, also at a limit',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar({ months: 2, hasSelects: true }),
          props: { ...BASE, visibleMonths: 2, maxValue: '2026-12-31' },
        });
        expect(mounted.state().month).toBe('2026-11');
        expect(chosen(mounted.part('monthSelect'))).toBe('November');
        choose(mounted.part('monthSelect'), 'December');
        expect(mounted.state().month).toBe('2026-12');
        expect(chosen(mounted.part('monthSelect'))).toBe('December');
      },
      PHASE,
    );

    scenario(
      'are disabled with the calendar, and work in a read-only one',
      async ({ mount }) => {
        const mounted = await mount({
          template,
          props: { ...BASE, isDisabled: true },
        });
        for (const part of ['monthSelect', 'yearSelect']) {
          const select = mounted.part(part) as HTMLSelectElement;
          expect(select.disabled).toBe(true);
          expect(select.hasAttribute('data-disabled')).toBe(true);
        }
        await mounted.setProps({ isDisabled: false, isReadOnly: true });
        const month = mounted.part('monthSelect') as HTMLSelectElement;
        expect(month.disabled).toBe(false);
        choose(month, 'March');
        expect(mounted.state().month).toBe('2026-03');
      },
      PHASE,
    );

    scenario(
      'Escape on a select is left to it, and keeps a first end',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({ template, props: RANGE });
        await pointer.click(day(mounted, '2026-12-08'));
        mounted.part('monthSelect').focus();
        await keyboard.press('Escape');
        expect(isSelecting(mounted)).toBe(true);
      },
      PHASE,
    );
  });

  group('render counts', () => {
    scenario(
      'a first end, its preview, a drag, a range and paging render nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: calendar({
            months: 2,
            hasSelects: true,
            hasGridHeadings: true,
          }),
          props: { ...RANGE, visibleMonths: 2, minDays: 2 },
        });
        const renders = mounted.renderCount();
        await pointer.click(day(mounted, '2026-12-08'));
        await pointer.move(day(mounted, '2026-12-10'));
        await keyboard.press('ArrowRight');
        await keyboard.press('Escape');
        await pointer.down(day(mounted, '2026-12-08'));
        await pointer.move(day(mounted, '2027-01-05'));
        await pointer.up();
        choose(mounted.part('monthSelect'), 'March');
        await pointer.click(mounted.part('next'));
        expect(mounted.state()).toMatchObject({
          value: ['2026-12-08', '2027-01-05'],
          month: '2026-05',
        });
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('announcements', () => {
    const politely = async (heard: () => Promise<string[]>) =>
      (await heard()).filter((phrase) => phrase.startsWith('polite: '));

    scenario(
      'the first end asks for the other one, politely; the preview, the range and a drag say nothing',
      async ({ mount, pointer, keyboard, listen }) => {
        const mounted = await mount({ template: calendar(), props: RANGE });
        const heard = await listen();
        await pointer.click(day(mounted, '2026-12-08'));
        await expect.poll(heard).toContain('polite: Choose the end date');
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await pointer.down(day(mounted, '2026-12-15'));
        await pointer.move(day(mounted, '2026-12-17'));
        await pointer.up();
        await settle();
        expect(await politely(heard)).toEqual(['polite: Choose the end date']);
        await mounted.setProps({ rangeEndPrompt: 'Bis wann?' });
        await pointer.click(day(mounted, '2026-12-08'));
        await expect.poll(heard).toContain('polite: Bis wann?');
      },
      PHASE,
    );

    scenario(
      'the selects and Next announce what the heading says',
      async ({ mount, pointer, listen }) => {
        const mounted = await mount({
          template: calendar({ months: 2, hasSelects: true }),
          props: { ...BASE, visibleMonths: 2 },
        });
        const heard = await listen();
        choose(mounted.part('monthSelect'), 'March');
        await expect.poll(heard).toContain('polite: March – April 2026');
        await pointer.click(mounted.part('next'));
        await expect.poll(heard).toContain('polite: May – June 2026');
      },
      PHASE,
    );
  });

  group("a selected day's name on Apple's devices and on Windows", () => {
    /** The dates whose name ends with a word, and nothing else about them. */
    const named = (mounted: MountedCalendar, end: string) =>
      mounted.parts('day').flatMap((element) => {
        const name = element.getAttribute('aria-label');
        if (!name?.endsWith(end)) return [];
        const date = dateOf(mounted, element);
        expect(name).toBe(`${nameOf(date!)}${end}`);
        return [date];
      });

    for (const platform of ['MacIntel', 'iPhone']) {
      scenario(
        `says that it is selected, after its date (${platform})`,
        ({ mount, pointer }) =>
          onPlatform(platform, async () => {
            const mounted = await mount({
              template: calendar(),
              props: { ...BASE, defaultValue: '2026-12-24' },
            });
            const renders = mounted.renderCount();
            await expect
              .poll(() => named(mounted, SELECTED))
              .toEqual(['2026-12-24']);
            await pointer.click(day(mounted, '2026-12-15'));
            expect(named(mounted, SELECTED)).toEqual(['2026-12-15']);
            expect(day(mounted, '2026-12-24').getAttribute('aria-label')).toBe(
              nameOf('2026-12-24'),
            );
            // Another reader may still go by the attribute.
            expect(datesWith(mounted, 'aria-selected')).toEqual(['2026-12-15']);
            expect(mounted.renderCount()).toBe(renders);
          }),
        PHASE,
      );
    }

    scenario(
      'takes another word, and an empty one leaves the date alone',
      ({ mount }) =>
        onPlatform('MacIntel', async () => {
          const mounted = await mount({
            template: calendar(),
            props: {
              ...BASE,
              defaultValue: '2026-12-24',
              selectedLabel: 'ausgewählt',
            },
          });
          await expect
            .poll(() => named(mounted, ', ausgewählt'))
            .toEqual(['2026-12-24']);
          await mounted.setProps({ selectedLabel: '' });
          expect(day(mounted, '2026-12-24').getAttribute('aria-label')).toBe(
            nameOf('2026-12-24'),
          );
        }),
      PHASE,
    );

    scenario(
      'every selected day of a range says so, but no preview and no unavailable day inside',
      ({ mount, pointer }) =>
        onPlatform('MacIntel', async () => {
          const mounted = await mount({
            template: calendar(),
            props: {
              ...RANGE,
              unavailableDates: ['2026-12-10'],
              allowsUnavailableInRange: true,
            },
          });
          await pointer.click(day(mounted, '2026-12-08'));
          await pointer.move(day(mounted, '2026-12-11'));
          expect(mounted.state().preview).toEqual(['2026-12-08', '2026-12-11']);
          expect(named(mounted, SELECTED)).toEqual(['2026-12-08']);
          await pointer.click(day(mounted, '2026-12-11'));
          expect(named(mounted, SELECTED)).toEqual([
            '2026-12-08',
            '2026-12-09',
            '2026-12-11',
          ]);
        }),
      PHASE,
    );

    scenario(
      'on Windows the only selected day says so, once focus has left the day that was picked',
      ({ mount, pointer, keyboard }) =>
        onPlatform('Win32', async () => {
          const mounted = await mount({
            template: calendar(),
            props: { ...BASE, defaultValue: '2026-12-24' },
          });
          const renders = mounted.renderCount();
          await expect
            .poll(() => named(mounted, SELECTED))
            .toEqual(['2026-12-24']);
          // Selected already, so it says so while it has focus.
          await keyboard.press('Tab');
          await keyboard.press('Tab');
          await keyboard.press('Tab');
          expect(focusedDate(mounted)).toBe('2026-12-24');
          expect(named(mounted, SELECTED)).toEqual(['2026-12-24']);
          // NVDA reads the attribute as it changes: the name would repeat it.
          await pointer.click(day(mounted, '2026-12-15'));
          expect(datesWith(mounted, 'aria-selected')).toEqual(['2026-12-15']);
          expect(named(mounted, SELECTED)).toEqual([]);
          await keyboard.press('ArrowRight');
          expect(focusedDate(mounted)).toBe('2026-12-16');
          expect(named(mounted, SELECTED)).toEqual(['2026-12-15']);
          await keyboard.press('ArrowLeft');
          expect(focusedDate(mounted)).toBe('2026-12-15');
          expect(named(mounted, SELECTED)).toEqual(['2026-12-15']);
          expect(datesWith(mounted, 'aria-selected')).toEqual(['2026-12-15']);
          expect(mounted.renderCount()).toBe(renders);
        }),
      PHASE,
    );

    scenario(
      'on Windows days say so by the attribute alone while their grid has two or more',
      ({ mount, pointer }) =>
        onPlatform('Win32', async () => {
          const mounted = await mount({
            template: calendar(),
            props: {
              ...BASE,
              selectionMode: 'multiple',
              defaultValue: ['2026-12-24'],
            },
          });
          await expect
            .poll(() => named(mounted, SELECTED))
            .toEqual(['2026-12-24']);
          await pointer.click(day(mounted, '2026-12-15'));
          expect(named(mounted, SELECTED)).toEqual([]);
          expect(datesWith(mounted, 'aria-selected')).toEqual([
            '2026-12-15',
            '2026-12-24',
          ]);
          await pointer.click(day(mounted, '2026-12-15'));
          expect(named(mounted, SELECTED)).toEqual(['2026-12-24']);
        }),
      PHASE,
    );

    scenario(
      'on Windows each month of a range counts its own days',
      ({ mount }) =>
        onPlatform('Win32', async () => {
          const mounted = await mount({
            template: calendar({ months: 2 }),
            props: {
              ...RANGE,
              visibleMonths: 2,
              defaultValue: ['2026-12-30', '2027-01-01'],
            },
          });
          await expect
            .poll(() => named(mounted, SELECTED))
            .toEqual(['2027-01-01']);
          expect(datesWith(mounted, 'aria-selected')).toEqual([
            '2026-12-30',
            '2026-12-31',
            '2027-01-01',
          ]);
        }),
      PHASE,
    );

    scenario(
      'on other machines the attribute alone says it',
      ({ mount, spoken }) =>
        onPlatform('Linux x86_64', async () => {
          const mounted = await mount({
            template: calendar(),
            props: { ...BASE, defaultValue: '2026-12-24' },
          });
          expect(datesWith(mounted, 'aria-selected')).toEqual(['2026-12-24']);
          expect(named(mounted, SELECTED)).toEqual([]);
          expect(await spoken()).toContain(
            `gridcell, ${nameOf('2026-12-24')}, selected`,
          );
        }),
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads each month, the days of the range as selected and the preview as not',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: calendar({ months: 2, hasGridHeadings: true }),
          props: {
            ...RANGE,
            visibleMonths: 2,
            defaultValue: ['2026-12-30', '2027-01-01'],
          },
        });
        const phrases = saidOnce(await spoken());
        expect(phrases).toContain(
          'heading, December 2026 – January 2027, level 2',
        );
        expect(phrases).toContain('heading, January 2027, level 3');
        expect(phrases).toContain('grid, December 2026, multi-selectable');
        expect(phrases).toContain('grid, January 2027, multi-selectable');
        for (const date of ['2026-12-30', '2026-12-31', '2027-01-01']) {
          expect(phrases).toContain(`gridcell, ${nameOf(date)}, selected`);
        }
        expect(phrases).toContain('gridcell, Saturday, January 2, 2027');
        expect(phrases.join('\n')).not.toContain('not selected');
        expect(mounted.state().preview).toBe(null);
      },
      PHASE,
    );

    scenario(
      'reads the selects by their names',
      async ({ mount, spoken }) => {
        await mount({
          template: calendar({ hasSelects: true }),
          props: BASE,
        });
        const phrases = (await spoken()).join('\n');
        expect(phrases).toMatch(/combobox, Month/);
        expect(phrases).toMatch(/combobox, Year/);
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    const listed = () =>
      createAgent()
        .snapshot()
        .find(
          (entry) =>
            entry.component === COMPONENT &&
            entry.label === 'Stay' &&
            !entry.offPage,
        );
    const act = (action: string, ...args: unknown[]) =>
      createAgent().act({
        steps: [{ ref: 'Stay', action, ...(args.length ? { args } : {}) }],
      });

    scenario(
      'lists a range as a pair, and sets one in either order within the rules',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: calendar(),
          props: {
            ...RANGE,
            maxDays: 5,
            maxValue: '2027-03-31',
            unavailableDates: ['2026-12-25'],
          },
          events: EVENTS,
        });
        expect(listed()).toMatchObject({ mode: 'range', value: null });
        const renders = mounted.renderCount();
        await pointer.click(day(mounted, '2026-12-16'));
        const picked = await act('setValue', ['2026-12-11', '2026-12-08']);
        expect(picked.error).toBeUndefined();
        expect(picked.ok).toBe(true);
        expect(listed()).toMatchObject({
          value: ['2026-12-08', '2026-12-11'],
        });
        // It replaces the half a person picked.
        expect(isSelecting(mounted)).toBe(false);
        for (const refused of [
          '2026-12-08',
          ['2026-12-08'],
          ['2026-12-08', '2026-02-31'],
          // Too long, over an unavailable day, on one, past the limit.
          ['2026-12-08', '2026-12-13'],
          ['2026-12-24', '2026-12-26'],
          ['2026-12-24', '2026-12-25'],
          ['2027-03-30', '2027-04-01'],
        ]) {
          expect(
            (await act('setValue', refused)).ok,
            JSON.stringify(refused),
          ).toBe(false);
        }
        expect(changes(mounted)).toEqual([['2026-12-08', '2026-12-11']]);
        expect((await act('setValue', null)).ok).toBe(true);
        expect(mounted.state().value).toBe(null);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'sets several dates from a list in any order, and clears them',
      async ({ mount }) => {
        const mounted = await mount({
          template: calendar(),
          props: { ...BASE, selectionMode: 'multiple' },
          events: EVENTS,
        });
        expect((await act('setValue', ['2026-12-17', '2026-12-03'])).ok).toBe(
          true,
        );
        expect(mounted.state().value).toEqual(['2026-12-03', '2026-12-17']);
        expect((await act('setValue', [])).ok).toBe(true);
        expect(mounted.state().value).toEqual([]);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    const NEEDS = { ...PHASE, needs: ['screenReader'] } as const;

    scenario(
      'Enter on a day reads that it is selected, and so does coming back to it',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(calendar()),
          props: BASE,
          events: EVENTS,
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        expect.soft(await screenReader.spoken()).not.toMatch(/selected/);
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(/selected/);
        await screenReader.press('ArrowRight');
        const next = await screenReader.spoken();
        expect.soft(next).toMatch(/Thursday, December 24, 2026/);
        expect.soft(next).not.toMatch(/selected/);
        await screenReader.press('ArrowLeft');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Wednesday, December 23, 2026.*selected/);
        expect(changes(mounted)).toEqual([TODAY]);
      },
      NEEDS,
    );

    scenario(
      'Enter on a day asks for the end date, and Enter on another picks it',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(calendar()),
          props: RANGE,
          events: EVENTS,
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(/Choose the end date/);
        await screenReader.press('ArrowRight');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Thursday, December 24, 2026/);
        await screenReader.press('Enter');
        // NVDA reads the change alone, VoiceOver the day again.
        expect.soft(await screenReader.spoken()).toMatch(/selected/);
        expect(changes(mounted)).toEqual([[TODAY, '2026-12-24']]);
      },
      NEEDS,
    );

    scenario(
      'an arrow reads a day of the range as selected, and one outside not',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(calendar()),
          props: { ...RANGE, defaultValue: ['2026-12-22', '2026-12-23'] },
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        await screenReader.press('ArrowRight');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Wednesday, December 23, 2026.*selected/);
        await screenReader.press('ArrowRight');
        const outside = await screenReader.spoken();
        expect.soft(outside).toMatch(/Thursday, December 24, 2026/);
        expect.soft(outside).not.toMatch(/selected/);
        expect(focusedDate(mounted)).toBe('2026-12-24');
      },
      NEEDS,
    );

    scenario(
      'an arrow into the second month reads its day and its month',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(calendar({ months: 2, hasGridHeadings: true })),
          props: { ...BASE, today: '2026-12-31', visibleMonths: 2 },
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        await screenReader.press('ArrowRight');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Friday, January 1, 2027/);
        expect(focusedDate(mounted)).toBe('2027-01-01');
      },
      NEEDS,
    );

    scenario(
      'each day of a range reads that it is selected, once, also alone in its month',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(calendar({ months: 2, hasGridHeadings: true })),
          props: {
            ...RANGE,
            visibleMonths: 2,
            defaultValue: ['2026-12-30', '2027-01-01'],
          },
        });
        const dayRead = async (date: string) => {
          const said = await screenReader.spoken();
          expect.soft(said).toContain(nameOf(date));
          expect.soft(said.match(/selected/g), said).toHaveLength(1);
          expect(focusedDate(mounted)).toBe(date);
        };
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await dayRead('2026-12-30');
        await screenReader.press('ArrowRight');
        await dayRead('2026-12-31');
        await screenReader.press('ArrowRight');
        await dayRead('2027-01-01');
      },
      NEEDS,
    );
  });
});

/** A range in UniAria's Form: the form holds the pair under one name. */
export const calendarRangeFormConformance = defineConformance<
  FormProps,
  FormState
>('form', ({ scenario, group }) => {
  group('calendar range', () => {
    const trip = (props: Readonly<Record<string, unknown>> = {}) =>
      h(
        'form',
        { part: 'root', 'aria-label': 'Trip' },
        nested(COMPONENT, { ...RANGE, name: 'stay', ...props }, calendar()),
        h('button', { type: 'submit', id: 'submit' }, 'Book'),
      );
    // December 1 is in place 2.
    const cell = (mounted: Mounted<FormProps, FormState>, date: number) =>
      itemPart(mounted, 'day', date + 1);
    const isHalfDone = (mounted: Mounted<FormProps, FormState>) =>
      mounted.container.querySelector('[data-selecting]') !== null;

    scenario(
      'the form holds the pair once it is whole, and a reset puts it back and drops a first end',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: trip(),
          props: { defaultValues: { stay: ['2026-12-08', '2026-12-10'] } },
        });
        expect(cell(mounted, 9).getAttribute('aria-selected')).toBe('true');
        await pointer.click(cell(mounted, 15));
        expect(mounted.state().values).toEqual({
          stay: ['2026-12-08', '2026-12-10'],
        });
        await mounted.call('reset');
        expect(isHalfDone(mounted)).toBe(false);
        await pointer.click(cell(mounted, 15));
        await pointer.click(cell(mounted, 17));
        expect(mounted.state().values).toEqual({
          stay: ['2026-12-15', '2026-12-17'],
        });
        await mounted.call('reset');
        expect(mounted.state().values).toEqual({
          stay: ['2026-12-08', '2026-12-10'],
        });
        expect(cell(mounted, 9).getAttribute('aria-selected')).toBe('true');
      },
      PHASE,
    );

    scenario(
      'a required range is missing until it has both ends',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: trip({ isRequired: true }),
          // Else the browser submits it, and the page goes.
          props: { handleSubmit: () => undefined },
          events: ['submitted', 'submitFailed'],
        });
        const submit = byId(mounted, 'submit');
        await pointer.click(cell(mounted, 15));
        await pointer.click(submit);
        await expect.poll(() => mounted.eventNames()).toEqual(['submitFailed']);
        // The press left the calendar, so it starts again.
        await pointer.click(cell(mounted, 15));
        await pointer.click(cell(mounted, 17));
        await pointer.click(submit);
        await expect
          .poll(() => mounted.eventNames())
          .toEqual(['submitFailed', 'submitted']);
      },
      PHASE,
    );
  });
});

/** A range picked in a dialog: Escape drops its first end before it closes. */
export const calendarRangeDialogConformance = defineConformance<
  DialogProps,
  DialogState
>('dialog', ({ scenario, group }) => {
  group('calendar range', () => {
    scenario(
      'Escape drops the first end or a drag and leaves the dialog open; the next one closes it',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: h(
            'dialog',
            { part: 'root', 'aria-label': 'Trip' },
            nested(COMPONENT, RANGE, calendar()),
          ),
          props: { defaultOpen: true },
        });
        const isHalfDone = () =>
          mounted.container.querySelector('[data-selecting]') !== null;
        await pointer.click(itemPart(mounted, 'day', 9));
        expect(isHalfDone()).toBe(true);
        await keyboard.press('Escape');
        expect(isHalfDone()).toBe(false);
        expect(mounted.state().isOpen).toBe(true);
        await pointer.down(itemPart(mounted, 'day', 9));
        await pointer.move(itemPart(mounted, 'day', 11));
        expect(isHalfDone()).toBe(true);
        await keyboard.press('Escape');
        await pointer.up();
        expect(isHalfDone()).toBe(false);
        expect(mounted.state().isOpen).toBe(true);
        await keyboard.press('Escape');
        await expect.poll(() => mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );
  });
});
