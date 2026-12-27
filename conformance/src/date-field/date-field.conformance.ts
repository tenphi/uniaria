/**
 * DateField conformance for dates, from the specs approved by @tenphi on
 * 2026-12-23 (`packages/core/src/components/date-field/spec.md` and
 * `packages/core/src/components/dates.md`): a date typed in three fixed
 * places, whose order and separators UniAria writes in the page's language;
 * typing, moving on, the keyboard map, paste and copy; a value that is
 * reported once a segment is finished, that its owner may refuse or bring
 * late; the limits; states, public state, forms, render counts,
 * announcements, spoken output and the agent bridge.
 *
 * Phase 44, and 80 for an owner that answers late with another date. Every
 * scenario here is skipped until the implementation raises the adapters to it.
 *
 * Every scenario sets `locale`, unless it is about the page's language. In
 * `en-US` place 0 holds the month, 1 the day and 2 the year. Where today
 * counts, limits far from it make the result the same on any day.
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

import type { FormProps, FormState } from '../form/types';
import type { DateChange, DateFieldProps, DateFieldState } from './types';

type MountedField = Mounted<DateFieldProps, DateFieldState>;

const PHASE = { phase: 44 } as const;
const TOUCH = { phase: 44, needs: ['touch'] } as const;
/** An answer to an earlier change, with another value than the one asked for (#717). */
const ANSWERED = { phase: 80 } as const;

const COMPONENT = 'date-field';
const EVENTS = ['valueChange'];

const BASE = { locale: 'en-US' } as const;
const DATE = '2026-12-23';

interface FieldOptions {
  /** The label's tag. */
  readonly label?: 'span' | 'label' | null;
  readonly hasMessages?: boolean;
  readonly segments?: number;
  /** A `dir` of the consumer's, on the wrapper. */
  readonly dir?: string;
}

/** A date field "Due date": the segments, and what is between them. */
function due({
  label = 'span',
  hasMessages = false,
  segments = 3,
  dir,
}: FieldOptions = {}): TemplateElement {
  return h(
    'div',
    { part: 'root' },
    ...(label ? [h(label, { part: 'label' }, 'Due date')] : []),
    h(
      'div',
      {
        part: 'wrapper',
        style: 'width: 600px; padding: 10px',
        ...(dir ? { dir } : {}),
      },
      ...Array.from({ length: segments }, (_, index) => [
        h('input', {
          part: 'segment',
          'data-key': String(index),
          style: 'width: 60px',
        }),
        h('span', { part: 'separator', 'data-key': String(index) }),
      ]).flat(),
    ),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
    ...(hasMessages
      ? [
          h('p', { part: 'description' }, 'A working day'),
          h('p', { part: 'error' }, 'Pick another day'),
        ]
      : []),
  );
}

/** Text fields around it, for Tab. */
const between = (node: TemplateNode): TemplateNode[] => [
  h('input', { id: 'before', 'aria-label': 'Before' }),
  node,
  h('input', { id: 'after', 'aria-label': 'After' }),
];

/** A form around it, with a submit and a reset button. */
const inForm = (node: TemplateNode, hasSubmit = true): TemplateNode =>
  h(
    'form',
    {},
    node,
    ...(hasSubmit ? [h('button', { type: 'submit', id: 'send' }, 'Send')] : []),
    h('button', { type: 'reset', id: 'reset' }, 'Reset'),
  );

type AnyMounted = Pick<MountedField, 'container'>;

const byId = (mounted: AnyMounted, id: string) =>
  mounted.container.querySelector<HTMLElement>(`#${id}`)!;

function place(mounted: AnyMounted, index: number): HTMLInputElement {
  const element = mounted.container.querySelector<HTMLInputElement>(
    `${partSelector(COMPONENT, 'segment')}[data-key="${index}"]`,
  );
  if (!element) throw new Error(`No segment ${index}.`);
  return element;
}

const texts = (mounted: MountedField) =>
  mounted.parts('segment').map((each) => (each as HTMLInputElement).value);

/** The whole date as the page shows it: "12/23/2026". */
const shown = (mounted: MountedField) =>
  mounted
    .parts('segment')
    .map(
      (each, index) =>
        (each as HTMLInputElement).value +
        mounted.parts('separator')[index]!.textContent,
    )
    .join('');

const activeElement = (mounted: AnyMounted) =>
  mounted.container.ownerDocument.activeElement as HTMLElement | null;

/** The place with focus, or -1. */
const focused = (mounted: MountedField) =>
  mounted.parts('segment').indexOf(activeElement(mounted)!);

const isWholeSelected = (input: HTMLInputElement) =>
  input.selectionStart === 0 && input.selectionEnd === input.value.length;

const changes = (mounted: MountedField) =>
  mounted.events
    .filter((event) => event.name === 'valueChange')
    .map((event) => event.detail);

/** Types text, a key per character. */
async function typeText(keyboard: KeyboardInput, text: string): Promise<void> {
  for (const char of text) await keyboard.press(char);
}

async function pressAll(
  keyboard: KeyboardInput,
  key: string,
  times: number,
): Promise<void> {
  for (let count = 0; count < times; count++) await keyboard.press(key);
}

/**
 * A synthetic clipboard event: not every engine lets a test use the real
 * clipboard. Firefox empties the data such an event is constructed with, so
 * it goes on the event itself.
 */
function clipboard(
  type: 'paste' | 'copy' | 'cut',
  input: HTMLInputElement,
  text = '',
) {
  const clipboardData = new DataTransfer();
  if (text) clipboardData.setData('text/plain', text);
  const event = new ClipboardEvent(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: clipboardData });
  input.dispatchEvent(event);
  return {
    isPrevented: event.defaultPrevented,
    text: clipboardData.getData('text/plain'),
  };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Long enough for an announcement to reach its live region and be heard. */
const settle = () => pause(500);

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

export const dateFieldConformance = defineConformance<
  DateFieldProps,
  DateFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'is a group named by the label, with a spinbutton per part of the date',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        const wrapper = mounted.part('wrapper');
        const label = mounted.part('label');
        expect(wrapper.getAttribute('role')).toBe('group');
        expect(label.id).not.toBe('');
        expect(wrapper.getAttribute('aria-labelledby')).toBe(label.id);
        expect(shown(mounted)).toBe('12/23/2026');
        const NAMES = [
          'type',
          'role',
          'inputmode',
          'aria-label',
          'aria-valuenow',
          'aria-valuemin',
          'aria-valuemax',
          'aria-valuetext',
          'placeholder',
          'autocomplete',
          'data-type',
          'data-empty',
          'name',
        ];
        const common = {
          type: 'text',
          role: 'spinbutton',
          inputmode: 'numeric',
          autocomplete: 'off',
          'aria-valuemin': '1',
          'data-empty': null,
          // The hidden input submits.
          name: null,
        };
        expect(attributes(place(mounted, 0), NAMES)).toEqual({
          ...common,
          'aria-label': 'month',
          'aria-valuenow': '12',
          'aria-valuemax': '12',
          'aria-valuetext': '12 – December',
          placeholder: '––',
          'data-type': 'month',
        });
        expect(attributes(place(mounted, 1), NAMES)).toEqual({
          ...common,
          'aria-label': 'day',
          'aria-valuenow': '23',
          'aria-valuemax': '31',
          'aria-valuetext': '23',
          placeholder: '––',
          'data-type': 'day',
        });
        expect(attributes(place(mounted, 2), NAMES)).toEqual({
          ...common,
          'aria-label': 'year',
          'aria-valuenow': '2026',
          'aria-valuemax': '9999',
          'aria-valuetext': '2026',
          placeholder: '––––',
          'data-type': 'year',
        });
        for (const separator of mounted.parts('separator')) {
          expect(separator.getAttribute('aria-hidden')).toBe('true');
        }
      },
      PHASE,
    );

    scenario(
      'an empty one has placeholders, no value now and "Empty" as its text',
      async ({ mount }) => {
        const mounted = await mount({ template: due(), props: BASE });
        expect(texts(mounted)).toEqual(['', '', '']);
        for (const [index, segment] of mounted.parts('segment').entries()) {
          expect(segment.hasAttribute('aria-valuenow')).toBe(false);
          expect(segment.getAttribute('aria-valuetext')).toBe('Empty');
          expect(segment.hasAttribute('data-empty')).toBe(true);
          expect(
            mounted.parts('separator')[index]!.hasAttribute('data-empty'),
          ).toBe(true);
        }
        expect(place(mounted, 1).getAttribute('aria-valuemax')).toBe('31');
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
      'shows numbers below ten with a zero, and reads them without',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: '2026-04-05' },
        });
        expect(texts(mounted)).toEqual(['04', '05', '2026']);
        expect(place(mounted, 0).getAttribute('aria-valuetext')).toBe(
          '4 – April',
        );
        expect(place(mounted, 1).getAttribute('aria-valuetext')).toBe('5');
        expect(place(mounted, 1).getAttribute('aria-valuenow')).toBe('5');
      },
      PHASE,
    );

    scenario(
      'takes other names, placeholders and another text for an empty segment',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: {
            ...BASE,
            segmentLabels: { day: 'day of the month' },
            segmentPlaceholders: { month: 'mm', year: 'yyyy' },
            emptyLabel: 'Leer',
          },
        });
        const of = (name: string) =>
          mounted.parts('segment').map((each) => each.getAttribute(name));
        expect(of('aria-label')).toEqual(['month', 'day of the month', 'year']);
        expect(of('placeholder')).toEqual(['mm', '––', 'yyyy']);
        expect(of('aria-valuetext')).toEqual(['Leer', 'Leer', 'Leer']);
      },
      PHASE,
    );

    scenario(
      'the first segment has the description, and each has the error while it is invalid',
      async ({ mount }) => {
        const mounted = await mount({
          template: due({ hasMessages: true }),
          props: { ...BASE, defaultValue: DATE },
        });
        const description = mounted.part('description');
        const error = mounted.part('error');
        const described = () =>
          mounted
            .parts('segment')
            .map((each) => each.getAttribute('aria-describedby'));
        const wrapper = mounted.part('wrapper');
        expect(error.hidden).toBe(true);
        expect(described()).toEqual([description.id, null, null]);
        expect(wrapper.getAttribute('aria-describedby')).toBe(description.id);
        await mounted.setProps({ isInvalid: true });
        expect(error.hidden).toBe(false);
        const both = `${description.id} ${error.id}`;
        expect(described()).toEqual([both, both, both]);
        expect(wrapper.getAttribute('aria-describedby')).toBe(both);
        // A group takes no `aria-invalid`.
        expect(wrapper.hasAttribute('aria-invalid')).toBe(false);
        for (const segment of mounted.parts('segment')) {
          expect(segment.getAttribute('aria-invalid')).toBe('true');
        }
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
          props: { ...BASE, labelledBy: 'name', describedBy: 'hint' },
        });
        const wrapper = mounted.part('wrapper');
        expect(wrapper.getAttribute('aria-labelledby')).toBe('name');
        expect(wrapper.getAttribute('aria-describedby')).toBe('hint');
        expect(place(mounted, 0).getAttribute('aria-describedby')).toBe('hint');
      },
      PHASE,
    );

    scenario(
      'hides a place the date has no use for',
      async ({ mount }) => {
        const mounted = await mount({
          template: due({ segments: 4 }),
          props: { ...BASE, defaultValue: DATE },
        });
        expect(mounted.parts('segment').map((each) => each.hidden)).toEqual([
          false,
          false,
          false,
          true,
        ]);
        expect(mounted.parts('separator')[3]!.hidden).toBe(true);
      },
      PHASE,
    );
  });

  group('language', () => {
    const ORDERS: readonly [string, string, readonly string[]][] = [
      ['en-US', '12/23/2026', ['month', 'day', 'year']],
      ['en-GB', '23/12/2026', ['day', 'month', 'year']],
      ['de', '23.12.2026', ['day', 'month', 'year']],
      ['ko', '2026. 12. 23.', ['year', 'month', 'day']],
      ['sv', '2026-12-23', ['year', 'month', 'day']],
    ];

    scenario(
      'the same markup has the order and the separators of each language, rendering only for the prop',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        const inputs = mounted.parts('segment');
        for (const [locale, text, types] of ORDERS) {
          await mounted.setProps({ locale });
          expect(shown(mounted), locale).toBe(text);
          expect(
            mounted.state().segments.map((segment) => segment.type),
            locale,
          ).toEqual(types);
          expect(
            mounted.parts('segment').map((each) => each.dataset.type),
            locale,
          ).toEqual(types);
        }
        expect(mounted.parts('segment')).toEqual(inputs);
      },
      PHASE,
    );

    scenario(
      'names the parts and the months in the language',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { locale: 'de', defaultValue: DATE },
        });
        expect(mounted.parts('segment').map((each) => each.ariaLabel)).toEqual([
          'Tag',
          'Monat',
          'Jahr',
        ]);
        expect(place(mounted, 1).getAttribute('aria-valuetext')).toBe(
          '12 – Dezember',
        );
        // Japanese names a month by its number: it is read once.
        await mounted.setProps({ locale: 'ja' });
        expect(place(mounted, 1).getAttribute('aria-valuetext')).toBe('12月');
      },
      PHASE,
    );

    scenario(
      "follows the page's language, and a change of it, rendering nothing",
      async ({ mount }) => {
        const mounted = await mount({
          template: h('div', { lang: 'de', id: 'page' }, due()),
          props: { defaultValue: DATE },
        });
        await expect.poll(() => shown(mounted)).toBe('23.12.2026');
        const renders = mounted.renderCount();
        byId(mounted, 'page').lang = 'en-US';
        await expect.poll(() => shown(mounted)).toBe('12/23/2026');
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'is Gregorian in languages with another calendar, in their own digits, and reads digits of any script',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { locale: 'th-TH', defaultValue: DATE },
          events: EVENTS,
        });
        expect(shown(mounted)).toBe('23/12/2026');
        await mounted.setProps({ locale: 'fa-IR' });
        expect(texts(mounted)).toEqual(['۲۰۲۶', '۱۲', '۲۳']);
        expect(place(mounted, 0).getAttribute('aria-valuenow')).toBe('2026');
        place(mounted, 1).focus();
        // Latin digits first, then Persian ones.
        await keyboard.press('4');
        expect(texts(mounted)[1]).toBe('۰۴');
        expect(clipboard('paste', place(mounted, 1), '۲۰۲۷/۰۵/۰۶')).toEqual({
          isPrevented: true,
          text: '۲۰۲۷/۰۵/۰۶',
        });
        expect(changes(mounted)).toEqual(['2026-04-23', '2027-05-06']);
      },
      PHASE,
    );

    scenario(
      "keeps a date's order in a right-to-left page: left to right in Hebrew, right to left in Arabic",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h('div', { dir: 'rtl' }, due()),
          props: { locale: 'he', defaultValue: DATE },
        });
        const lefts = () =>
          mounted
            .parts('segment')
            .map((each) => Math.round(each.getBoundingClientRect().left));
        const ascending = (values: number[]) =>
          [...values].sort((a, b) => a - b);
        expect(mounted.part('wrapper').getAttribute('dir')).toBe('ltr');
        expect(shown(mounted)).toBe('23.12.2026');
        expect(lefts()).toEqual(ascending(lefts()));
        // Right is the segment on the right, in both.
        place(mounted, 1).focus();
        await keyboard.press('ArrowRight');
        expect(focused(mounted)).toBe(2);
        await mounted.setProps({ locale: 'ar-EG' });
        expect(mounted.part('wrapper').hasAttribute('dir')).toBe(false);
        expect(lefts()).toEqual(ascending(lefts()).reverse());
        place(mounted, 1).focus();
        await keyboard.press('ArrowRight');
        expect(focused(mounted)).toBe(0);
        // No direction marks end up in the text.
        expect(mounted.parts('separator')[0]!.textContent).toBe('/');
      },
      PHASE,
    );

    scenario(
      'a direction the consumer set stays, whatever the language',
      async ({ mount }) => {
        const mounted = await mount({
          template: due({ dir: 'rtl' }),
          props: { locale: 'he', defaultValue: DATE },
        });
        const wrapper = mounted.part('wrapper');
        expect(wrapper.dir).toBe('rtl');
        await mounted.setProps({ locale: 'en-US' });
        expect(wrapper.dir).toBe('rtl');
      },
      PHASE,
    );
  });

  group('typing', () => {
    scenario(
      'fills the segments, moves on when no more digits fit, and reports the date once, rendering nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: BASE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(focused(mounted)).toBe(0);
        await keyboard.press('1');
        expect(focused(mounted)).toBe(0);
        expect(texts(mounted)).toEqual(['1', '', '']);
        await keyboard.press('2');
        expect(focused(mounted)).toBe(1);
        await typeText(keyboard, '232');
        expect(focused(mounted)).toBe(2);
        expect(texts(mounted)).toEqual(['12', '23', '2']);
        expect(mounted.state()).toMatchObject({
          value: null,
          isPartial: false,
          segments: [
            { type: 'month', text: '12', isEmpty: false },
            { type: 'day', text: '23', isEmpty: false },
            { type: 'year', text: '2', isEmpty: false },
          ],
        });
        expect(changes(mounted)).toEqual([]);
        await typeText(keyboard, '026');
        expect(changes(mounted)).toEqual([DATE]);
        // It is the last one: focus stays.
        expect(focused(mounted)).toBe(2);
        expect(mounted.state().value).toBe(DATE);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'one digit is enough for a month from 2 and a day from 4; a zero first waits for the next',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: due(), props: BASE });
        place(mounted, 0).focus();
        await keyboard.press('4');
        expect(focused(mounted)).toBe(1);
        await keyboard.press('5');
        expect(focused(mounted)).toBe(2);
        expect(texts(mounted)).toEqual(['04', '05', '']);
        place(mounted, 0).focus();
        await keyboard.press('0');
        expect(focused(mounted)).toBe(0);
        expect(texts(mounted)[0]).toBe('0');
        await keyboard.press('6');
        expect(focused(mounted)).toBe(1);
        // 30 and 31 exist, though not in every month.
        await keyboard.press('3');
        expect(focused(mounted)).toBe(1);
        await keyboard.press('0');
        expect(focused(mounted)).toBe(2);
        expect(texts(mounted)).toEqual(['06', '30', '']);
      },
      PHASE,
    );

    scenario(
      'a digit that does not fit starts the segment over',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: due(), props: BASE });
        place(mounted, 0).focus();
        // 1, then 15 isn't a month: 5 is.
        await typeText(keyboard, '15');
        expect(texts(mounted)).toEqual(['05', '', '']);
        expect(focused(mounted)).toBe(1);
        await typeText(keyboard, '39');
        expect(texts(mounted)).toEqual(['05', '09', '']);
        expect(focused(mounted)).toBe(2);
      },
      PHASE,
    );

    scenario(
      'a digit over a whole segment replaces it, and the date never passes through null',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 1).focus();
        expect(isWholeSelected(place(mounted, 1))).toBe(true);
        await typeText(keyboard, '1');
        expect(texts(mounted)).toEqual(['12', '1', '2026']);
        expect(changes(mounted)).toEqual([]);
        await typeText(keyboard, '52027');
        expect(changes(mounted)).toEqual(['2026-12-15', '2027-12-15']);
        // The last segment has focus still, and starts over.
        await typeText(keyboard, '2028');
        expect(changes(mounted).at(-1)).toBe('2028-12-15');
      },
      PHASE,
    );

    scenario(
      'a separator finishes a segment and moves on, and one typed after focus moved is skipped',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: BASE,
          events: EVENTS,
        });
        place(mounted, 0).focus();
        // In an empty segment it does nothing.
        await keyboard.press('/');
        expect(focused(mounted)).toBe(0);
        await typeText(keyboard, '1/2-2026');
        expect(changes(mounted)).toEqual(['2026-01-02']);
        for (const text of ['12/25/2026', '3.4.2027', '11 30 2028']) {
          place(mounted, 0).focus();
          await typeText(keyboard, text);
        }
        expect(mounted.state().value).toBe('2028-11-30');
        expect(changes(mounted)).toEqual([
          '2026-01-02',
          '2026-12-02',
          '2026-12-25',
          '2026-03-25',
          '2026-03-04',
          '2027-03-04',
          '2027-11-04',
          '2027-11-30',
          '2028-11-30',
        ]);
      },
      PHASE,
    );

    scenario(
      'leaving a segment finishes it: one digit counts, a zero alone is nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 0).focus();
        await keyboard.press('1');
        await keyboard.tab();
        expect(texts(mounted)[0]).toBe('01');
        expect(changes(mounted)).toEqual(['2026-01-23']);
        await keyboard.press('0');
        await keyboard.press('ArrowLeft');
        expect(texts(mounted)[1]).toBe('');
        expect(changes(mounted)).toEqual(['2026-01-23', null]);
      },
      PHASE,
    );

    scenario(
      'a year of one or two digits becomes the nearest one on leaving',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, defaultValue: '2020-12-23' },
          events: EVENTS,
        });
        const year = new Date().getFullYear();
        // Ten years ahead and forty back: never as far as the other century.
        for (const wanted of [year + 10, year - 40]) {
          place(mounted, 2).focus();
          await typeText(keyboard, String(wanted % 100).padStart(2, '0'));
          expect(focused(mounted)).toBe(2);
          await keyboard.tab();
          expect(texts(mounted)[2]).toBe(String(wanted));
          expect(changes(mounted).at(-1)).toBe(`${wanted}-12-23`);
        }
        // Three digits, or four with zeros, are what they say.
        place(mounted, 2).focus();
        await typeText(keyboard, '202');
        await keyboard.tab();
        expect(texts(mounted)[2]).toBe('0202');
        place(mounted, 2).focus();
        await typeText(keyboard, '0026');
        expect(changes(mounted).at(-1)).toBe('0026-12-23');
      },
      PHASE,
    );

    scenario(
      'a full segment reports its date before focus leaves it',
      async ({ mount, keyboard }) => {
        const order: string[] = [];
        const mounted = await mount({
          template: due(),
          props: {
            ...BASE,
            defaultValue: DATE,
            onValueChange: (value: string | null) =>
              void order.push(String(value)),
          },
        });
        place(mounted, 0).focus();
        for (const type of ['focusout', 'focusin']) {
          mounted.container.addEventListener(type, (event) => {
            const { dataset } = event.target as HTMLElement;
            order.push(`${type} ${dataset.key}`);
          });
        }
        await typeText(keyboard, '11');
        expect(order).toEqual(['2026-11-23', 'focusout 0', 'focusin 1']);
        expect(shown(mounted)).toBe('11/23/2026');
      },
      PHASE,
    );

    scenario(
      'letters and signs change nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 0).focus();
        await typeText(keyboard, 'aP+');
        expect(shown(mounted)).toBe('12/23/2026');
        expect(focused(mounted)).toBe(0);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a day the month does not have waits, and becomes the last one when focus leaves',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: BASE,
          events: EVENTS,
        });
        place(mounted, 0).focus();
        await typeText(keyboard, '02312026');
        expect(shown(mounted)).toBe('02/31/2026');
        expect(changes(mounted)).toEqual([]);
        // Still in the field: the month may be next.
        await keyboard.press('ArrowLeft');
        await keyboard.press('ArrowLeft');
        expect(shown(mounted)).toBe('02/31/2026');
        byId(mounted, 'after').focus();
        expect(shown(mounted)).toBe('02/28/2026');
        expect(changes(mounted)).toEqual(['2026-02-28']);
      },
      PHASE,
    );

    scenario(
      'over a whole date such a day keeps the value until the date exists',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: '2026-01-31' },
          events: EVENTS,
        });
        place(mounted, 0).focus();
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('02/31/2026');
        expect(mounted.state().value).toBe('2026-01-31');
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('03/31/2026');
        expect(changes(mounted)).toEqual(['2026-03-31']);
      },
      PHASE,
    );
  });

  group('text the browser writes', () => {
    /** Text put in a segment, and an event that can't be cancelled. */
    const write = (input: HTMLInputElement, text: string, event: Event) => {
      input.value = text;
      input.dispatchEvent(event);
    };

    scenario(
      'is typed without key presses: `beforeinput` alone, and `input` alone',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: BASE,
          events: EVENTS,
        });
        place(mounted, 0).focus();
        const insert = (data: string) => {
          const event = new InputEvent('beforeinput', {
            bubbles: true,
            cancelable: true,
            inputType: 'insertText',
            data,
          });
          activeElement(mounted)!.dispatchEvent(event);
          return event.defaultPrevented;
        };
        // As a phone's keyboard, whose `keydown` names no key.
        expect(insert('1')).toBe(true);
        expect(insert('2')).toBe(true);
        expect(focused(mounted)).toBe(1);
        write(
          place(mounted, 1),
          '23',
          new InputEvent('input', { bubbles: true }),
        );
        expect(focused(mounted)).toBe(2);
        expect(texts(mounted)).toEqual(['12', '23', '']);
        // Several at once, as dictation has them.
        expect(insert('2026')).toBe(true);
        expect(changes(mounted)).toEqual([DATE]);
      },
      PHASE,
    );

    scenario(
      "an input method's digits count when its composition ends",
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        const month = place(mounted, 0);
        month.focus();
        month.dispatchEvent(
          new CompositionEvent('compositionstart', { bubbles: true }),
        );
        write(
          month,
          '１１',
          new InputEvent('input', {
            bubbles: true,
            isComposing: true,
            inputType: 'insertCompositionText',
            data: '１１',
          }),
        );
        expect(changes(mounted)).toEqual([]);
        month.dispatchEvent(
          new CompositionEvent('compositionend', {
            bubbles: true,
            data: '１１',
          }),
        );
        expect(month.value).toBe('11');
        expect(changes(mounted)).toEqual(['2026-11-23']);
        expect(focused(mounted)).toBe(1);
      },
      PHASE,
    );

    scenario(
      'other text is put back',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        const month = place(mounted, 0);
        month.focus();
        write(month, 'June', new InputEvent('input', { bubbles: true }));
        expect(month.value).toBe('12');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'Arrow Up and Down step a segment, round at its ends, and leave the others alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: '2026-12-31' },
          events: EVENTS,
        });
        const month = place(mounted, 0);
        month.focus();
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('01/31/2026');
        await keyboard.press('ArrowDown');
        expect(shown(mounted)).toBe('12/31/2026');
        expect(isWholeSelected(month)).toBe(true);
        place(mounted, 1).focus();
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('12/01/2026');
        place(mounted, 2).focus();
        await keyboard.press('ArrowDown');
        expect(changes(mounted)).toEqual([
          '2026-01-31',
          '2026-12-31',
          '2026-12-01',
          '2025-12-01',
        ]);
      },
      PHASE,
    );

    scenario(
      'Page Up and Down step 3 months, 7 days and 5 years',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: '2026-11-28' },
        });
        const after: string[] = [];
        for (const index of [0, 1, 2]) {
          place(mounted, index).focus();
          for (const key of ['PageUp', 'PageDown', 'PageDown']) {
            await keyboard.press(key);
            after.push(texts(mounted)[index]!);
          }
          await keyboard.press('PageUp');
        }
        expect(after).toEqual([
          ...['02', '11', '08'],
          // November has 30 days.
          ...['05', '28', '21'],
          ...['2031', '2026', '2021'],
        ]);
      },
      PHASE,
    );

    scenario(
      "Home and End go to a segment's ends, a day's by its month, and do nothing in the year",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: '2024-02-10' },
          events: EVENTS,
        });
        const day = place(mounted, 1);
        expect(day.getAttribute('aria-valuemax')).toBe('29');
        day.focus();
        await keyboard.press('End');
        expect(texts(mounted)[1]).toBe('29');
        await keyboard.press('Home');
        expect(texts(mounted)[1]).toBe('01');
        place(mounted, 0).focus();
        await keyboard.press('End');
        await keyboard.press('Home');
        place(mounted, 2).focus();
        await keyboard.press('Home');
        await keyboard.press('End');
        expect(changes(mounted)).toEqual([
          '2024-02-29',
          '2024-02-01',
          '2024-12-01',
          '2024-01-01',
        ]);
      },
      PHASE,
    );

    scenario(
      'an empty segment starts at today, within the limits',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, maxValue: '2010-05-20' },
          events: EVENTS,
        });
        for (const [index, key] of [
          'ArrowUp',
          'ArrowDown',
          'PageUp',
        ].entries()) {
          place(mounted, index).focus();
          await keyboard.press(key);
        }
        expect(shown(mounted)).toBe('05/20/2010');
        expect(changes(mounted)).toEqual(['2010-05-20']);
        await mounted.setProps({ maxValue: undefined });
        place(mounted, 2).focus();
        await keyboard.press('Delete');
        await keyboard.press('ArrowDown');
        expect(texts(mounted)[2]).toBe(String(new Date().getFullYear()));
      },
      PHASE,
    );

    scenario(
      'arrows step from the digits typed so far',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 1).focus();
        await keyboard.press('1');
        await keyboard.press('ArrowUp');
        expect(texts(mounted)[1]).toBe('02');
        expect(changes(mounted)).toEqual(['2026-12-02']);
      },
      PHASE,
    );

    scenario(
      'Arrow Left and Right move between the segments and stop at the ends; Tab stops at each',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, defaultValue: DATE },
        });
        byId(mounted, 'before').focus();
        const visited: number[] = [];
        const press = async (key: string) => {
          await keyboard.press(key);
          visited.push(focused(mounted));
        };
        await keyboard.tab();
        for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowRight']) {
          await press(key);
        }
        expect(isWholeSelected(place(mounted, 2))).toBe(true);
        for (const key of ['ArrowRight', 'ArrowLeft']) await press(key);
        expect(visited).toEqual([0, 1, 2, 2, 1]);
        await keyboard.tab();
        expect(focused(mounted)).toBe(2);
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        await keyboard.tab({ isBackward: true });
        expect(focused(mounted)).toBe(2);
        expect(isWholeSelected(place(mounted, 2))).toBe(true);
      },
      PHASE,
    );

    scenario(
      'Backspace takes the last digit, then empties the segment, then moves back, and null is reported once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 1).focus();
        await keyboard.press('Backspace');
        expect(texts(mounted)[1]).toBe('2');
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('Backspace');
        expect(texts(mounted)[1]).toBe('');
        expect(focused(mounted)).toBe(1);
        expect(changes(mounted)).toEqual([null]);
        expect(mounted.state()).toMatchObject({
          value: null,
          isPartial: true,
          problem: 'badInput',
          isInvalid: false,
        });
        await keyboard.press('Backspace');
        expect(focused(mounted)).toBe(0);
        await pressAll(keyboard, 'Backspace', 2);
        expect(texts(mounted)).toEqual(['', '', '2026']);
        // Filled again, it reports the date.
        await typeText(keyboard, '1224');
        expect(changes(mounted)).toEqual([null, '2026-12-24']);
      },
      PHASE,
    );

    scenario(
      'Backspace takes back a digit too many',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 2).focus();
        await keyboard.press('Backspace');
        expect(texts(mounted)[2]).toBe('202');
        await keyboard.press('8');
        expect(changes(mounted)).toEqual(['2028-12-23']);
      },
      PHASE,
    );

    scenario(
      'Delete empties the segment and stays',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 2).focus();
        await pressAll(keyboard, 'Delete', 2);
        expect(texts(mounted)).toEqual(['12', '23', '']);
        expect(focused(mounted)).toBe(2);
        expect(changes(mounted)).toEqual([null]);
      },
      PHASE,
    );

    scenario(
      'keys with Control or Alt are left to the page',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        const month = place(mounted, 0);
        month.focus();
        for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) {
          const event = new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            bubbles: true,
            cancelable: true,
            [modifier]: true,
          });
          month.dispatchEvent(event);
          expect(event.defaultPrevented, modifier).toBe(false);
        }
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('paste and copy', () => {
    scenario(
      "a paste fills the whole date from an ISO one or the page's format",
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: BASE,
          events: EVENTS,
        });
        const day = place(mounted, 1);
        day.focus();
        for (const [text, date] of [
          ['2026-12-23', '2026-12-23'],
          [' 2026-12-24T14:30 ', '2026-12-24'],
          ['12/25/2026', '2026-12-25'],
          ['1.2.2026', '2026-01-02'],
          ['3 - 4 - 2027', '2027-03-04'],
          // Year first, whatever the language.
          ['2028/05/06', '2028-05-06'],
        ] as const) {
          expect(clipboard('paste', day, text).isPrevented, text).toBe(true);
          expect(mounted.state().value, text).toBe(date);
        }
        expect(changes(mounted)).toHaveLength(6);
        expect(focused(mounted)).toBe(1);
        expect(isWholeSelected(day)).toBe(true);
      },
      PHASE,
    );

    scenario(
      'other text, and a date that does not exist, change nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        const month = place(mounted, 0);
        month.focus();
        for (const text of [
          'tomorrow',
          'Dec 23, 2026',
          '2026-02-31',
          '23/12/2026',
          '12:23:26',
          '12/23',
          '7',
        ]) {
          expect(clipboard('paste', month, text).isPrevented, text).toBe(true);
          expect(shown(mounted), text).toBe('12/23/2026');
        }
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      "a paste reads the language's order, and the words in it",
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { locale: 'bg' },
          events: EVENTS,
        });
        clipboard('paste', place(mounted, 0), '05.04.2026 г.');
        expect(changes(mounted)).toEqual(['2026-04-05']);
        expect(shown(mounted)).toBe('05.04.2026 г.');
      },
      PHASE,
    );

    scenario(
      'a copy takes the whole date as shown; half a date, and a part of a segment, are left to the browser',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        const month = place(mounted, 0);
        month.focus();
        const whole = { isPrevented: true, text: '12/23/2026' };
        const none = { isPrevented: false, text: '' };
        expect(clipboard('copy', month)).toEqual(whole);
        month.setSelectionRange(0, 1);
        expect(clipboard('copy', month)).toEqual(none);
        month.select();
        // A cut copies the same and empties its segment.
        expect(clipboard('cut', month)).toEqual(whole);
        expect(texts(mounted)).toEqual(['', '23', '2026']);
        expect(changes(mounted)).toEqual([null]);
        await keyboard.press('ArrowRight');
        expect(clipboard('copy', place(mounted, 1))).toEqual(none);
      },
      PHASE,
    );
  });

  group('pointer', () => {
    scenario(
      'a press on a segment focuses it with its text selected',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        for (const index of [1, 2]) {
          const segment = place(mounted, index);
          await pointer.click(segment);
          expect(focused(mounted)).toBe(index);
          await expect.poll(() => isWholeSelected(segment)).toBe(true);
        }
      },
      PHASE,
    );

    scenario(
      'a press between segments, or beside them, focuses the nearest one',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        const wrapper = mounted.part('wrapper');
        await pointer.click(mounted.parts('separator')[1]!);
        expect([1, 2]).toContain(focused(mounted));
        // The wrapper's middle is past the last segment.
        const middle =
          wrapper.getBoundingClientRect().left + wrapper.offsetWidth / 2;
        expect(place(mounted, 2).getBoundingClientRect().right).toBeLessThan(
          middle,
        );
        place(mounted, 0).focus();
        await pointer.click(wrapper);
        expect(focused(mounted)).toBe(2);
      },
      PHASE,
    );

    for (const tag of ['span', 'label'] as const) {
      scenario(
        `a press on a <${tag}> label focuses the first empty segment, else the first`,
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: due({ label: tag }),
            props: { ...BASE, defaultValue: DATE, labelElementType: tag },
          });
          const label = mounted.part('label');
          await pointer.click(label);
          expect(focused(mounted)).toBe(0);
          await keyboard.press('ArrowRight');
          await keyboard.press('Delete');
          activeElement(mounted)!.blur();
          await pointer.click(label);
          expect(focused(mounted)).toBe(1);
        },
        PHASE,
      );
    }

    scenario(
      'a tap works as a press does',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        await touch.tap(place(mounted, 1));
        await expect.poll(() => focused(mounted)).toBe(1);
        await touch.tap(mounted.part('wrapper'));
        await expect.poll(() => focused(mounted)).toBe(2);
        await touch.tap(mounted.part('label'));
        await expect.poll(() => focused(mounted)).toBe(0);
      },
      TOUCH,
    );
  });

  group('a value from outside', () => {
    scenario(
      'one its owner takes shows as typed; another one replaces what is typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: DATE },
          events: EVENTS,
        });
        place(mounted, 1).focus();
        await keyboard.press('ArrowUp');
        expect(changes(mounted)).toEqual(['2026-12-24']);
        await mounted.setProps({ value: '2026-12-24' });
        expect(shown(mounted)).toBe('12/24/2026');
        await keyboard.press('1');
        expect(shown(mounted)).toBe('12/1/2026');
        await mounted.setProps({ value: '2027-05-06' });
        expect(shown(mounted)).toBe('05/06/2027');
        expect(focused(mounted)).toBe(1);
        // The digit typed before is gone with it.
        await keyboard.press('2');
        expect(shown(mounted)).toBe('05/2/2027');
        await mounted.setProps({ value: null });
        expect(texts(mounted)).toEqual(['', '', '']);
      },
      PHASE,
    );

    scenario(
      'one that comes late leaves the text, the next digits and focus as they are',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: DATE },
          events: EVENTS,
        });
        place(mounted, 1).focus();
        await typeText(keyboard, '2420');
        expect(changes(mounted)).toEqual(['2026-12-24']);
        expect(shown(mounted)).toBe('12/24/20');
        expect(mounted.state().value).toBe(DATE);
        await pause(300);
        expect(shown(mounted)).toBe('12/24/20');
        await mounted.setProps({ value: '2026-12-24' });
        expect(shown(mounted)).toBe('12/24/20');
        expect(focused(mounted)).toBe(2);
        await typeText(keyboard, '27');
        expect(changes(mounted)).toEqual(['2026-12-24', '2027-12-24']);
      },
      PHASE,
    );

    scenario(
      'answers that come in order, each after the next change was asked for, keep what is typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: DATE },
          events: EVENTS,
        });
        place(mounted, 0).focus();
        // The month and the day are asked for, and the year is on its way.
        await typeText(keyboard, '11201');
        const asked = ['2026-11-23', '2026-11-20'];
        expect(changes(mounted)).toEqual(asked);
        for (const value of asked) {
          await pause(100);
          await mounted.setProps({ value });
          expect(shown(mounted), value).toBe('11/20/1');
        }
        await typeText(keyboard, '999');
        expect(changes(mounted)).toEqual([...asked, '1999-11-20']);
      },
      PHASE,
    );

    scenario(
      'an answer with another date leaves what was typed since, and a date of its owner does not',
      async ({ mount, keyboard }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: due(),
            props: { ...BASE, value: DATE },
            events: EVENTS,
          });
          place(mounted, 0).focus();
          await typeText(keyboard, '112420');
          expect(changes(mounted)).toEqual(['2026-11-23', '2026-11-24']);
          await mounted.setProps({ value: '2026-11-23' });
          expect(shown(mounted)).toBe('11/24/20');
          // Its owner lets no day pass 20.
          await mounted.setProps({ value: '2026-11-20' });
          expect(shown(mounted)).toBe('11/20/20');
          expect(focused(mounted)).toBe(2);
          await typeText(keyboard, '2');
          expect(shown(mounted)).toBe('11/20/202');
          // Nothing waits for an answer.
          await mounted.setProps({ value: '2027-01-02' });
          expect(shown(mounted)).toBe('01/02/2027');
        });
      },
      ANSWERED,
    );

    scenario(
      'one that comes after focus moved on never pulls it back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, value: DATE },
        });
        place(mounted, 2).focus();
        await keyboard.press('ArrowUp');
        await keyboard.tab();
        expect(shown(mounted)).toBe('12/23/2027');
        await pause(300);
        await mounted.setProps({ value: '2027-12-23' });
        expect(shown(mounted)).toBe('12/23/2027');
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );

    scenario(
      'one its owner refuses goes back after a moment',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: DATE },
          events: EVENTS,
        });
        place(mounted, 0).focus();
        await keyboard.press('ArrowDown');
        expect(changes(mounted)).toEqual(['2026-11-23']);
        await expect
          .poll(() => shown(mounted), { timeout: 3000 })
          .toBe('12/23/2026');
        expect(focused(mounted)).toBe(0);
        // An emptied segment is refused the same way.
        await keyboard.press('Delete');
        expect(texts(mounted)[0]).toBe('');
        await expect
          .poll(() => shown(mounted), { timeout: 3000 })
          .toBe('12/23/2026');
      },
      PHASE,
    );

    scenario(
      'going back waits while digits are typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: DATE },
        });
        place(mounted, 0).focus();
        await typeText(keyboard, '111');
        await pause(1500);
        expect(shown(mounted)).toBe('11/1/2026');
        await keyboard.press('5');
        expect(shown(mounted)).toBe('11/15/2026');
        await expect
          .poll(() => shown(mounted), { timeout: 3000 })
          .toBe('12/23/2026');
      },
      PHASE,
    );

    scenario(
      'a cancelled change goes back at once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: {
            ...BASE,
            defaultValue: DATE,
            onValueChange: (_value, details) => details.cancel(),
          },
        });
        place(mounted, 0).focus();
        await keyboard.press('ArrowDown');
        expect(shown(mounted)).toBe('12/23/2026');
        expect(mounted.state().value).toBe(DATE);
      },
      PHASE,
    );

    scenario(
      'text that is not a date counts as none',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, value: '2026-02-31' },
        });
        expect(texts(mounted)).toEqual(['', '', '']);
        expect(mounted.state().value).toBe(null);
      },
      PHASE,
    );

    scenario(
      'each change says why it happened',
      async ({ mount, keyboard }) => {
        const reasons: string[] = [];
        const mounted = await mount({
          template: between(due()),
          props: {
            ...BASE,
            defaultValue: '2026-12-31',
            onValueChange: (value: string | null, { reason }: DateChange) =>
              void reasons.push(`${value} ${reason}`),
          },
        });
        place(mounted, 1).focus();
        await typeText(keyboard, '30');
        await keyboard.press('ArrowUp');
        await keyboard.press('Delete');
        await typeText(keyboard, '2027');
        place(mounted, 1).focus();
        await keyboard.press('3');
        await keyboard.tab();
        clipboard('paste', place(mounted, 2), '2026-05-05');
        expect(reasons).toEqual([
          '2026-12-30 input',
          '2027-12-30 step',
          'null input',
          '2027-12-30 input',
          '2027-12-03 commit',
          '2026-05-05 input',
        ]);
      },
      PHASE,
    );
  });

  group('limits', () => {
    scenario(
      'a date outside them, or unavailable, is kept and invalid',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due({ hasMessages: true }),
          props: {
            ...BASE,
            defaultValue: '2026-12-23',
            minValue: '2026-12-10',
            maxValue: '2026-12-28',
            unavailableDates: ['2026-12-25', { weekdays: [0] }],
          },
          events: EVENTS,
        });
        const day = place(mounted, 1);
        day.focus();
        const seen: unknown[] = [];
        for (const text of ['24', '25', '27', '29', '09']) {
          day.focus();
          await typeText(keyboard, text);
          const { value, problem, isInvalid } = mounted.state();
          expect(value).toBe(`2026-12-${text}`);
          expect(mounted.part('root').hasAttribute('data-invalid')).toBe(
            isInvalid,
          );
          expect(day.getAttribute('aria-invalid')).toBe(
            isInvalid ? 'true' : null,
          );
          expect(mounted.part('error').hidden).toBe(!isInvalid);
          seen.push([text, problem, isInvalid]);
        }
        expect(seen).toEqual([
          ['24', null, false],
          ['25', 'unavailable', true],
          ['27', 'unavailable', true],
          ['29', 'rangeOverflow', true],
          ['09', 'rangeUnderflow', true],
        ]);
        // The consumer's word wins.
        await mounted.setProps({ isInvalid: false });
        expect(mounted.state().isInvalid).toBe(false);
        await mounted.setProps({
          isInvalid: undefined,
          minValue: undefined,
          unavailableDates: (date: string) => date.endsWith('09'),
        });
        expect(mounted.state().problem).toBe('unavailable');
      },
      PHASE,
    );
  });

  group('states', () => {
    const PARTS = ['root', 'wrapper', 'label', 'segment', 'separator'];
    const has = (mounted: MountedField, attribute: string) =>
      PARTS.filter((part) =>
        mounted.parts(part).every((each) => each.hasAttribute(attribute)),
      );

    scenario(
      'a disabled one takes no focus, no press and no hover, and submits nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: due(),
          props: {
            ...BASE,
            defaultValue: DATE,
            isDisabled: true,
            name: 'due',
          },
        });
        expect(has(mounted, 'data-disabled')).toEqual(PARTS);
        for (const segment of mounted.parts('segment')) {
          expect((segment as HTMLInputElement).disabled).toBe(true);
        }
        expect((mounted.part('hiddenInput') as HTMLInputElement).disabled).toBe(
          true,
        );
        await pointer.click(mounted.part('wrapper'));
        await pointer.click(mounted.part('label'));
        expect(focused(mounted)).toBe(-1);
        expect(has(mounted, 'data-hovered')).toEqual([]);
        expect(mounted.state().isDisabled).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a read-only one takes focus, moves and copies, and changes nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE, isReadOnly: true },
          events: EVENTS,
        });
        expect(has(mounted, 'data-readonly')).toEqual(PARTS);
        const month = place(mounted, 0);
        expect(month.readOnly).toBe(true);
        month.focus();
        for (const key of ['1', 'ArrowUp', 'End', 'Backspace', 'Delete']) {
          await keyboard.press(key);
        }
        clipboard('paste', month, '2027-01-01');
        expect(clipboard('cut', month).text).toBe('12/23/2026');
        expect(shown(mounted)).toBe('12/23/2026');
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('ArrowRight');
        expect(focused(mounted)).toBe(1);
        expect(mounted.state().isReadOnly).toBe(true);
      },
      PHASE,
    );

    scenario(
      'required, invalid and partial show on every part',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, isRequired: true, isInvalid: true },
        });
        expect(has(mounted, 'data-required')).toEqual(PARTS);
        expect(has(mounted, 'data-invalid')).toEqual(PARTS);
        expect(has(mounted, 'data-partial')).toEqual([]);
        for (const segment of mounted.parts('segment')) {
          expect((segment as HTMLInputElement).required).toBe(true);
        }
        place(mounted, 0).focus();
        await keyboard.press('5');
        expect(has(mounted, 'data-partial')).toEqual(PARTS);
        expect(mounted.state()).toMatchObject({
          isRequired: true,
          isInvalid: true,
          isPartial: true,
        });
      },
      PHASE,
    );

    scenario(
      'hover and focus show on the field, and on the one segment, rendering nothing',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, defaultValue: DATE },
        });
        const renders = mounted.renderCount();
        const FIELD = ['root', 'wrapper', 'label'];
        const segmentsWith = (attribute: string) =>
          mounted
            .parts('segment')
            .flatMap((each, index) =>
              each.hasAttribute(attribute) ? [index] : [],
            );
        await pointer.move(place(mounted, 1));
        expect(has(mounted, 'data-hovered')).toEqual(FIELD);
        expect(segmentsWith('data-hovered')).toEqual([1]);
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(has(mounted, 'data-focused')).toEqual(FIELD);
        expect(has(mounted, 'data-focus-visible')).toEqual(FIELD);
        expect(segmentsWith('data-focused')).toEqual([0]);
        expect(segmentsWith('data-focus-visible')).toEqual([0]);
        expect(mounted.state().isFocusWithin).toBe(true);
        await keyboard.press('ArrowRight');
        expect(segmentsWith('data-focused')).toEqual([1]);
        byId(mounted, 'after').focus();
        expect(has(mounted, 'data-focused')).toEqual([]);
        expect(segmentsWith('data-focused')).toEqual([]);
        expect(mounted.state().isFocusWithin).toBe(false);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('native forms', () => {
    const formOf = (mounted: MountedField) =>
      mounted.container.querySelector('form')!;
    const submitted = (mounted: MountedField) => {
      const sent: unknown[] = [];
      formOf(mounted).addEventListener('submit', (event) => {
        event.preventDefault();
        sent.push(new FormData(event.target as HTMLFormElement).get('due'));
      });
      return sent;
    };

    scenario(
      'submits the date under the name; Enter takes what is typed first',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...BASE, defaultValue: '2026-01-31', name: 'due' },
          events: EVENTS,
        });
        const sent = submitted(mounted);
        const data = () => [...new FormData(formOf(mounted))];
        expect(data()).toEqual([['due', '2026-01-31']]);
        place(mounted, 1).focus();
        await keyboard.press('Enter');
        await keyboard.press('3');
        await keyboard.press('Enter');
        // February 31 becomes the last day.
        await typeText(keyboard, '31');
        place(mounted, 0).focus();
        await keyboard.press('2');
        await keyboard.press('Enter');
        expect(sent).toEqual(['2026-01-31', '2026-01-03', '2026-02-28']);
        expect(shown(mounted)).toBe('02/28/2026');
        await keyboard.press('Delete');
        expect(data()).toEqual([['due', '']]);
      },
      PHASE,
    );

    scenario(
      'the form keeps the changed value when the app renders again with the same props',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...BASE, defaultValue: '2026-01-31', name: 'due' },
        });
        const sent = () => new FormData(formOf(mounted)).get('due');
        place(mounted, 1).focus();
        await typeText(keyboard, '15');
        expect(sent()).toBe('2026-01-15');
        await mounted.setProps({});
        expect(sent()).toBe('2026-01-15');
      },
      PHASE,
    );

    scenario(
      'a press on the submit button, or code that submits, takes what is typed first',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...BASE, defaultValue: '2026-01-31', name: 'due' },
        });
        const sent = submitted(mounted);
        place(mounted, 0).focus();
        await keyboard.press('ArrowUp');
        expect(shown(mounted)).toBe('02/31/2026');
        await pointer.click(byId(mounted, 'send'));
        expect(sent).toEqual(['2026-02-28']);
        place(mounted, 1).focus();
        await keyboard.press('1');
        formOf(mounted).requestSubmit();
        expect(sent).toEqual(['2026-02-28', '2026-02-01']);
        expect(shown(mounted)).toBe('02/01/2026');
      },
      PHASE,
    );

    scenario(
      'Enter submits a form without a submit button, as a native date does',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(due(), false),
          props: { ...BASE, defaultValue: DATE, name: 'due' },
        });
        const sent = submitted(mounted);
        place(mounted, 0).focus();
        await keyboard.press('Enter');
        expect(sent).toEqual([DATE]);
      },
      PHASE,
    );

    scenario(
      'Enter leaves such a form alone when another text field is in it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h(
            'form',
            {},
            h('input', { name: 'title', 'aria-label': 'Title' }),
            due(),
          ),
          props: { ...BASE, defaultValue: DATE, name: 'due' },
        });
        const sent = submitted(mounted);
        place(mounted, 0).focus();
        await keyboard.press('Enter');
        expect(sent).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a reset puts the default back, and empties half a date',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: { ...BASE, defaultValue: DATE },
          events: EVENTS,
        });
        place(mounted, 0).focus();
        await typeText(keyboard, '515');
        await pointer.click(byId(mounted, 'reset'));
        await expect.poll(() => shown(mounted)).toBe('12/23/2026');
        expect(changes(mounted).at(-1)).toBe(DATE);
        await pause(50);
        expect(shown(mounted)).toBe('12/23/2026');
      },
      PHASE,
    );

    scenario(
      'a reset empties half a date',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(due()),
          props: BASE,
          events: EVENTS,
        });
        place(mounted, 0).focus();
        await typeText(keyboard, '515');
        await pointer.click(byId(mounted, 'reset'));
        await expect.poll(() => texts(mounted)).toEqual(['', '', '']);
        expect(mounted.state().isPartial).toBe(false);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('render counts', () => {
    scenario(
      'typing, stepping, pasting and clearing render nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: due(),
          props: BASE,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        place(mounted, 0).focus();
        await typeText(keyboard, '12232026');
        await keyboard.press('ArrowUp');
        clipboard('paste', place(mounted, 2), '2028-01-02');
        await keyboard.press('Delete');
        expect(changes(mounted)).toEqual([
          DATE,
          '2027-12-23',
          '2028-01-02',
          null,
        ]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('announcements', () => {
    /**
     * Off Apple's devices only a month's name is said, since NVDA reads the
     * numbers itself, typed ones too: it would say each of them twice.
     */
    const isApple = () => /^(Mac|iPhone|iPad)/i.test(navigator.platform);

    scenario(
      'a step says the new month with its name; a digit is said only where the reader reads it wrong, and never as a month',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        place(mounted, 0).focus();
        const heard = await listen();
        await keyboard.press('ArrowDown');
        const step = 'assertive: 11 – November';
        await expect.poll(heard).toEqual([step]);
        await keyboard.press('1');
        await settle();
        const typed = isApple() ? [step, 'assertive: 1'] : [step];
        expect(await heard()).toEqual(typed);
        await keyboard.press('Delete');
        await expect.poll(heard).toEqual([...typed, 'assertive: Empty']);
      },
      PHASE,
    );

    scenario(
      'a step of the day is said only where the reader does not read it',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        place(mounted, 1).focus();
        const heard = await listen();
        await keyboard.press('ArrowUp');
        await settle();
        expect(await heard()).toEqual(isApple() ? ['assertive: 24'] : []);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the group and each segment with its value',
      async ({ mount, spoken }) => {
        await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE },
        });
        const phrases = await spoken();
        expect(phrases).toContain('group, Due date');
        expect(phrases).toContain(
          'spinbutton, month, max value 12, min value 1, current value 12 – December',
        );
        expect(phrases).toContain(
          'spinbutton, day, max value 31, min value 1, current value 23',
        );
        expect(phrases).toContain(
          'spinbutton, year, max value 9999, min value 1, current value 2026',
        );
        // The separators are for the eye.
        expect(phrases).not.toContain('/');
      },
      PHASE,
    );

    scenario(
      'reads an empty segment as empty',
      async ({ mount, spoken }) => {
        await mount({ template: due(), props: BASE });
        expect(await spoken()).toContain(
          'spinbutton, day, max value 31, min value 1, current value Empty',
        );
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    const listed = () =>
      createAgent()
        .snapshot()
        .filter(({ component }) => component === 'date-input');

    scenario(
      'lists the field with its value, and sets and clears it for an agent, rendering nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: due(),
          props: { ...BASE, defaultValue: DATE, maxValue: '2027-12-31' },
          events: EVENTS,
        });
        const [entry, ...others] = listed();
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'date-input',
          label: 'Due date',
          value: DATE,
          actions: ['setValue', 'clear'],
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
        expect(await act('setValue', '2026-02-31')).toBe(false);
        // Kept and invalid, as one a person types.
        expect(await act('setValue', '2028-01-01')).toBe(true);
        expect(mounted.state().problem).toBe('rangeOverflow');
        expect(await act('clear')).toBe(true);
        expect(texts(mounted)).toEqual(['', '', '']);
        expect(changes(mounted)).toEqual(['2026-12-24', '2028-01-01', null]);
        expect(mounted.renderCount()).toBe(renders);
        await mounted.setProps({ isReadOnly: true });
        expect(await act('setValue', '2026-12-24')).toBe(false);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    const NEEDS = { ...PHASE, needs: ['screenReader'] } as const;

    scenario(
      'Tab reads the segment in its field, and the next one without the field again',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, defaultValue: DATE },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        const entered = await screenReader.spoken();
        expect.soft(entered).toMatch(/Due date/);
        expect.soft(entered).toMatch(/month/);
        expect.soft(entered).toMatch(/12/);
        await screenReader.press('Tab');
        const next = await screenReader.spoken();
        expect.soft(next).toMatch(/day/);
        expect.soft(next).toMatch(/23/);
        expect.soft(next).not.toMatch(/Due date/);
      },
      NEEDS,
    );

    scenario(
      'an arrow reads the new month by its name',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, defaultValue: DATE },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.spoken();
        await screenReader.press('ArrowDown');
        expect.soft(await screenReader.spoken()).toMatch(/11 – November/);
        expect(mounted.state().value).toBe('2026-11-23');
      },
      NEEDS,
    );

    scenario(
      'a digit typed over a number is read, and not only the one that went',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(due()),
          props: { ...BASE, defaultValue: DATE },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.spoken();
        // VoiceOver alone would say "2" here.
        await screenReader.type('1');
        const heard = await screenReader.spoken();
        expect.soft(heard).toMatch(/(^|\D)1(\D|$)/);
        expect.soft(heard).not.toMatch(/January/);
        expect(shown(mounted)).toBe('1/23/2026');
      },
      NEEDS,
    );

    scenario(
      'digits typed into an empty date are read, and focus moves on',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: between(due()),
          props: BASE,
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(/month/);
        await screenReader.type('12');
        const heard = await screenReader.spoken();
        expect.soft(heard).toMatch(/1/);
        expect.soft(heard).not.toMatch(/January/);
        // VoiceOver often reads the number typed last instead of the name.
        if (screenReader.name === 'nvda') expect.soft(heard).toMatch(/day/);
        expect(focused(mounted)).toBe(1);
      },
      NEEDS,
    );
  });
});

/**
 * DateField in UniAria's Form: the form holds the date under the field's
 * name and says what is wrong with it, in the words of
 * `validationMessages`, the browser's, or English.
 */
export const dateFieldFormConformance = defineConformance<FormProps, FormState>(
  'form',
  ({ scenario, group }) => {
    group('date field', () => {
      const FIELD_WITH_ERROR = h(
        'div',
        { part: 'root' },
        h('span', { part: 'label' }, 'Due date'),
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
      const invoice = (props: Readonly<Record<string, unknown>> = {}) =>
        h(
          'form',
          { part: 'root', 'aria-label': 'Invoice' },
          nested(
            COMPONENT,
            { ...BASE, name: 'due', ...props },
            FIELD_WITH_ERROR,
          ),
          h('button', { type: 'submit', id: 'submit' }, 'Save'),
          h('input', { id: 'after', 'aria-label': 'After' }),
        );
      const message = (mounted: Mounted<FormProps, FormState>) =>
        mounted.container.querySelector<HTMLElement>(
          partSelector(COMPONENT, 'errorText'),
        )!.textContent;
      const values = (mounted: Mounted<FormProps, FormState>) =>
        [0, 1, 2].map((index) => place(mounted, index).value);

      scenario(
        'the form holds the date under the name, and resets it, half a date too',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: invoice(),
            props: { defaultValues: { due: DATE } },
          });
          expect(values(mounted)).toEqual(['12', '23', '2026']);
          place(mounted, 1).focus();
          await typeText(keyboard, '24');
          expect(mounted.state().values).toEqual({ due: '2026-12-24' });
          await keyboard.press('Delete');
          expect(mounted.state().values).toEqual({ due: null });
          await mounted.call('reset');
          await expect
            .poll(() => values(mounted))
            .toEqual(['12', '23', '2026']);
          expect(mounted.state().values).toEqual({ due: DATE });
          await pause(50);
          expect(values(mounted)).toEqual(['12', '23', '2026']);
        },
        PHASE,
      );

      scenario(
        'half a date fails the submit, and focus goes to its first empty segment',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: invoice({ isRequired: true }),
            // Else the browser would send the form.
            props: { handleSubmit: () => undefined },
            events: ['submitted', 'submitFailed'],
          });
          const submit = byId(mounted, 'submit');
          await pointer.click(submit);
          await expect
            .poll(() => mounted.eventNames())
            .toEqual(['submitFailed']);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(place(mounted, 0));
          // The browser's own words for a missing value.
          expect(message(mounted)).not.toBe('');
          expect(message(mounted)).not.toBe('Enter a valid date');
          await keyboard.press('5');
          await pointer.click(submit);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(place(mounted, 1));
          expect(message(mounted)).toBe('Enter a valid date');
          await typeText(keyboard, '62026');
          await pointer.click(submit);
          await expect
            .poll(() => mounted.eventNames().at(-1))
            .toBe('submitted');
          expect(mounted.state().values).toEqual({ due: '2026-05-06' });
        },
        PHASE,
      );

      scenario(
        'checks the limits when focus leaves the field, not a segment, and names them',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: invoice({
              minValue: '2026-12-10',
              maxValue: '2026-12-28',
              unavailableDates: ['2026-12-25'],
            }),
            props: { defaultValues: { due: DATE } },
          });
          const day = place(mounted, 1);
          const leaveWith = async (text: string) => {
            day.focus();
            await typeText(keyboard, text);
            // Focus moved on to the year: still in the field.
            byId(mounted, 'after').focus();
            await expect
              .poll(() => mounted.state().fields.due?.status)
              .not.toBe('unvalidated');
            return message(mounted);
          };
          day.focus();
          await typeText(keyboard, '09');
          expect(day.hasAttribute('aria-invalid')).toBe(false);
          byId(mounted, 'after').focus();
          await expect.poll(() => day.ariaInvalid).toBe('true');
          expect(message(mounted)).toMatch(/2026/);
          expect(await leaveWith('25')).toBe("This date isn't available");
          expect(await leaveWith('29')).toMatch(/2026/);
          expect(await leaveWith('24')).toBe('');
          expect(day.hasAttribute('aria-invalid')).toBe(false);
        },
        PHASE,
      );

      scenario(
        'takes its messages from `validationMessages`',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: invoice({ unavailableDates: [DATE] }),
            props: {
              defaultValues: { due: DATE },
              validationMessages: {
                unavailable: 'Taken',
              } as FormProps['validationMessages'],
            },
          });
          await pointer.click(byId(mounted, 'submit'));
          await expect.poll(() => message(mounted)).toBe('Taken');
        },
        PHASE,
      );
    });
  },
);
