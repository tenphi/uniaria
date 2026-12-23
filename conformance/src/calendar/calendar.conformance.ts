/**
 * Calendar conformance, step 1, from the specs approved by @tenphi on
 * 2026-12-23 (`packages/core/src/components/calendar/spec.md` and
 * `packages/core/src/components/dates.md`): a month as a grid of days in 42
 * fixed places, whose text UniAria writes; one date or several; the
 * keyboard map, which goes on into other months; Previous and Next, which
 * keep focus at a limit; limits and unavailable dates; the days of the
 * months around; the language; states, public state, actions, render counts,
 * announcements, spoken output and the agent bridge.
 *
 * Phase 42. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * Every scenario sets `today` and `locale`, so none depends on the clock or
 * the browser. December 2026 starts on a Tuesday, and `en-US` weeks on
 * Sunday: December 1 is in place 2, December 23 in 24 and December 31 in 32.
 * January 1, 2027 is a Friday, in place 5.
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

import type { FormProps, FormState } from '../form/types';
import { dateNameOf, saidOnce } from './fixtures';
import type { CalendarProps, CalendarState } from './types';

type MountedCalendar = Mounted<CalendarProps, CalendarState>;

const PHASE = { phase: 42 } as const;
const TOUCH = { phase: 42, needs: ['touch'] } as const;

const COMPONENT = 'calendar';
const EVENTS = ['valueChange', 'monthChange'];

const TODAY = '2026-12-23';
const BASE = { today: TODAY, locale: 'en-US' } as const;

const range = (length: number) => Array.from({ length }, (_, index) => index);

interface MonthOptions {
  /** Attributes on the root part. */
  readonly root?: Readonly<Record<string, string>>;
  readonly hasHeading?: boolean;
  /** Label, description and error parts. */
  readonly hasField?: boolean;
}

/** A calendar "Departure": the buttons, the heading and a month's places. */
function month({
  root = { 'aria-label': 'Departure' },
  hasHeading = true,
  hasField = false,
}: MonthOptions = {}): TemplateElement {
  const day = (place: number) =>
    h(
      'td',
      { part: 'day', 'data-key': String(place) },
      h('span', { part: 'dayNumber', 'data-key': String(place) }),
    );
  return h(
    'div',
    { part: 'root', ...(hasField ? {} : root) },
    ...(hasField ? [h('span', { part: 'label' }, 'Departure')] : []),
    h('button', { part: 'previous' }, '‹'),
    ...(hasHeading ? [h('h2', { part: 'heading' })] : []),
    h('button', { part: 'next' }, '›'),
    h(
      'table',
      { part: 'grid', 'data-key': '0' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          ...range(7).map((index) =>
            h('th', { part: 'weekday', 'data-key': String(index) }),
          ),
        ),
      ),
      h(
        'tbody',
        {},
        ...range(6).map((week) =>
          h(
            'tr',
            { part: 'week', 'data-key': String(week) },
            ...range(7).map((index) => day(week * 7 + index)),
          ),
        ),
      ),
    ),
    ...(hasField
      ? [
          h('p', { part: 'description' }, 'Weekdays only'),
          h('p', { part: 'error' }, 'Pick a date'),
        ]
      : []),
  );
}

/** Text fields around the calendar, for Tab (WebKit's Tab skips buttons). */
const between = (node: TemplateNode): TemplateNode[] => [
  h('input', { id: 'before', 'aria-label': 'Before' }),
  node,
  h('input', { id: 'after', 'aria-label': 'After' }),
];

const byId = (mounted: MountedCalendar, id: string) =>
  mounted.container.querySelector<HTMLElement>(`#${id}`)!;

function itemPart(
  mounted: MountedCalendar,
  part: string,
  key: string,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

/** The place that shows a date, found by the public state. */
function placeOf(mounted: MountedCalendar, date: string): string {
  const place = mounted.state().dates.indexOf(date);
  if (place < 0) throw new Error(`${date} isn't shown.`);
  return String(place);
}

const day = (mounted: MountedCalendar, date: string) =>
  itemPart(mounted, 'day', placeOf(mounted, date));

/** What a part of every place shows, in order. */
const texts = (mounted: MountedCalendar, part: string) =>
  mounted.parts(part).map((element) => element.textContent);

/** The dates whose day has an attribute. */
const datesWith = (mounted: MountedCalendar, attribute: string) =>
  mounted
    .parts('day')
    .filter((element) => element.hasAttribute(attribute))
    .map((element) => mounted.state().dates[Number(element.dataset.key)]);

/** The date Tab lands on. */
function tabStop(mounted: MountedCalendar): string | null | undefined {
  const stops = mounted
    .parts('day')
    .filter((element) => element.getAttribute('tabindex') === '0');
  expect(stops.length, 'tab stops').toBeLessThanOrEqual(1);
  return stops[0]
    ? mounted.state().dates[Number(stops[0].dataset.key)]
    : undefined;
}

const activeElement = (mounted: MountedCalendar) =>
  mounted.container.ownerDocument.activeElement as HTMLElement | null;

/** The date of the day with focus, checked by its accessible name. */
function focusedDate(mounted: MountedCalendar): string | null {
  const active = activeElement(mounted);
  if (active?.dataset.element !== 'Day') return null;
  const date = mounted.state().dates[Number(active.dataset.key)] ?? null;
  expect(dateNameOf(active)).toBe(date && nameOf(date));
  return date;
}

/** "Wednesday, December 23, 2026" */
const nameOf = (date: string) =>
  new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

const details = (mounted: MountedCalendar, name: string) =>
  mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
const changes = (mounted: MountedCalendar) => details(mounted, 'valueChange');
const months = (mounted: MountedCalendar) => details(mounted, 'monthChange');

/** Presses `key` with Shift held. */
async function shift(keyboard: KeyboardInput, key: string): Promise<void> {
  await keyboard.down('Shift');
  await keyboard.press(key);
  await keyboard.up('Shift');
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Long enough for an announcement to reach its live region and be heard. */
const settle = () => pause(500);

export const calendarConformance = defineConformance<
  CalendarProps,
  CalendarState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'is a group with a grid named by the heading, a row per week and a cell per day',
      async ({ mount }) => {
        const mounted = await mount({ template: month(), props: BASE });
        const root = mounted.part('root');
        const heading = mounted.part('heading');
        const grid = mounted.part('grid');
        expect(root.getAttribute('role')).toBe('group');
        expect(root.getAttribute('aria-label')).toBe('Departure');
        expect(heading.textContent).toBe('December 2026');
        expect(heading.id).not.toBe('');
        expect(grid.getAttribute('role')).toBe('grid');
        expect(grid.getAttribute('aria-labelledby')).toBe(heading.id);
        for (const name of [
          'aria-multiselectable',
          'aria-readonly',
          'aria-disabled',
        ]) {
          expect(grid.hasAttribute(name), name).toBe(false);
        }
        for (const week of mounted.parts('week')) {
          expect(week.getAttribute('role')).toBe('row');
        }
        for (const cell of mounted.parts('day')) {
          expect(cell.getAttribute('role')).toBe('gridcell');
        }
      },
      PHASE,
    );

    scenario(
      'takes its name, its description and its error from Field parts',
      async ({ mount }) => {
        const mounted = await mount({
          template: month({ hasField: true }),
          props: BASE,
        });
        const root = mounted.part('root');
        const description = mounted.part('description');
        const error = mounted.part('error');
        expect(root.getAttribute('aria-labelledby')).toBe(
          mounted.part('label').id,
        );
        expect(root.getAttribute('aria-describedby')).toBe(description.id);
        expect(error.hidden).toBe(true);
        await mounted.setProps({ isInvalid: true });
        expect(error.hidden).toBe(false);
        expect(root.getAttribute('aria-describedby')).toBe(
          `${description.id} ${error.id}`,
        );
      },
      PHASE,
    );

    scenario(
      'writes the month into the fixed places: weekdays, numbers, and no text in the empty ones',
      async ({ mount }) => {
        const mounted = await mount({ template: month(), props: BASE });
        expect(texts(mounted, 'weekday')).toEqual([
          'Sun',
          'Mon',
          'Tue',
          'Wed',
          'Thu',
          'Fri',
          'Sat',
        ]);
        for (const weekday of mounted.parts('weekday')) {
          expect(weekday.getAttribute('aria-hidden')).toBe('true');
        }
        expect(texts(mounted, 'dayNumber')).toEqual([
          '',
          '',
          ...range(31).map((index) => String(index + 1)),
          ...range(9).map(() => ''),
        ]);
        const { dates } = mounted.state();
        expect(dates).toHaveLength(42);
        expect(dates[1]).toBe(null);
        expect(dates[2]).toBe('2026-12-01');
        expect(dates[32]).toBe('2026-12-31');
      },
      PHASE,
    );

    scenario(
      'names each day by its full date and each week by its days, and hides a week without any',
      async ({ mount }) => {
        const mounted = await mount({ template: month(), props: BASE });
        expect(day(mounted, TODAY).getAttribute('aria-label')).toBe(
          'Wednesday, December 23, 2026',
        );
        const weeks = mounted.parts('week');
        expect(weeks.map((week) => week.getAttribute('aria-label'))).toEqual([
          '1 – 5',
          '6 – 12',
          '13 – 19',
          '20 – 26',
          '27 – 31',
          null,
        ]);
        expect(weeks.map((week) => week.hidden)).toEqual([
          false,
          false,
          false,
          false,
          false,
          true,
        ]);
        const empty = itemPart(mounted, 'day', '0');
        for (const name of ['aria-label', 'tabindex', 'aria-disabled']) {
          expect(empty.hasAttribute(name), name).toBe(false);
        }
        expect(empty.hasAttribute('data-empty')).toBe(true);
        expect(day(mounted, TODAY).hasAttribute('data-empty')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'names the grid itself without a heading part',
      async ({ mount }) => {
        const mounted = await mount({
          template: month({ hasHeading: false }),
          props: BASE,
        });
        const grid = mounted.part('grid');
        expect(grid.hasAttribute('aria-labelledby')).toBe(false);
        expect(grid.getAttribute('aria-label')).toBe('December 2026');
      },
      PHASE,
    );
  });

  group('what the month shows', () => {
    scenario(
      "opens on the value's month, else today's, and defaultMonth before both",
      async ({ mount }) => {
        const today = await mount({ template: month(), props: BASE });
        expect(today.state().month).toBe('2026-12');
        const value = await mount({
          template: month(),
          props: { ...BASE, defaultValue: '2027-02-14' },
        });
        expect(value.state().month).toBe('2027-02');
        expect(value.part('heading').textContent).toBe('February 2027');
        const given = await mount({
          template: month(),
          props: {
            ...BASE,
            defaultValue: '2027-02-14',
            defaultMonth: '2028-02',
          },
        });
        expect(given.state().month).toBe('2028-02');
        // A leap year.
        expect(given.state().dates).toContain('2028-02-29');
      },
      PHASE,
    );

    scenario(
      'keeps the month it opens on within the limits',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, minValue: '2027-03-10' },
        });
        expect(mounted.state().month).toBe('2027-03');
        expect(tabStop(mounted)).toBe('2027-03-10');
      },
      PHASE,
    );

    scenario(
      'follows a value set from outside until the first page or pick, and then stays',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, value: null },
          events: EVENTS,
        });
        // A value that loads late.
        await mounted.setProps({ value: '2027-05-04' });
        expect(mounted.state().month).toBe('2027-05');
        await pointer.click(mounted.part('next'));
        await mounted.setProps({ value: TODAY });
        expect(mounted.state().month).toBe('2027-06');
        await mounted.setProps({ value: null });
        expect(mounted.state().month).toBe('2027-06');
        expect(months(mounted)).toEqual(['2027-06']);
      },
      PHASE,
    );

    scenario(
      'fills the weeks with the days of the months around when asked, and those take no focus',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, hasAdjacentDays: true },
        });
        expect(datesWith(mounted, 'data-adjacent')).toEqual([
          '2026-11-29',
          '2026-11-30',
          '2027-01-01',
          '2027-01-02',
        ]);
        const before = day(mounted, '2026-11-30');
        expect(before.textContent).toBe('30');
        expect(before.getAttribute('aria-label')).toBe(
          'Monday, November 30, 2026',
        );
        expect(before.hasAttribute('tabindex')).toBe(false);
        // A week's name covers the days it shows.
        expect(itemPart(mounted, 'week', '0').getAttribute('aria-label')).toBe(
          '29 – 5',
        );
        // The sixth week isn't the month's.
        expect(itemPart(mounted, 'week', '5').hidden).toBe(true);
        expect(mounted.state().dates[35]).toBe(null);
      },
      PHASE,
    );

    scenario(
      'always shows 6 weeks with hasFixedWeeks',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, hasFixedWeeks: true },
        });
        const last = itemPart(mounted, 'week', '5');
        expect(last.hidden).toBe(false);
        expect(mounted.state().dates[41]).toBe(null);
        await mounted.setProps({ hasAdjacentDays: true });
        expect(last.hidden).toBe(false);
        expect(mounted.state().dates[41]).toBe('2027-01-09');
      },
      PHASE,
    );

    scenario(
      "starts the week as the language does, or on weekStartsOn's day",
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, locale: 'en-GB' },
        });
        expect(texts(mounted, 'weekday')[0]).toBe('Mon');
        expect(mounted.state().dates[1]).toBe('2026-12-01');
        await mounted.setProps({ weekStartsOn: 6 });
        expect(texts(mounted, 'weekday')[0]).toBe('Sat');
        expect(mounted.state().dates[3]).toBe('2026-12-01');
        await mounted.setProps({ weekStartsOn: 0 });
        expect(mounted.state().dates[2]).toBe('2026-12-01');
      },
      PHASE,
    );

    scenario(
      'writes the weekdays in the format asked for',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, weekdayFormat: 'narrow' },
        });
        expect(texts(mounted, 'weekday').join('')).toBe('SMTWTFS');
        await mounted.setProps({ weekdayFormat: 'long' });
        expect(texts(mounted, 'weekday')[3]).toBe('Wednesday');
      },
      PHASE,
    );

    scenario(
      'writes every name in the language of locale, the number alone in each cell',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, locale: 'de' },
        });
        expect(mounted.part('heading').textContent).toBe('Dezember 2026');
        expect(texts(mounted, 'weekday')[0]).toMatch(/^Mo/);
        expect(day(mounted, TODAY).getAttribute('aria-label')).toBe(
          'Mittwoch, 23. Dezember 2026',
        );
        expect(day(mounted, TODAY).textContent).toBe('23');
        // Japanese writes a unit after a day's number: "23日".
        await mounted.setProps({ locale: 'ja' });
        expect(day(mounted, TODAY).textContent).toBe('23');
        // Thai counts years from another epoch, and the grid is Gregorian.
        await mounted.setProps({ locale: 'th' });
        expect(mounted.part('heading').textContent).toContain('2026');
      },
      PHASE,
    );

    scenario(
      "follows the page's language without a locale",
      async ({ mount }) => {
        const mounted = await mount({
          template: month({ root: { 'aria-label': 'Départ', lang: 'fr' } }),
          props: { today: TODAY },
        });
        expect(mounted.part('heading').textContent).toBe('décembre 2026');
        expect(mounted.state().heading).toBe('décembre 2026');
      },
      PHASE,
    );

    scenario(
      'marks today, and only it',
      async ({ mount }) => {
        const mounted = await mount({ template: month(), props: BASE });
        expect(datesWith(mounted, 'data-today')).toEqual([TODAY]);
        expect(datesWith(mounted, 'aria-current')).toEqual([TODAY]);
        expect(day(mounted, TODAY).getAttribute('aria-current')).toBe('date');
        await mounted.setProps({ today: '2026-12-24' });
        expect(datesWith(mounted, 'data-today')).toEqual(['2026-12-24']);
      },
      PHASE,
    );

    scenario(
      'without today, the time zone says which day it is',
      async ({ mount }) => {
        /** The date now in a time zone: `sv-SE` writes `YYYY-MM-DD`. */
        const dateIn = (timeZone: string) =>
          new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
        const marked: unknown[] = [];
        // 26 hours apart, so never the same day.
        for (const timeZone of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
          const before = dateIn(timeZone);
          const mounted = await mount({
            template: month(),
            props: { locale: 'en-US', timeZone },
          });
          const today = datesWith(mounted, 'data-today');
          // Midnight may pass in between.
          const expected = [before, dateIn(timeZone)];
          expect(today).toHaveLength(1);
          expect(expected).toContain(today[0]);
          expect(expected.map((date) => date.slice(0, 7))).toContain(
            mounted.state().month,
          );
          marked.push(today[0]);
        }
        expect(marked[0]).not.toBe(marked[1]);
      },
      PHASE,
    );
  });

  group('picking one date', () => {
    scenario(
      'a press picks the day on release, and reports it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        const cell = day(mounted, '2026-12-10');
        await pointer.down(cell);
        expect(cell.hasAttribute('data-pressed')).toBe(true);
        expect(changes(mounted)).toEqual([]);
        await pointer.up();
        expect(cell.hasAttribute('data-pressed')).toBe(false);
        expect(changes(mounted)).toEqual(['2026-12-10']);
        expect(months(mounted)).toEqual([]);
        expect(mounted.state().value).toBe('2026-12-10');
        expect(datesWith(mounted, 'data-selected')).toEqual(['2026-12-10']);
        expect(cell.getAttribute('aria-selected')).toBe('true');
        expect(focusedDate(mounted)).toBe('2026-12-10');
      },
      PHASE,
    );

    scenario(
      'a press that moves off the day picks nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        await pointer.down(day(mounted, '2026-12-10'));
        await pointer.move(mounted.part('heading'));
        await pointer.up();
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state().value).toBe(null);
      },
      PHASE,
    );

    scenario(
      'Enter and Space pick the focused day',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        day(mounted, TODAY).focus();
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([TODAY]);
        await keyboard.press('ArrowRight');
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([TODAY, '2026-12-24']);
        expect(datesWith(mounted, 'data-selected')).toEqual(['2026-12-24']);
      },
      PHASE,
    );

    scenario(
      'no other day has aria-selected, so NVDA says "not selected" on none',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultValue: '2026-12-10' },
        });
        expect(datesWith(mounted, 'aria-selected')).toEqual(['2026-12-10']);
      },
      PHASE,
    );

    scenario(
      'picking the picked day again keeps it, or clears it with allowsEmpty',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultValue: '2026-12-10' },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-10'));
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state().value).toBe('2026-12-10');
        await mounted.setProps({ allowsEmpty: true });
        await pointer.click(day(mounted, '2026-12-10'));
        expect(changes(mounted)).toEqual([null]);
        expect(mounted.state().value).toBe(null);
        expect(datesWith(mounted, 'aria-selected')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press on a day of the month before or after picks it and shows its month',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, hasAdjacentDays: true },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2027-01-02'));
        expect(changes(mounted)).toEqual(['2027-01-02']);
        expect(months(mounted)).toEqual(['2027-01']);
        expect(mounted.part('heading').textContent).toBe('January 2027');
        expect(focusedDate(mounted)).toBe('2027-01-02');
        expect(datesWith(mounted, 'data-selected')).toEqual(['2027-01-02']);
      },
      PHASE,
    );

    scenario(
      'a controlled value changes only when the consumer changes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, value: '2026-12-10' },
          events: EVENTS,
        });
        await pointer.click(day(mounted, '2026-12-11'));
        expect(changes(mounted)).toEqual(['2026-12-11']);
        expect(datesWith(mounted, 'data-selected')).toEqual(['2026-12-10']);
        await mounted.setProps({ value: '2026-12-11' });
        expect(datesWith(mounted, 'data-selected')).toEqual(['2026-12-11']);
        await mounted.setProps({ value: null });
        expect(datesWith(mounted, 'data-selected')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      "a value that isn't a date counts as none",
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultValue: '2026-02-31' },
        });
        expect(mounted.state().value).toBe(null);
        expect(mounted.state().month).toBe('2026-12');
        expect(datesWith(mounted, 'data-selected')).toEqual([]);
      },
      PHASE,
    );
  });

  group('picking several dates', () => {
    scenario(
      'each press adds a date or takes it away, in a sorted list',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, selectionMode: 'multiple' },
          events: EVENTS,
        });
        expect(mounted.part('grid').getAttribute('aria-multiselectable')).toBe(
          'true',
        );
        expect(mounted.state().value).toEqual([]);
        await pointer.click(day(mounted, '2026-12-17'));
        await pointer.click(day(mounted, '2026-12-03'));
        expect(changes(mounted)).toEqual([
          ['2026-12-17'],
          ['2026-12-03', '2026-12-17'],
        ]);
        expect(datesWith(mounted, 'aria-selected')).toEqual([
          '2026-12-03',
          '2026-12-17',
        ]);
        await pointer.click(day(mounted, '2026-12-17'));
        await pointer.click(day(mounted, '2026-12-03'));
        expect(mounted.state().value).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'taking the last date away leaves the month as it is',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: {
            ...BASE,
            selectionMode: 'multiple',
            defaultValue: ['2027-03-10'],
          },
        });
        expect(mounted.state().month).toBe('2027-03');
        await pointer.click(day(mounted, '2027-03-10'));
        expect(mounted.state().value).toEqual([]);
        expect(mounted.state().month).toBe('2027-03');
      },
      PHASE,
    );

    scenario(
      'reads a list in any order, without copies or text that is no date',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: {
            ...BASE,
            selectionMode: 'multiple',
            defaultValue: ['2026-12-17', '2026-12-03', '2026-12-17', 'soon'],
          },
        });
        expect(mounted.state().value).toEqual(['2026-12-03', '2026-12-17']);
      },
      PHASE,
    );
  });

  group('previous and next', () => {
    scenario(
      'show the month before and after, keep focus, and render nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        const next = mounted.part('next');
        const previous = mounted.part('previous');
        expect(next.getAttribute('aria-label')).toBe('Next');
        expect(previous.getAttribute('aria-label')).toBe('Previous');
        const renders = mounted.renderCount();
        const cells = mounted.parts('day');
        next.focus();
        await keyboard.press('Enter');
        expect(months(mounted)).toEqual(['2027-01']);
        expect(mounted.part('heading').textContent).toBe('January 2027');
        expect(mounted.state().dates[5]).toBe('2027-01-01');
        expect(activeElement(mounted)).toBe(next);
        await pointer.click(previous);
        await pointer.click(previous);
        expect(months(mounted)).toEqual(['2027-01', '2026-12', '2026-11']);
        expect(mounted.part('heading').textContent).toBe('November 2026');
        // The same cells, with other text.
        expect(mounted.parts('day')).toEqual(cells);
        expect(mounted.renderCount()).toBe(renders);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'take other names',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, previousLabel: 'Zurück', nextLabel: 'Weiter' },
        });
        expect(mounted.part('previous').getAttribute('aria-label')).toBe(
          'Zurück',
        );
        expect(mounted.part('next').getAttribute('aria-label')).toBe('Weiter');
      },
      PHASE,
    );

    scenario(
      'repeat while held',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        await pointer.down(mounted.part('next'));
        expect(months(mounted)).toEqual(['2027-01']);
        await expect.poll(() => months(mounted).length).toBeGreaterThan(3);
        await pointer.up();
        const { length } = months(mounted);
        await pause(200);
        expect(months(mounted)).toHaveLength(length);
      },
      PHASE,
    );

    scenario(
      'stop at a limit, where the button keeps focus',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, minValue: '2026-12-05', maxValue: '2027-01-20' },
          events: EVENTS,
        });
        const next = mounted.part('next');
        const previous = mounted.part('previous');
        expect(mounted.state()).toMatchObject({
          canGoPrevious: false,
          canGoNext: true,
        });
        expect(previous.getAttribute('aria-disabled')).toBe('true');
        expect(previous.hasAttribute('data-disabled')).toBe(true);
        expect(previous.hasAttribute('disabled')).toBe(false);
        expect(next.hasAttribute('aria-disabled')).toBe(false);
        next.focus();
        await keyboard.press('Enter');
        expect(mounted.state()).toMatchObject({
          month: '2027-01',
          canGoPrevious: true,
          canGoNext: false,
        });
        expect(next.getAttribute('aria-disabled')).toBe('true');
        expect(activeElement(mounted)).toBe(next);
        await keyboard.press('Enter');
        expect(months(mounted)).toEqual(['2027-01']);
        expect(activeElement(mounted)).toBe(next);
      },
      PHASE,
    );

    scenario(
      'a controlled month changes only when the consumer changes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, month: '2026-12' },
          events: EVENTS,
        });
        await pointer.click(mounted.part('next'));
        expect(months(mounted)).toEqual(['2027-01']);
        expect(mounted.part('heading').textContent).toBe('December 2026');
        await mounted.setProps({ month: '2027-01' });
        expect(mounted.part('heading').textContent).toBe('January 2027');
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    /** Presses keys from a date, and says where focus is after each. */
    const steps = async (
      mounted: MountedCalendar,
      keyboard: KeyboardInput,
      from: string,
      keys: readonly string[],
    ) => {
      day(mounted, from).focus();
      const dates: (string | null)[] = [];
      for (const key of keys) {
        if (key.startsWith('Shift+')) await shift(keyboard, key.slice(6));
        else await keyboard.press(key);
        dates.push(focusedDate(mounted));
      }
      return dates;
    };

    scenario(
      'arrows move by a day and by a week, and pick nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        expect(
          await steps(mounted, keyboard, TODAY, [
            'ArrowRight',
            'ArrowDown',
            'ArrowLeft',
            'ArrowUp',
            // The end of a week goes on to the next.
            'ArrowRight',
            'ArrowRight',
            'ArrowRight',
            'ArrowRight',
          ]),
        ).toEqual([
          '2026-12-24',
          '2026-12-31',
          '2026-12-30',
          '2026-12-23',
          '2026-12-24',
          '2026-12-25',
          '2026-12-26',
          '2026-12-27',
        ]);
        expect(changes(mounted)).toEqual([]);
        expect(months(mounted)).toEqual([]);
        expect(tabStop(mounted)).toBe('2026-12-27');
      },
      PHASE,
    );

    scenario(
      'Left and Right swap right to left',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month({ root: { 'aria-label': 'Departure', dir: 'rtl' } }),
          props: BASE,
        });
        expect(
          await steps(mounted, keyboard, TODAY, ['ArrowLeft', 'ArrowRight']),
        ).toEqual(['2026-12-24', '2026-12-23']);
      },
      PHASE,
    );

    scenario(
      'arrows go on into the month after and before, and focus follows, rendering nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        expect(
          await steps(mounted, keyboard, '2026-12-31', [
            'ArrowRight',
            'ArrowLeft',
            'ArrowDown',
            'ArrowUp',
          ]),
        ).toEqual(['2027-01-01', '2026-12-31', '2027-01-07', '2026-12-31']);
        expect(months(mounted)).toEqual([
          '2027-01',
          '2026-12',
          '2027-01',
          '2026-12',
        ]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'Home and End go to the ends of the week, in another month too',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: month(), props: BASE });
        expect(
          await steps(mounted, keyboard, TODAY, ['Home', 'End', 'End']),
        ).toEqual(['2026-12-20', '2026-12-26', '2026-12-26']);
        expect(
          await steps(mounted, keyboard, '2026-12-31', ['End', 'Home']),
        ).toEqual(['2027-01-02', '2026-12-27']);
      },
      PHASE,
    );

    scenario(
      'Page keys move by a month, to its last day where it is shorter, and by a year with Shift',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultMonth: '2027-01' },
        });
        expect(
          await steps(mounted, keyboard, '2027-01-31', [
            'PageDown',
            'PageUp',
            'Shift+PageDown',
            'Shift+PageUp',
          ]),
        ).toEqual(['2027-02-28', '2027-01-28', '2028-01-28', '2027-01-28']);
      },
      PHASE,
    );

    scenario(
      'focus stays on the same cell when the new day is in its place, with the new name',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultMonth: '2026-02' },
        });
        // February has 28 days, so March 14 is under February 14.
        day(mounted, '2026-02-14').focus();
        const cell = activeElement(mounted);
        await keyboard.press('PageDown');
        expect(activeElement(mounted)).toBe(cell);
        expect(focusedDate(mounted)).toBe('2026-03-14');
      },
      PHASE,
    );

    scenario(
      'a key past a limit stops at it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, minValue: '2026-12-15', maxValue: '2027-01-05' },
        });
        expect(
          await steps(mounted, keyboard, TODAY, [
            'PageDown',
            'ArrowRight',
            'Shift+PageUp',
            'ArrowUp',
            'Home',
          ]),
        ).toEqual([
          '2027-01-05',
          '2027-01-05',
          '2026-12-15',
          '2026-12-15',
          '2026-12-15',
        ]);
      },
      PHASE,
    );

    scenario(
      'focus follows a controlled month once the consumer shows it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, month: '2026-12' },
          events: EVENTS,
        });
        day(mounted, '2026-12-31').focus();
        await keyboard.press('ArrowRight');
        expect(months(mounted)).toEqual(['2027-01']);
        expect(focusedDate(mounted)).toBe('2026-12-31');
        await mounted.setProps({ month: '2027-01' });
        expect(focusedDate(mounted)).toBe('2027-01-01');
      },
      PHASE,
    );

    scenario(
      'takes the keys it uses and leaves Escape and letters to the page',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: month(), props: BASE });
        const prevented: Record<string, boolean> = {};
        const { ownerDocument } = mounted.container;
        const onKeyDown = (event: KeyboardEvent) => {
          prevented[event.key] = event.defaultPrevented;
        };
        ownerDocument.addEventListener('keydown', onKeyDown);
        day(mounted, TODAY).focus();
        for (const key of ['ArrowDown', 'PageDown', 'Home', 'Escape', 'a']) {
          await keyboard.press(key);
        }
        ownerDocument.removeEventListener('keydown', onKeyDown);
        expect(prevented).toEqual({
          ArrowDown: true,
          PageDown: true,
          Home: true,
          Escape: false,
          a: false,
        });
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'Tab lands on the picked day, else today, else the first day that takes focus',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, value: '2026-12-10', month: '2026-12' },
        });
        expect(tabStop(mounted)).toBe('2026-12-10');
        await mounted.setProps({ value: null });
        expect(tabStop(mounted)).toBe(TODAY);
        await mounted.setProps({ month: '2027-01' });
        expect(tabStop(mounted)).toBe('2027-01-01');
        await mounted.setProps({ minValue: '2027-01-12' });
        expect(tabStop(mounted)).toBe('2027-01-12');
      },
      PHASE,
    );

    scenario(
      'the grid is one tab stop, and Tab comes back to the day focused last',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(month()),
          props: BASE,
        });
        byId(mounted, 'after').focus();
        await keyboard.tab({ isBackward: true });
        expect(focusedDate(mounted)).toBe(TODAY);
        await keyboard.press('ArrowRight');
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        await keyboard.tab({ isBackward: true });
        expect(focusedDate(mounted)).toBe('2026-12-24');
      },
      PHASE,
    );

    scenario(
      'after Previous and Next, Tab lands on a day of the month shown',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: month(), props: BASE });
        day(mounted, TODAY).focus();
        await keyboard.press('ArrowRight');
        await pointer.click(mounted.part('next'));
        expect(tabStop(mounted)).toBe('2027-01-01');
        await pointer.click(mounted.part('previous'));
        // Its month is shown again.
        expect(tabStop(mounted)).toBe('2026-12-24');
        // It can't take focus any more.
        await mounted.setProps({ maxValue: '2026-12-23' });
        expect(tabStop(mounted)).toBe(TODAY);
      },
      PHASE,
    );

    scenario(
      'focus on a day goes to the day Tab lands on when the month changes other than by a key',
      async ({ mount }) => {
        const mounted = await mount({
          template: between(month()),
          props: { ...BASE, defaultValue: '2027-02-10' },
        });
        await mounted.call('showDate', '2026-12-01');
        day(mounted, '2026-12-01').focus();
        // January starts in place 5, so December 1's place is empty there.
        await mounted.call('next');
        expect(focusedDate(mounted)).toBe('2027-01-01');
        expect(tabStop(mounted)).toBe('2027-01-01');
        // January 1's place has a day in February, but not Tab's.
        await mounted.call('next');
        expect(focusedDate(mounted)).toBe('2027-02-10');
        await mounted.call('showDate', '2027-03-17');
        expect(focusedDate(mounted)).toBe('2027-03-17');
        // Another day of the same month, too.
        await mounted.call('showDate', '2027-03-18');
        expect(focusedDate(mounted)).toBe('2027-03-18');
        // Focus elsewhere stays there.
        byId(mounted, 'after').focus();
        await mounted.call('previous');
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );

    scenario(
      'focus on a day follows a controlled month that changes by itself',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, month: '2026-12' },
        });
        day(mounted, '2026-12-01').focus();
        await mounted.setProps({ month: '2027-01' });
        expect(focusedDate(mounted)).toBe('2027-01-01');
        await mounted.setProps({ month: '2027-02', minValue: '2027-02-09' });
        expect(focusedDate(mounted)).toBe('2027-02-09');
        // Today is in this month.
        await mounted.setProps({ month: '2026-12', minValue: undefined });
        expect(focusedDate(mounted)).toBe(TODAY);
      },
      PHASE,
    );

    scenario(
      'a page key that stays in the same cell still moves the day Tab comes back to',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultMonth: '2026-02' },
        });
        day(mounted, '2026-02-14').focus();
        await keyboard.press('PageDown');
        expect(focusedDate(mounted)).toBe('2026-03-14');
        await pointer.click(mounted.part('next'));
        await pointer.click(mounted.part('previous'));
        expect(tabStop(mounted)).toBe('2026-03-14');
      },
      PHASE,
    );

    scenario(
      'a month whose days are all unavailable can still be reached',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: {
            ...BASE,
            unavailableDates: [{ start: '2027-01-01', end: '2027-01-31' }],
          },
        });
        expect(mounted.state().canGoNext).toBe(true);
        day(mounted, '2026-12-31').focus();
        await keyboard.press('ArrowRight');
        expect(focusedDate(mounted)).toBe('2027-01-01');
      },
      PHASE,
    );

    scenario(
      'shows focus from the keyboard on the day',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: month(), props: BASE });
        await pointer.click(day(mounted, TODAY));
        const cell = day(mounted, TODAY);
        expect(cell.hasAttribute('data-focused')).toBe(true);
        expect(cell.hasAttribute('data-focus-visible')).toBe(false);
        await keyboard.press('ArrowRight');
        expect(datesWith(mounted, 'data-focused')).toEqual(['2026-12-24']);
        expect(datesWith(mounted, 'data-focus-visible')).toEqual([
          '2026-12-24',
        ]);
      },
      PHASE,
    );
  });

  group('dates that cannot be picked', () => {
    scenario(
      'days outside the limits are disabled and take no focus',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, minValue: '2026-12-03', maxValue: '2026-12-29' },
          events: EVENTS,
        });
        expect(datesWith(mounted, 'data-disabled')).toEqual([
          '2026-12-01',
          '2026-12-02',
          '2026-12-30',
          '2026-12-31',
        ]);
        const cell = day(mounted, '2026-12-02');
        expect(cell.getAttribute('aria-disabled')).toBe('true');
        expect(cell.hasAttribute('tabindex')).toBe(false);
        expect(cell.hasAttribute('data-unavailable')).toBe(false);
        day(mounted, TODAY).focus();
        await pointer.click(cell);
        expect(changes(mounted)).toEqual([]);
        expect(focusedDate(mounted)).toBe(TODAY);
      },
      PHASE,
    );

    scenario(
      'unavailable days take focus and are never picked: dates, spans and weekdays',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: {
            ...BASE,
            unavailableDates: [
              '2026-12-25',
              { start: '2026-12-29', end: '2027-01-02' },
              { weekdays: [0] },
            ],
          },
          events: EVENTS,
        });
        expect(datesWith(mounted, 'data-unavailable')).toEqual([
          '2026-12-06',
          '2026-12-13',
          '2026-12-20',
          '2026-12-25',
          '2026-12-27',
          '2026-12-29',
          '2026-12-30',
          '2026-12-31',
        ]);
        const cell = day(mounted, '2026-12-25');
        expect(cell.getAttribute('aria-disabled')).toBe('true');
        expect(cell.getAttribute('tabindex')).toBe('-1');
        expect(cell.hasAttribute('data-disabled')).toBe(false);
        await pointer.click(cell);
        expect(focusedDate(mounted)).toBe('2026-12-25');
        await keyboard.press('Enter');
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([]);
        expect(cell.hasAttribute('data-pressed')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a function says which days are unavailable',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: {
            ...BASE,
            unavailableDates: (date: string) => date.endsWith('5'),
          },
        });
        expect(datesWith(mounted, 'data-unavailable')).toEqual([
          '2026-12-05',
          '2026-12-15',
          '2026-12-25',
        ]);
      },
      PHASE,
    );
  });

  group('states', () => {
    scenario(
      'a disabled calendar takes no focus, no pick and no paging',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultValue: TODAY, isDisabled: true },
          events: EVENTS,
        });
        const grid = mounted.part('grid');
        expect(mounted.part('root').hasAttribute('data-disabled')).toBe(true);
        expect(grid.hasAttribute('data-disabled')).toBe(true);
        expect(grid.getAttribute('aria-disabled')).toBe('true');
        expect(tabStop(mounted)).toBe(undefined);
        expect(day(mounted, TODAY).getAttribute('aria-selected')).toBe('true');
        expect(day(mounted, TODAY).getAttribute('aria-disabled')).toBe('true');
        await pointer.click(day(mounted, '2026-12-10'));
        await pointer.click(mounted.part('next'));
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state()).toMatchObject({
          isDisabled: true,
          value: TODAY,
          month: '2026-12',
        });
      },
      PHASE,
    );

    scenario(
      'a read-only calendar keeps focus and paging, and picks nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultValue: TODAY, isReadOnly: true },
          events: EVENTS,
        });
        const grid = mounted.part('grid');
        expect(grid.getAttribute('aria-readonly')).toBe('true');
        expect(grid.hasAttribute('data-readonly')).toBe(true);
        expect(mounted.part('root').hasAttribute('data-readonly')).toBe(true);
        await pointer.click(day(mounted, '2026-12-10'));
        expect(focusedDate(mounted)).toBe('2026-12-10');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('PageDown');
        expect(focusedDate(mounted)).toBe('2027-01-10');
        await pointer.click(mounted.part('next'));
        expect(months(mounted)).toEqual(['2027-01', '2027-02']);
        expect(mounted.state()).toMatchObject({
          isReadOnly: true,
          value: TODAY,
        });
      },
      PHASE,
    );

    scenario(
      'invalid and required show on the root, the grid and the Field parts',
      async ({ mount }) => {
        const mounted = await mount({
          template: month({ hasField: true }),
          props: { ...BASE, isInvalid: true, isRequired: true },
        });
        expect(mounted.state().isInvalid).toBe(true);
        for (const part of ['root', 'grid', 'label', 'description', 'error']) {
          const element = mounted.part(part);
          expect(element.hasAttribute('data-invalid'), part).toBe(true);
          expect(element.hasAttribute('data-required'), part).toBe(true);
        }
        // A group takes neither.
        const root = mounted.part('root');
        expect(root.hasAttribute('aria-invalid')).toBe(false);
        expect(root.hasAttribute('aria-required')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a mouse hovers the days that can be picked, on the day and its number',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, unavailableDates: ['2026-12-25'] },
        });
        await pointer.move(day(mounted, '2026-12-24'));
        expect(datesWith(mounted, 'data-hovered')).toEqual(['2026-12-24']);
        expect(
          itemPart(
            mounted,
            'dayNumber',
            placeOf(mounted, '2026-12-24'),
          ).hasAttribute('data-hovered'),
        ).toBe(true);
        await pointer.move(day(mounted, '2026-12-25'));
        expect(datesWith(mounted, 'data-hovered')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      "a day's number carries the day's state",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: {
            ...BASE,
            defaultValue: TODAY,
            hasAdjacentDays: true,
            maxValue: '2026-12-30',
            unavailableDates: ['2026-12-25'],
          },
        });
        day(mounted, TODAY).focus();
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowLeft');
        for (const cell of mounted.parts('day')) {
          const number = itemPart(mounted, 'dayNumber', cell.dataset.key!);
          for (const name of [
            'data-selected',
            'data-today',
            'data-unavailable',
            'data-adjacent',
            'data-empty',
            'data-disabled',
            'data-focused',
            'data-focus-visible',
          ]) {
            expect(
              number.hasAttribute(name),
              `${name} of ${cell.dataset.key}`,
            ).toBe(cell.hasAttribute(name));
          }
        }
      },
      PHASE,
    );
  });

  group('touch', () => {
    scenario(
      'a tap picks a day, without hover',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: month(),
          props: BASE,
          events: EVENTS,
        });
        await touch.tap(day(mounted, '2026-12-10'));
        await expect.poll(() => changes(mounted)).toEqual(['2026-12-10']);
        // The mouse may still rest on another day.
        expect(day(mounted, '2026-12-10').hasAttribute('data-hovered')).toBe(
          false,
        );
      },
      TOUCH,
    );
  });

  group('actions', () => {
    scenario(
      'previous() and next() do what the buttons do, up to a limit',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, maxValue: '2027-01-20' },
          events: EVENTS,
        });
        await mounted.call('next');
        await mounted.call('next');
        expect(months(mounted)).toEqual(['2027-01']);
        await mounted.call('previous');
        expect(mounted.state().month).toBe('2026-12');
      },
      PHASE,
    );

    scenario(
      "showDate() shows a date's month and makes it the day Tab lands on, without taking focus",
      async ({ mount }) => {
        const mounted = await mount({
          template: between(month()),
          props: { ...BASE, defaultValue: TODAY },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await mounted.call('showDate', '2027-02-14');
        expect(mounted.state().month).toBe('2027-02');
        expect(tabStop(mounted)).toBe('2027-02-14');
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
        await mounted.call('showDate', '2027-02-20');
        expect(tabStop(mounted)).toBe('2027-02-20');
        expect(months(mounted)).toEqual(['2027-02']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('render counts', () => {
    scenario(
      'hover, press, focus, picking and paging render nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, hasAdjacentDays: true },
        });
        const renders = mounted.renderCount();
        await pointer.click(day(mounted, '2026-12-10'));
        await pointer.click(day(mounted, '2027-01-01'));
        await keyboard.press('PageDown');
        await keyboard.press('Enter');
        await pointer.click(mounted.part('previous'));
        expect(mounted.state()).toMatchObject({
          value: '2027-02-01',
          month: '2027-01',
        });
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('announcements', () => {
    scenario(
      'Previous and Next announce the month, politely; keys and picks announce nothing',
      async ({ mount, pointer, keyboard, listen }) => {
        const mounted = await mount({ template: month(), props: BASE });
        const heard = await listen();
        await pointer.click(mounted.part('next'));
        await expect.poll(heard).toContain('polite: January 2027');
        const before = await heard();
        day(mounted, '2027-01-15').focus();
        await keyboard.press('PageDown');
        await keyboard.press('Enter');
        await settle();
        expect(await heard()).toEqual(before);
      },
      PHASE,
    );

    scenario(
      'a held button announces the month it stops at, once',
      async ({ mount, pointer, listen }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, maxValue: '2027-04-30' },
        });
        const heard = await listen();
        await pointer.down(mounted.part('next'));
        await expect.poll(() => mounted.state().month).toBe('2027-04');
        await pointer.up();
        await expect.poll(heard).toContain('polite: April 2027');
        await settle();
        expect(
          (await heard()).filter((phrase) => phrase.startsWith('polite: ')),
        ).toEqual(['polite: April 2027']);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the grid with its month, the weeks by their days and the days by their dates',
      async ({ mount, spoken }) => {
        await mount({
          template: month(),
          props: { ...BASE, defaultValue: '2026-12-24' },
        });
        const phrases = saidOnce(await spoken());
        expect(phrases).toContain('group, Departure');
        expect(phrases).toContain('heading, December 2026, level 2');
        expect(phrases).toContain('grid, December 2026');
        expect(phrases).toContain('row, 20 – 26');
        expect(phrases).toContain('gridcell, Tuesday, December 22, 2026');
        expect(phrases).toContain(
          'gridcell, Thursday, December 24, 2026, selected',
        );
        // Each day's name has its weekday.
        expect(phrases.join('\n')).not.toMatch(/\bWed\b/);
        expect(phrases.join('\n')).not.toContain('not selected');
      },
      PHASE,
    );

    scenario(
      'reads today, and a day that cannot be picked',
      async ({ mount, spoken }) => {
        await mount({
          template: month(),
          props: { ...BASE, unavailableDates: ['2026-12-25'] },
        });
        const phrases = await spoken();
        const phraseOf = (name: string) =>
          phrases.find((phrase) => phrase.startsWith(`gridcell, ${name}`));
        expect(phraseOf('Wednesday, December 23, 2026')).toContain(
          'current date',
        );
        expect(phraseOf('Friday, December 25, 2026')).toContain('disabled');
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    const listed = () =>
      createAgent()
        .snapshot()
        .filter(
          (entry) =>
            entry.component === 'calendar' &&
            entry.label === 'Departure' &&
            !entry.offPage,
        );

    scenario(
      'lists the calendar with its value, month and mode',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: { ...BASE, defaultValue: '2026-12-24' },
        });
        const [entry, ...others] = listed();
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'calendar',
          label: 'Departure',
          value: '2026-12-24',
          month: '2026-12',
          mode: 'single',
          actions: ['setValue', 'setMonth', 'previous', 'next'],
        });
        await mounted.setProps({ selectionMode: 'multiple' });
        expect(listed()[0]).toMatchObject({
          value: ['2026-12-24'],
          mode: 'multiple',
        });
      },
      PHASE,
    );

    scenario(
      'picks and pages for an agent as for a person, rendering nothing, and refuses what a person cannot pick',
      async ({ mount }) => {
        const mounted = await mount({
          template: month(),
          props: {
            ...BASE,
            maxValue: '2027-03-31',
            unavailableDates: ['2026-12-25'],
          },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        const act = (action: string, ...args: unknown[]) =>
          createAgent().act({
            steps: [
              { ref: 'Departure', action, ...(args.length ? { args } : {}) },
            ],
          });
        const picked = await act('setValue', '2026-12-24');
        expect(picked.error).toBeUndefined();
        expect(picked.ok).toBe(true);
        expect((await act('next')).ok).toBe(true);
        expect((await act('setMonth', '2027-03')).ok).toBe(true);
        expect(changes(mounted)).toEqual(['2026-12-24']);
        expect(months(mounted)).toEqual(['2027-01', '2027-03']);
        expect(mounted.renderCount()).toBe(renders);
        // Unavailable, past the limit, and no date at all.
        expect((await act('setValue', '2026-12-25')).ok).toBe(false);
        expect((await act('setValue', '2027-04-01')).ok).toBe(false);
        expect((await act('setValue', '2026-02-31')).ok).toBe(false);
        expect((await act('next')).ok).toBe(false);
        expect(mounted.state()).toMatchObject({
          value: '2026-12-24',
          month: '2027-03',
        });
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    const NEEDS = { ...PHASE, needs: ['screenReader'] } as const;

    scenario(
      'Tab reads the day in its month, and an arrow the next day, without "not selected"',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(month()),
          props: BASE,
        });
        // From the field after it, past the buttons before the grid.
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        const entered = await screenReader.spoken();
        expect.soft(entered).toMatch(/Wednesday, December 23, 2026/);
        expect.soft(entered).toMatch(/December 2026/);
        await screenReader.press('ArrowRight');
        const next = await screenReader.spoken();
        expect.soft(next).toMatch(/Thursday, December 24, 2026/);
        expect.soft(next).not.toMatch(/not selected/);
        expect(focusedDate(mounted)).toBe('2026-12-24');
      },
      NEEDS,
    );

    scenario(
      "a week's short name keeps its other days unread",
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(month()),
          props: { ...BASE, today: '2026-12-16' },
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        await screenReader.press('ArrowDown');
        const heard = await screenReader.spoken();
        expect.soft(heard).toMatch(/Wednesday, December 23, 2026/);
        expect.soft(heard).not.toMatch(/December 24, 2026/);
      },
      NEEDS,
    );

    scenario(
      'a page key reads the new day, in another cell or in the same one',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(month()),
          props: { ...BASE, today: '2026-01-14' },
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        await screenReader.press('PageDown');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Saturday, February 14, 2026/);
        const cell = activeElement(mounted);
        await screenReader.press('PageDown');
        expect
          .soft(await screenReader.spoken())
          .toMatch(/Saturday, March 14, 2026/);
        expect(activeElement(mounted)).toBe(cell);
      },
      NEEDS,
    );

    scenario(
      'Next reads the month it shows',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(month()),
          props: BASE,
        });
        await screenReader.startFrom(byId(mounted, 'after'));
        await screenReader.press('Shift+Tab');
        await screenReader.press('Shift+Tab');
        await screenReader.spoken();
        expect(activeElement(mounted)).toBe(mounted.part('next'));
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(/January 2027/);
      },
      NEEDS,
    );
  });
});

/**
 * Calendar in UniAria's Form: it binds by `name`, as every field, so the
 * form holds the date, resets it and checks that a required one is there.
 */
export const calendarFormConformance = defineConformance<FormProps, FormState>(
  'form',
  ({ scenario, group }) => {
    group('calendar', () => {
      const trip = (props: Readonly<Record<string, unknown>> = {}) =>
        h(
          'form',
          { part: 'root', 'aria-label': 'Trip' },
          nested(COMPONENT, { ...BASE, name: 'day', ...props }, month()),
          h('button', { type: 'submit', id: 'submit' }, 'Book'),
        );
      const cell = (mounted: Mounted<FormProps, FormState>, place: number) =>
        mounted.container.querySelector<HTMLElement>(
          `${partSelector(COMPONENT, 'day')}[data-key="${place}"]`,
        )!;

      scenario(
        'the form holds the date under the name, and resets it',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: trip(),
            props: { defaultValues: { day: '2026-12-10' } },
          });
          // December 10 is in place 11, and 24 in 25.
          expect(cell(mounted, 11).getAttribute('aria-selected')).toBe('true');
          await pointer.click(cell(mounted, 25));
          expect(mounted.state().values).toEqual({ day: '2026-12-24' });
          expect(cell(mounted, 25).getAttribute('aria-selected')).toBe('true');
          await mounted.call('reset');
          expect(mounted.state().values).toEqual({ day: '2026-12-10' });
          expect(cell(mounted, 11).getAttribute('aria-selected')).toBe('true');
        },
        PHASE,
      );

      scenario(
        'a required date that is missing fails the submit, and focus goes to the day Tab lands on',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: trip({ isRequired: true }),
            events: ['submitted', 'submitFailed'],
          });
          await pointer.click(
            mounted.container.querySelector<HTMLElement>('#submit')!,
          );
          await expect
            .poll(() => mounted.eventNames())
            .toEqual(['submitFailed']);
          // Today, in place 24.
          await expect
            .poll(() => mounted.container.ownerDocument.activeElement)
            .toBe(cell(mounted, 24));
        },
        PHASE,
      );
    });
  },
);
