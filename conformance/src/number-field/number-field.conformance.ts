/**
 * NumberField conformance, from the spec approved by @tenphi on 2026-10-17
 * (`packages/core/src/components/number-field/spec.md`): a text input with a
 * role description, parsing and formatting for the locale, typing checked
 * edit by edit, commits (clamp, snap, round), stepping by keys, the buttons
 * held and the wheel, controlled values, forms, announcements, public state
 * and spoken output. Field's own linking is Field's suite. Everything here is
 * phase 4, but the scrub area, added on 2026-12-08 (owner, #362), and the
 * public state that reports it, at phase 28.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { Mounted, TemplateElement, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import type {
  NumberFieldProps,
  NumberFieldState,
  ValueChangeDetails,
} from './types';

type MountedField = Mounted<NumberFieldProps, NumberFieldState>;

const PHASE = { phase: 4 } as const;
/** A form's reset while a change waits for its owner's answer (#716). */
const LATE_RESET = { phase: 81 } as const;
/** A submit by code sends what is still being typed (#603). */
const SUBMITTED = { phase: 68 } as const;
const TOUCH = { phase: 4, needs: ['touch'] } as const;
/** The scrub area (owner, 2026-12-08, #362). */
const SCRUB = { phase: 28 } as const;
const SCRUB_TOUCH = { phase: 28, needs: ['touch'] } as const;

const FIELD_PARTS = [
  'root',
  'wrapper',
  'label',
  'input',
  'description',
  'error',
];

const EVENTS = ['valueChange', 'focusChange'];

interface QuantityOptions {
  /** The label's text; `null` renders no label part. */
  readonly label?: string | null;
  /** The root's language, which the field formats for. */
  readonly lang?: string;
  /** More markup inside the wrapper, before the input. */
  readonly inWrapper?: readonly TemplateNode[];
  readonly error?: string;
}

/**
 * A root around a label, a wrapper with the input and both buttons, the
 * hidden input, a description and an error, in English unless `lang` says
 * otherwise.
 */
function quantity({
  label = 'Quantity',
  lang = 'en-US',
  inWrapper = [],
  error = 'Order at most 10',
}: QuantityOptions = {}): TemplateElement {
  return h(
    'div',
    { part: 'root', lang },
    ...(label === null ? [] : [h('label', { part: 'label' }, label)]),
    h(
      'div',
      { part: 'wrapper' },
      ...inWrapper,
      h('input', { part: 'input' }),
      h('button', { part: 'decrement' }, '−'),
      h('button', { part: 'increment' }, '+'),
    ),
    h('input', { part: 'hiddenInput', name: 'quantity' }),
    h('p', { part: 'description' }, 'How many to order'),
    h('p', { part: 'error' }, error),
  );
}

/** A label and the input, as the spec's spoken-output table has it. */
function bare({
  label = 'Quantity',
  lang = 'en-US',
  error,
  withButtons = false,
}: {
  label?: string;
  lang?: string;
  error?: string;
  withButtons?: boolean;
} = {}): TemplateElement {
  return h(
    'div',
    { part: 'root', lang },
    h('label', { part: 'label' }, label),
    h('input', { part: 'input' }),
    ...(withButtons
      ? [
          h('button', { part: 'decrement' }, '−'),
          h('button', { part: 'increment' }, '+'),
        ]
      : []),
    ...(error === undefined ? [] : [h('p', { part: 'error' }, error)]),
  );
}

/** Types `text` into the focused element, one key press per character. */
async function typeText(
  keyboard: { press(key: string): Promise<void> },
  text: string,
): Promise<void> {
  for (const character of text) await keyboard.press(character);
}

/** Focuses the input with all its text selected, so typing replaces it. */
function selectAll(mounted: MountedField): HTMLInputElement {
  const input = inputOf(mounted);
  input.focus();
  input.select();
  return input;
}

function inputOf(mounted: MountedField): HTMLInputElement {
  return mounted.part('input') as HTMLInputElement;
}

function hiddenOf(mounted: MountedField): HTMLInputElement {
  return mounted.part('hiddenInput') as HTMLInputElement;
}

/** The `valueChange` details so far, in order. */
function changes(mounted: MountedField): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'valueChange')
    .map((event) => event.detail);
}

/** A state attribute is on every field part, or on none. */
function expectOnEveryPart(
  mounted: MountedField,
  attribute: string,
  present: boolean,
): void {
  for (const name of FIELD_PARTS) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(present);
  }
}

/**
 * Pastes `text` over the input's selection. Not every engine lets a test
 * write the real clipboard, so the event is synthetic; the field handles the
 * paste itself, as in React Aria. Firefox empties the data a synthetic
 * `ClipboardEvent` is constructed with, so it goes on the event itself.
 */
function paste(input: HTMLInputElement, text: string): ClipboardEvent {
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  const event = new ClipboardEvent('paste', {
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, 'clipboardData', { value: clipboardData });
  input.dispatchEvent(event);
  return event;
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A form around the field, with a submit and a reset button. */
function inForm(field: TemplateElement): TemplateElement {
  return h(
    'form',
    null,
    field,
    h('button', { type: 'submit' }, 'Order'),
    h('button', { type: 'reset' }, 'Reset'),
  );
}

function formOf(mounted: MountedField): HTMLFormElement {
  return mounted.container.querySelector('form')!;
}

/** Records whether the page saw a key or wheel event already handled. */
function defaultPrevented(type: 'keydown' | 'wheel'): () => boolean[] {
  const seen: boolean[] = [];
  const listener = (event: Event) => seen.push(event.defaultPrevented);
  document.addEventListener(type, listener);
  return () => {
    document.removeEventListener(type, listener);
    return seen;
  };
}

/*
 * The scrub area (spec, Scrubbing; owner, 2026-12-08, #362).
 */

/** Where a scrub's pointer goes, as offsets from the scrub area's centre. */
const SCRUB_MARKS = {
  r1: [1, 0],
  r4: [4, 0],
  r5: [5, 0],
  r6: [6, 0],
  r7: [7, 0],
  r8: [8, 0],
  r10: [10, 0],
  r20: [20, 0],
  l20: [-20, 0],
  u20: [0, -20],
  d20: [0, 20],
} as const satisfies Record<string, readonly [number, number]>;

type ScrubMark = keyof typeof SCRUB_MARKS;

/** The scrub area's centre, where a press on it lands. */
const AREA_CENTRE = { x: 120, y: 210 } as const;

/**
 * Fixed places for the scrub area's scenarios: the area 40 × 20 px with its
 * centre at (120, 210), wherever its label is; marks 2 × 2 px that take no
 * pointer, centred at `SCRUB_MARKS`' offsets from there, so a move to one
 * goes exactly that far; `#before` out of the way. The drawn cursor is
 * 10 × 10 px with negative margins, so its centre is the point it is drawn
 * at; `.ns-moved` makes a containing block for fixed elements.
 */
const SCRUB_LAYOUT = h(
  'style',
  null,
  `.ns-before { position: fixed; left: 300px; top: 0; width: 80px }
   .ns-root { position: fixed; left: 40px; top: 40px; width: 240px; margin: 0 }
   .ns-root p { margin: 0 }
   .ns-root [hidden] { display: none }
   .ns-area { position: fixed; left: 100px; top: 200px; width: 40px; height: 20px }
   .ns-cursor { display: block; width: 10px; height: 10px; margin: -5px 0 0 -5px }
   .ns-moved { transform: translate(30px, 20px) }
   .ns-mark { position: fixed; width: 2px; height: 2px; pointer-events: none }
   ${Object.entries(SCRUB_MARKS)
     .map(
       ([name, [x, y]]) =>
         `.ns-at-${name} { left: ${AREA_CENTRE.x + x - 1}px; top: ${AREA_CENTRE.y + y - 1}px }`,
     )
     .join('\n')}`,
);

interface ScrubOptions {
  /** The scrub area's own inline style. */
  readonly areaStyle?: string;
  /** The drawn cursor: none, in the root, or in a transformed box. */
  readonly cursor?: 'none' | 'plain' | 'moved';
  readonly isRtl?: boolean;
}

/**
 * A field whose label's text is the scrub area, as in a design tool, with
 * a wrapper around the input, the drawn cursor, a description and an
 * error; the marks, and a text field before it to keep focus in.
 */
function scrubPage({
  areaStyle,
  cursor = 'plain',
  isRtl = false,
}: ScrubOptions = {}): TemplateNode[] {
  const drawn = h('span', { part: 'scrubCursor', class: 'ns-cursor' }, '↔');
  return [
    SCRUB_LAYOUT,
    h('input', { id: 'before', class: 'ns-before', 'aria-label': 'Before' }),
    ...Object.keys(SCRUB_MARKS).map((name) =>
      h('span', { id: `at-${name}`, class: `ns-mark ns-at-${name}` }),
    ),
    h(
      'div',
      {
        part: 'root',
        class: 'ns-root',
        lang: 'en-US',
        ...(isRtl ? { dir: 'rtl' } : {}),
      },
      h(
        'label',
        { part: 'label' },
        h(
          'span',
          {
            part: 'scrubArea',
            class: 'ns-area',
            ...(areaStyle === undefined ? {} : { style: areaStyle }),
          },
          'Width',
        ),
      ),
      h('div', { part: 'wrapper' }, h('input', { part: 'input' })),
      ...(cursor === 'none'
        ? []
        : cursor === 'moved'
          ? [h('div', { class: 'ns-moved' }, drawn)]
          : [drawn]),
      h('p', { part: 'description' }, 'Drag the label to change it'),
      h('p', { part: 'error' }, 'Too wide'),
    ),
  ];
}

function areaOf(mounted: MountedField): HTMLElement {
  return mounted.part('scrubArea') as HTMLElement;
}

function cursorOf(mounted: MountedField): HTMLElement {
  return mounted.part('scrubCursor') as HTMLElement;
}

function markOf(mounted: MountedField, name: ScrubMark): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#at-${name}`)!;
}

function beforeOf(mounted: MountedField): HTMLInputElement {
  return mounted.container.querySelector<HTMLInputElement>('#before')!;
}

/** The scrub area's `user-select`, under whichever name the engine keeps. */
function userSelectOf(element: HTMLElement): string {
  return (
    element.style.getPropertyValue('user-select') ||
    element.style.getPropertyValue('-webkit-user-select')
  );
}

/** The drawn cursor's centre is at the point, within a pixel. */
function expectDrawnAt(cursor: HTMLElement, x: number, y: number): void {
  const box = cursor.getBoundingClientRect();
  expect(
    Math.abs(box.left + box.width / 2 - x),
    `cursor x ${box.left + box.width / 2}`,
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(box.top + box.height / 2 - y),
    `cursor y ${box.top + box.height / 2}`,
  ).toBeLessThanOrEqual(1);
}

/** A change a consumer saw. */
interface SeenChange {
  readonly value: number | null;
  readonly reason: string;
}

/** A consumer's `onValueChange` that keeps every change it saw, in order. */
function seeing(): {
  seen: SeenChange[];
  onValueChange: (value: number | null, details: ValueChangeDetails) => void;
} {
  const seen: SeenChange[] = [];
  return {
    seen,
    onValueChange: (value, details) => {
      seen.push({ value, reason: details.reason });
    },
  };
}

/** UniAria's development switch for its fallbacks (dom/support.ts). */
const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');

/**
 * Runs `run` as in a browser without pointer lock, through UniAria's
 * development switch, `{ pointerLock: false }`, which a scrub reads as it
 * starts. Without it a headless browser may lock the pointer for real, and
 * its moves then depend on the engine.
 */
async function withoutPointerLock(run: () => Promise<void>): Promise<void> {
  Reflect.set(window, FALLBACKS, { pointerLock: false });
  try {
    await run();
  } finally {
    Reflect.deleteProperty(window, FALLBACKS);
  }
}

interface PointerLockStandIn {
  /** How many times something asked for the lock. */
  requests(): number;
  /** The element that holds the lock. */
  locked(): Element | null;
}

/**
 * Runs `run` with a stand-in for pointer lock, which a test can't rely on:
 * headless browsers grant it unevenly. `requestPointerLock()` grants the
 * lock a task later with `pointerlockchange`, as a browser does, or with
 * `isRefused` fires `pointerlockerror` and rejects; `exitPointerLock()`
 * releases it. `movementX` and `movementY` carry each pointer event's move
 * since the last one, measured from `clientX` and `clientY`, so the
 * pointer moves on screen as it would without the lock and every engine
 * takes the locked path.
 */
async function withPointerLock(
  run: (lock: PointerLockStandIn) => Promise<void>,
  { isRefused = false }: { isRefused?: boolean } = {},
): Promise<void> {
  const patched = [
    [Element.prototype, 'requestPointerLock'],
    [Document.prototype, 'pointerLockElement'],
    [Document.prototype, 'exitPointerLock'],
    [MouseEvent.prototype, 'movementX'],
    [MouseEvent.prototype, 'movementY'],
  ] as const;
  const saved = patched.map(
    ([target, key]) =>
      [target, key, Object.getOwnPropertyDescriptor(target, key)] as const,
  );
  let locked: Element | null = null;
  let requests = 0;
  let last: { x: number; y: number } | null = null;
  const moves = new WeakMap<Event, { x: number; y: number }>();
  const track = (event: PointerEvent) => {
    moves.set(event, {
      x: last ? event.clientX - last.x : 0,
      y: last ? event.clientY - last.y : 0,
    });
    last = { x: event.clientX, y: event.clientY };
  };
  const announce = (type: string) => document.dispatchEvent(new Event(type));
  const request = (element: Element) => {
    requests += 1;
    return new Promise<void>((resolve, reject) => {
      setTimeout(() => {
        if (isRefused) {
          announce('pointerlockerror');
          reject(new DOMException('Refused', 'NotAllowedError'));
          return;
        }
        locked = element;
        announce('pointerlockchange');
        resolve();
      });
    });
  };
  window.addEventListener('pointerdown', track, true);
  window.addEventListener('pointermove', track, true);
  Object.defineProperty(Element.prototype, 'requestPointerLock', {
    configurable: true,
    writable: true,
    value(this: Element) {
      return request(this);
    },
  });
  Object.defineProperty(Document.prototype, 'pointerLockElement', {
    configurable: true,
    get: () => locked,
  });
  Object.defineProperty(Document.prototype, 'exitPointerLock', {
    configurable: true,
    writable: true,
    value() {
      if (!locked) return;
      locked = null;
      announce('pointerlockchange');
    },
  });
  for (const [property, axis] of [
    ['movementX', 'x'],
    ['movementY', 'y'],
  ] as const) {
    Object.defineProperty(MouseEvent.prototype, property, {
      configurable: true,
      get(this: MouseEvent) {
        return moves.get(this)?.[axis] ?? 0;
      },
    });
  }
  try {
    await run({ requests: () => requests, locked: () => locked });
  } finally {
    window.removeEventListener('pointerdown', track, true);
    window.removeEventListener('pointermove', track, true);
    for (const [target, key, descriptor] of saved) {
      Reflect.deleteProperty(target, key);
      if (descriptor) Object.defineProperty(target, key, descriptor);
    }
  }
}

export const numberFieldConformance = defineConformance<
  NumberFieldProps,
  NumberFieldState
>('number-field', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'a text input with a role description and no spin button values',
      async ({ mount }) => {
        const mounted = await mount({ template: quantity() });
        const input = inputOf(mounted);
        const label = mounted.part('label');
        expect(input.type).toBe('text');
        expect(input.getAttribute('inputmode')).toBe('numeric');
        expect(input.getAttribute('autocomplete')).toBe('off');
        expect(input.getAttribute('autocorrect')).toBe('off');
        expect(input.getAttribute('spellcheck')).toBe('false');
        expect(input.getAttribute('aria-roledescription')).toBe('Number field');
        expect(label.getAttribute('for')).toBe(input.id);
        expect(input.getAttribute('aria-labelledby')).toBe(label.id);
        for (const name of [
          'role',
          'name',
          'aria-valuenow',
          'aria-valuemin',
          'aria-valuemax',
          'aria-valuetext',
          'aria-invalid',
        ]) {
          expect(input.hasAttribute(name), name).toBe(false);
        }
        expect(mounted.part().hasAttribute('role')).toBe(false);
        expect(input.value).toBe('');
      },
      PHASE,
    );

    scenario(
      'the buttons are out of the Tab order and named "Increase" and "Decrease" with the label',
      async ({ mount }) => {
        const mounted = await mount({ template: quantity() });
        const input = inputOf(mounted);
        const label = mounted.part('label');
        for (const [name, word] of [
          ['increment', 'Increase'],
          ['decrement', 'Decrease'],
        ] as const) {
          const button = mounted.part(name);
          expect(button.getAttribute('type'), name).toBe('button');
          expect(button.getAttribute('tabindex'), name).toBe('-1');
          expect(button.getAttribute('aria-label'), name).toBe(word);
          expect(button.getAttribute('aria-labelledby'), name).toBe(
            `${button.id} ${label.id}`,
          );
          expect(button.getAttribute('aria-controls'), name).toBe(input.id);
          expect(button.hasAttribute('aria-disabled'), name).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'keeps the ids the consumer gives the label, the input and the buttons, and references them',
      async ({ mount }) => {
        const mounted = await mount({
          template: h(
            'div',
            { part: 'root', lang: 'en-US' },
            h('label', { part: 'label', id: 'quantity-label' }, 'Quantity'),
            h(
              'div',
              { part: 'wrapper' },
              h('input', { part: 'input', id: 'quantity' }),
              h('button', { part: 'decrement', id: 'fewer' }, '−'),
              h('button', { part: 'increment', id: 'more' }, '+'),
            ),
          ),
        });
        const input = inputOf(mounted);
        expect(input.id).toBe('quantity');
        expect(mounted.part('label').getAttribute('for')).toBe('quantity');
        expect(input.getAttribute('aria-labelledby')).toBe('quantity-label');
        for (const id of ['more', 'fewer']) {
          const button = mounted.part(
            id === 'more' ? 'increment' : 'decrement',
          );
          expect(button.id).toBe(id);
          expect(button.getAttribute('aria-labelledby'), id).toBe(
            `${id} quantity-label`,
          );
          expect(button.getAttribute('aria-controls'), id).toBe('quantity');
        }
      },
      PHASE,
    );

    scenario(
      'labelledBy joins the buttons’ names; without a label part they are just their word',
      async ({ mount }) => {
        const withExtra = await mount({
          template: [h('span', { id: 'unit' }, 'boxes'), quantity()],
          props: { labelledBy: 'unit' },
        });
        const increment = withExtra.part('increment');
        expect(increment.getAttribute('aria-labelledby')).toBe(
          `${increment.id} ${withExtra.part('label').id} unit`,
        );

        const unlabelled = await mount({
          template: quantity({ label: null }),
        });
        expect(
          unlabelled.part('increment').hasAttribute('aria-labelledby'),
        ).toBe(false);
        expect(unlabelled.part('increment').getAttribute('aria-label')).toBe(
          'Increase',
        );
      },
      PHASE,
    );

    scenario(
      'a passed button name is the whole name, in any word order',
      async ({ mount }) => {
        const mounted = await mount({
          template: quantity({ label: 'Menge', lang: 'de-DE' }),
          props: {
            incrementLabel: 'Menge erhöhen',
            decrementLabel: 'Menge verringern',
          },
        });
        const increment = mounted.part('increment');
        const decrement = mounted.part('decrement');
        expect(increment.getAttribute('aria-label')).toBe('Menge erhöhen');
        expect(decrement.getAttribute('aria-label')).toBe('Menge verringern');
        expect(increment.hasAttribute('aria-labelledby')).toBe(false);
        expect(decrement.hasAttribute('aria-labelledby')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'the role description is English only: another language has none unless one is passed',
      async ({ mount }) => {
        const german = await mount({
          template: quantity({ label: 'Menge', lang: 'de-DE' }),
        });
        expect(inputOf(german).hasAttribute('aria-roledescription')).toBe(
          false,
        );

        const passed = await mount({
          template: quantity({ label: 'Menge', lang: 'de-DE' }),
          props: { roleDescription: 'Zahlenfeld' },
        });
        expect(inputOf(passed).getAttribute('aria-roledescription')).toBe(
          'Zahlenfeld',
        );
      },
      PHASE,
    );

    scenario(
      'the hidden input carries the committed number as plain digits',
      async ({ mount }) => {
        const empty = await mount({ template: quantity() });
        const emptyHidden = hiddenOf(empty);
        expect(emptyHidden.type).toBe('hidden');
        expect(emptyHidden.value).toBe('');
        expect(inputOf(empty).hasAttribute('name')).toBe(false);

        const filled = await mount({
          template: quantity({ lang: 'de-DE' }),
          props: { defaultValue: 1234.5 },
        });
        expect(inputOf(filled).value).toBe('1.234,5');
        expect(hiddenOf(filled).value).toBe('1234.5');
      },
      PHASE,
    );
  });

  group('formatting and locale', () => {
    scenario(
      'formats the value for the locale prop',
      async ({ mount }) => {
        const mounted = await mount({
          template: quantity(),
          props: { locale: 'de-DE', defaultValue: 1234.5 },
        });
        expect(inputOf(mounted).value).toBe('1.234,5');
      },
      PHASE,
    );

    scenario(
      'without a locale prop, the input’s nearest lang decides, for typing too',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity({ lang: 'de-DE' }),
          props: { defaultValue: 1234.5 },
          events: EVENTS,
        });
        expect(inputOf(mounted).value).toBe('1.234,5');

        selectAll(mounted);
        await typeText(keyboard, '2,5');
        await keyboard.press('Enter');
        expect(mounted.state().value).toBe(2.5);
        expect(inputOf(mounted).value).toBe('2,5');
      },
      PHASE,
    );

    scenario(
      'formats currencies and percentages',
      async ({ mount }) => {
        const euros = await mount({
          template: quantity(),
          props: {
            defaultValue: 12.5,
            formatOptions: { style: 'currency', currency: 'EUR' },
          },
        });
        expect(inputOf(euros).value).toBe('€12.50');

        const share = await mount({
          template: quantity(),
          props: { defaultValue: 0.25, formatOptions: { style: 'percent' } },
        });
        expect(inputOf(share).value).toBe('25%');
        expect(hiddenOf(share).value).toBe('0.25');
      },
      PHASE,
    );

    scenario(
      'a new locale formats the text again; equal format options change nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: {
            defaultValue: 1234.5,
            formatOptions: { maximumFractionDigits: 2 },
          },
        });
        const input = selectAll(mounted);
        await typeText(keyboard, '12');

        // A new object with the same options keeps the typed text.
        await mounted.setProps({ formatOptions: { maximumFractionDigits: 2 } });
        expect(input.value).toBe('12');

        await mounted.setProps({ locale: 'de-DE' });
        expect(input.value).toBe('1.234,5');
        expect(mounted.state().value).toBe(1234.5);
      },
      PHASE,
    );
  });

  group('typing and commit', () => {
    scenario(
      'typing reports nothing; blur commits and reports the number',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: quantity(), events: EVENTS });
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, '1234');
        expect(input.value).toBe('1234');
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state().value).toBe(null);

        input.blur();
        expect(changes(mounted)).toEqual([1234]);
        expect(input.value).toBe('1,234');
        expect(hiddenOf(mounted).value).toBe('1234');
      },
      PHASE,
    );

    scenario(
      'refuses an edit that leaves no number in the making',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: quantity() });
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, '1a2');
        expect(input.value).toBe('12');
        await typeText(keyboard, '..3');
        expect(input.value).toBe('12.3');
      },
      PHASE,
    );

    scenario(
      'a minus sign only when the minimum allows one',
      async ({ mount, keyboard }) => {
        const positive = await mount({
          template: quantity(),
          props: { minValue: 0 },
        });
        inputOf(positive).focus();
        await typeText(keyboard, '-5');
        expect(inputOf(positive).value).toBe('5');

        const any = await mount({ template: quantity() });
        inputOf(any).focus();
        await typeText(keyboard, '-5');
        expect(inputOf(any).value).toBe('-5');
      },
      PHASE,
    );

    scenario(
      'a decimal separator only when the format shows fractions',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { formatOptions: { maximumFractionDigits: 0 } },
        });
        inputOf(mounted).focus();
        await typeText(keyboard, '1.5');
        expect(inputOf(mounted).value).toBe('15');
      },
      PHASE,
    );

    scenario(
      'Enter commits within the bounds',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { minValue: 0, maxValue: 10 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, '25');
        await keyboard.press('Enter');
        expect(input.value).toBe('10');
        expect(changes(mounted)).toEqual([10]);
        expect(document.activeElement).toBe(input);
      },
      PHASE,
    );

    scenario(
      'a commit snaps to the step counted from the minimum, never past the last step',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { minValue: 2, maxValue: 21, step: 3 },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        await typeText(keyboard, '7');
        await keyboard.press('Enter');
        expect(input.value).toBe('8');

        input.select();
        await typeText(keyboard, '21');
        await keyboard.press('Enter');
        expect(input.value).toBe('20');
        expect(changes(mounted)).toEqual([8, 20]);
      },
      PHASE,
    );

    scenario(
      'a commit rounds to the precision the format shows',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: quantity(), events: EVENTS });
        const input = inputOf(mounted);
        input.focus();
        await typeText(keyboard, '1.23456');
        input.blur();
        expect(input.value).toBe('1.235');
        expect(changes(mounted)).toEqual([1.235]);
      },
      PHASE,
    );

    scenario(
      'clearing the text commits null',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        await keyboard.press('Backspace');
        input.blur();
        expect(changes(mounted)).toEqual([null]);
        expect(mounted.state().value).toBe(null);
        expect(hiddenOf(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'text that is no number goes back to the value, and nothing is reported',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        await typeText(keyboard, '-');
        expect(input.value).toBe('-');
        input.blur();
        expect(input.value).toBe('5');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a commit that keeps the value reports nothing and formats the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        await typeText(keyboard, '5.0');
        input.blur();
        expect(input.value).toBe('5');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a paste over all the text commits at once',
      async ({ mount }) => {
        const mounted = await mount({
          template: quantity(),
          props: { formatOptions: { style: 'currency', currency: 'USD' } },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        const event = paste(input, ' $1,234.50 ');
        expect(event.defaultPrevented).toBe(true);
        expect(input.value).toBe('$1,234.50');
        expect(changes(mounted)).toEqual([1234.5]);
      },
      PHASE,
    );

    scenario(
      'a paste into part of the text is left to the browser',
      async ({ mount }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 12 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        input.setSelectionRange(1, 1);
        expect(paste(input, '3').defaultPrevented).toBe(false);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'ArrowUp and ArrowDown step and report at once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('ArrowUp');
        expect(input.value).toBe('6');
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(input.value).toBe('4');
        expect(changes(mounted)).toEqual([6, 5, 4]);
        expect(hiddenOf(mounted).value).toBe('4');
      },
      PHASE,
    );

    scenario(
      'from an empty field, up goes to the minimum and down to the maximum, else 0',
      async ({ mount, keyboard }) => {
        const bounded = await mount({
          template: quantity(),
          props: { minValue: 2, maxValue: 9 },
        });
        const input = inputOf(bounded);
        input.focus();
        await keyboard.press('ArrowUp');
        expect(input.value).toBe('2');
        input.select();
        await keyboard.press('Backspace');
        await keyboard.press('ArrowDown');
        expect(input.value).toBe('9');

        const open = await mount({ template: quantity() });
        inputOf(open).focus();
        await keyboard.press('ArrowDown');
        expect(inputOf(open).value).toBe('0');
      },
      PHASE,
    );

    scenario(
      'steps from the typed text, and off the step to the next step that way',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5, step: 5 },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        await typeText(keyboard, '2');
        await keyboard.press('ArrowUp');
        expect(input.value).toBe('5');

        input.select();
        await typeText(keyboard, '7');
        await keyboard.press('ArrowDown');
        expect(input.value).toBe('5');

        input.select();
        await typeText(keyboard, '20');
        await keyboard.press('ArrowUp');
        expect(input.value).toBe('25');
        expect(changes(mounted)).toEqual([25]);
      },
      PHASE,
    );

    scenario(
      'steps add in decimal, and percentages step by 1%',
      async ({ mount, keyboard }) => {
        const decimal = await mount({
          template: quantity(),
          props: { defaultValue: 0.2, step: 0.1 },
        });
        inputOf(decimal).focus();
        await keyboard.press('ArrowUp');
        expect(inputOf(decimal).value).toBe('0.3');
        expect(decimal.state().value).toBe(0.3);

        const share = await mount({
          template: quantity(),
          props: { defaultValue: 0.25, formatOptions: { style: 'percent' } },
        });
        inputOf(share).focus();
        await keyboard.press('ArrowUp');
        expect(inputOf(share).value).toBe('26%');
        expect(share.state().value).toBe(0.26);
      },
      PHASE,
    );

    scenario(
      'PageUp and PageDown move by ten steps, or by pageStep',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('PageUp');
        expect(input.value).toBe('15');
        await keyboard.press('PageDown');
        expect(input.value).toBe('5');

        await mounted.setProps({ pageStep: 3 });
        await keyboard.press('PageDown');
        expect(input.value).toBe('2');
      },
      PHASE,
    );

    scenario(
      'Home and End go to the bounds when they are set',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 8, minValue: 2, maxValue: 21, step: 3 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('End');
        expect(input.value).toBe('20');
        await keyboard.press('Home');
        expect(input.value).toBe('2');
        expect(changes(mounted)).toEqual([20, 2]);
      },
      PHASE,
    );

    scenario(
      'without bounds, Home and End keep their native meaning',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 123 },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        const seen = defaultPrevented('keydown');
        await keyboard.press('Home');
        await keyboard.press('End');
        expect(seen()).toEqual([false, false]);
        expect(inputOf(mounted).value).toBe('123');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'at a bound a step does nothing and its button is disabled',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 10, maxValue: 10 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        const increment = mounted.part('increment');
        expect(increment.getAttribute('aria-disabled')).toBe('true');
        expect(increment.hasAttribute('data-disabled')).toBe(true);
        expect(increment.hasAttribute('disabled')).toBe(false);
        expect(mounted.state()).toMatchObject({
          canIncrement: false,
          canDecrement: true,
        });

        input.focus();
        await keyboard.press('ArrowUp');
        expect(input.value).toBe('10');
        expect(changes(mounted)).toEqual([]);

        await keyboard.press('ArrowDown');
        expect(input.value).toBe('9');
        expect(increment.hasAttribute('aria-disabled')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'canIncrement follows the text as it is typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { maxValue: 15 },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await typeText(keyboard, '100');
        expect(mounted.state().canIncrement).toBe(false);
        expect(mounted.part('increment').getAttribute('aria-disabled')).toBe(
          'true',
        );
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'keys with modifiers keep their native meaning',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.down('Shift');
        await keyboard.press('ArrowUp');
        await keyboard.up('Shift');
        expect(inputOf(mounted).value).toBe('5');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a key a handler already prevented is left alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        mounted.container.addEventListener(
          'keydown',
          (event) => event.preventDefault(),
          { capture: true },
        );
        inputOf(mounted).focus();
        await keyboard.press('ArrowUp');
        expect(inputOf(mounted).value).toBe('5');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('buttons', () => {
    scenario(
      'a click steps once and focuses the input',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        await pointer.click(mounted.part('increment'));
        expect(inputOf(mounted).value).toBe('6');
        expect(document.activeElement).toBe(inputOf(mounted));
        await pointer.click(mounted.part('decrement'));
        expect(changes(mounted)).toEqual([6, 5]);
      },
      PHASE,
    );

    scenario(
      'a click steps from the typed text and leaves focus in the input',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        await typeText(keyboard, '3');
        await pointer.click(mounted.part('increment'));
        expect(input.value).toBe('4');
        expect(document.activeElement).toBe(input);
        expect(changes(mounted)).toEqual([4]);
      },
      PHASE,
    );

    scenario(
      'held, a button repeats after 400 ms and stops at the bound',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5, maxValue: 8 },
          events: EVENTS,
        });
        const increment = mounted.part('increment');
        await pointer.down(increment);
        expect(inputOf(mounted).value).toBe('6');
        await wait(250);
        expect(inputOf(mounted).value).toBe('6');
        await expect.poll(() => inputOf(mounted).value).toBe('8');
        await pointer.up();
        expect(changes(mounted)).toEqual([6, 7, 8]);
      },
      PHASE,
    );

    scenario(
      'a held button opens no context menu; a released one does',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
        });
        const decrement = mounted.part('decrement');
        const menu = () => {
          const event = new MouseEvent('contextmenu', {
            bubbles: true,
            cancelable: true,
          });
          decrement.dispatchEvent(event);
          return event.defaultPrevented;
        };
        await pointer.down(decrement);
        expect(menu()).toBe(true);
        await pointer.up();
        expect(menu()).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a screen reader’s click steps once and focuses the button',
      async ({ mount }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const increment = mounted.part('increment');
        increment.click();
        expect(inputOf(mounted).value).toBe('6');
        expect(document.activeElement).toBe(increment);
        // Past the 400 ms a held press waits: it never repeats.
        await wait(500);
        expect(changes(mounted)).toEqual([6]);
      },
      PHASE,
    );

    scenario(
      'touch: a tap steps once, on release, and focuses the button',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const increment = mounted.part('increment');
        await touch.down(increment);
        expect(inputOf(mounted).value).toBe('5');
        await touch.up();
        await expect.poll(() => inputOf(mounted).value).toBe('6');
        expect(document.activeElement).toBe(increment);
        expect(changes(mounted)).toEqual([6]);
      },
      TOUCH,
    );

    scenario(
      'touch: held, a button repeats after 600 ms and adds no step on release',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        await touch.down(mounted.part('increment'));
        await wait(450);
        expect(inputOf(mounted).value).toBe('5');
        await expect
          .poll(() => Number(inputOf(mounted).value))
          .toBeGreaterThanOrEqual(7);
        await touch.up();
        const settled = inputOf(mounted).value;
        await wait(200);
        expect(inputOf(mounted).value).toBe(settled);
      },
      TOUCH,
    );

    scenario(
      'touch: a finger that leaves for a scroll steps nothing',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        await touch.down(mounted.part('increment'));
        await touch.moveOutside(mounted.part('increment'));
        await touch.up();
        await wait(200);
        expect(inputOf(mounted).value).toBe('5');
        expect(changes(mounted)).toEqual([]);
      },
      TOUCH,
    );
  });

  group('wheel', () => {
    scenario(
      'steps while focus is in the field and the pointer over the input; up increments',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        await pointer.move(input);
        const unfocused = defaultPrevented('wheel');
        await pointer.wheel({ deltaY: -100 });
        expect(unfocused()).toEqual([false]);
        expect(input.value).toBe('5');

        input.focus();
        const focused = defaultPrevented('wheel');
        await pointer.wheel({ deltaY: -100 });
        await expect.poll(() => input.value).toBe('6');
        await pointer.wheel({ deltaY: 100 });
        await expect.poll(() => input.value).toBe('5');
        // The page doesn't scroll meanwhile.
        expect(focused()).toEqual([true, true]);
        expect(changes(mounted)).toEqual([6, 5]);
      },
      PHASE,
    );

    scenario(
      'isWheelDisabled and a mostly horizontal scroll leave the wheel alone',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        await pointer.move(input);
        input.focus();
        const seen = defaultPrevented('wheel');
        await pointer.wheel({ deltaX: 100, deltaY: 10 });
        await mounted.setProps({ isWheelDisabled: true });
        await pointer.wheel({ deltaY: -100 });
        await wait(100);
        expect(seen()).toEqual([false, false]);
        expect(input.value).toBe('5');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('states', () => {
    scenario(
      'read-only: no key, button or wheel changes it',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5, isReadOnly: true },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        expect(input.readOnly).toBe(true);
        expectOnEveryPart(mounted, 'data-readonly', true);
        for (const name of ['increment', 'decrement']) {
          expect(mounted.part(name).getAttribute('aria-disabled'), name).toBe(
            'true',
          );
        }
        input.focus();
        await keyboard.press('ArrowUp');
        await pointer.click(mounted.part('increment'));
        await pointer.move(input);
        await pointer.wheel({ deltaY: -100 });
        await wait(100);
        expect(input.value).toBe('5');
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state()).toMatchObject({
          canIncrement: false,
          canDecrement: false,
        });
      },
      PHASE,
    );

    scenario(
      'disabled: the input, both buttons and the hidden input',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: inForm(quantity()),
          props: { defaultValue: 5, isDisabled: true },
          events: EVENTS,
        });
        expect(inputOf(mounted).disabled).toBe(true);
        expectOnEveryPart(mounted, 'data-disabled', true);
        for (const name of ['increment', 'decrement']) {
          expect(mounted.part(name).getAttribute('aria-disabled'), name).toBe(
            'true',
          );
        }
        expect(hiddenOf(mounted).disabled).toBe(true);
        // A disabled field is left out of the form, as a native one.
        expect(new FormData(formOf(mounted)).has('quantity')).toBe(false);
        await pointer.click(mounted.part('increment'));
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('controlled', () => {
    scenario(
      'a controlled value is shown as given, and follows props without reporting',
      async ({ mount }) => {
        const mounted = await mount({
          template: quantity(),
          props: { value: 7, step: 5, maxValue: 5 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        // Off the step and out of range, as given.
        expect(input.value).toBe('7');
        expect(input.hasAttribute('aria-invalid')).toBe(false);

        await mounted.setProps({ value: 1234, maxValue: undefined });
        expect(input.value).toBe('1,234');
        await mounted.setProps({ value: null });
        expect(input.value).toBe('');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a step reports, and the field shows the consumer’s value until it answers',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { value: 5 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('ArrowUp');
        expect(changes(mounted)).toEqual([6]);
        expect(input.value).toBe('5');

        await mounted.setProps({ value: 6 });
        expect(input.value).toBe('6');
      },
      PHASE,
    );

    scenario(
      'a value from outside replaces the typed text, even while focused',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { value: 5 },
          events: EVENTS,
        });
        const input = selectAll(mounted);
        await typeText(keyboard, '12');
        await mounted.setProps({ value: 3 });
        expect(input.value).toBe('3');
        expect(document.activeElement).toBe(input);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a value out of range stays until the user edits or steps it; the consumer marks it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: quantity(),
          props: { value: 12, maxValue: 10 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        input.blur();
        expect(input.value).toBe('12');
        expect(changes(mounted)).toEqual([]);

        // The consumer's check, through Field: the error says why.
        await mounted.setProps({ isInvalid: true });
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(mounted.part('error').hidden).toBe(false);

        input.focus();
        await keyboard.press('ArrowDown');
        expect(changes(mounted)).toEqual([10]);
      },
      PHASE,
    );
  });

  group('forms', () => {
    scenario(
      'the form gets the number, and Enter commits before it submits',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(quantity({ lang: 'de-DE' })),
          props: { defaultValue: 1234.5 },
        });
        const form = formOf(mounted);
        expect(new FormData(form).get('quantity')).toBe('1234.5');

        const submitted: unknown[] = [];
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submitted.push(new FormData(form).get('quantity'));
        });
        selectAll(mounted);
        await typeText(keyboard, '7,5');
        await keyboard.press('Enter');
        expect(submitted).toEqual(['7.5']);
      },
      PHASE,
    );

    scenario(
      'code that submits the form takes the number still being typed first',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(quantity()),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const form = formOf(mounted);
        const submitted: unknown[] = [];
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submitted.push(new FormData(form).get('quantity'));
        });
        selectAll(mounted);
        await typeText(keyboard, '12');
        form.requestSubmit();
        expect(submitted).toEqual(['12']);
        expect(changes(mounted)).toEqual([12]);
        expect(document.activeElement).toBe(inputOf(mounted));
      },
      SUBMITTED,
    );

    scenario(
      'the form keeps the changed value when the app renders again with the same props',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(quantity()),
          props: { defaultValue: 5 },
        });
        const sent = () => new FormData(formOf(mounted)).get('quantity');
        selectAll(mounted);
        await typeText(keyboard, '12');
        await keyboard.press('Tab');
        expect(sent()).toBe('12');
        await mounted.setProps({});
        expect(sent()).toBe('12');
      },
      PHASE,
    );

    scenario(
      'form reset returns an uncontrolled field to its default',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(quantity()),
          props: { defaultValue: 5 },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('ArrowUp');
        expect(input.value).toBe('6');

        const reset = mounted.container.querySelector<HTMLElement>(
          'button[type="reset"]',
        )!;
        await pointer.click(reset);
        await expect.poll(() => input.value).toBe('5');
        expect(hiddenOf(mounted).value).toBe('5');
        expect(changes(mounted)).toEqual([6, 5]);
      },
      PHASE,
    );

    scenario(
      'form reset follows a default set after mount, with or without a change',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(quantity()),
          events: EVENTS,
        });
        const input = inputOf(mounted);
        const reset = mounted.container.querySelector<HTMLElement>(
          'button[type="reset"]',
        )!;
        await mounted.setProps({ defaultValue: 5 });
        expect(input.value).toBe('5');

        // Unchanged: the default stays, and nothing is reported.
        await pointer.click(reset);
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(input.value).toBe('5');
        expect(hiddenOf(mounted).value).toBe('5');
        expect(mounted.state().value).toBe(5);
        expect(changes(mounted)).toEqual([]);

        // Changed, then a new default: the reset goes back to it.
        input.focus();
        await keyboard.press('ArrowUp');
        await mounted.setProps({ defaultValue: 8 });
        expect(input.value).toBe('6');
        await pointer.click(reset);
        await expect.poll(() => input.value).toBe('8');
        expect(hiddenOf(mounted).value).toBe('8');
        expect(mounted.state().value).toBe(8);
        expect(changes(mounted)).toEqual([6, 8]);
      },
      PHASE,
    );
  });

  group('a reset with a change still unanswered', () => {
    const start = async (
      mount: Parameters<Parameters<typeof scenario>[1]>[0]['mount'],
    ) => {
      const mounted = await mount({
        template: inForm(quantity()),
        props: { value: 5 },
        events: EVENTS,
      });
      inputOf(mounted).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
      );
      expect(changes(mounted)).toEqual([6]);
      return mounted;
    };

    scenario(
      'is asked for once, and wins over that change',
      async ({ mount }) => {
        const mounted = await start(mount);
        formOf(mounted).reset();
        // The app holds that value still, and the change is on its way to it.
        await expect.poll(() => changes(mounted)).toEqual([6, 5]);
        formOf(mounted).reset();
        await wait(50);
        expect(changes(mounted)).toEqual([6, 5]);
        for (const value of [6, 5]) await mounted.setProps({ value });
        expect(inputOf(mounted).value).toBe('5');
      },
      LATE_RESET,
    );

    scenario(
      'asks for nothing a second later, since the app refused that change',
      async ({ mount }) => {
        const mounted = await start(mount);
        await wait(1100);
        formOf(mounted).reset();
        await wait(50);
        expect(changes(mounted)).toEqual([6]);
        expect(inputOf(mounted).value).toBe('5');
      },
      LATE_RESET,
    );

    scenario(
      'leaves what is typed right after it',
      async ({ mount, keyboard }) => {
        const mounted = await start(mount);
        formOf(mounted).reset();
        await expect.poll(() => changes(mounted)).toHaveLength(2);
        const input = inputOf(mounted);
        input.focus();
        input.select();
        await keyboard.press('8');
        for (const value of [6, 5]) {
          await mounted.setProps({ value });
          expect(input.value).toBe('8');
        }
      },
      LATE_RESET,
    );
  });

  group('announcements', () => {
    scenario(
      'a step announces the new text, with a minus sign read as minus',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 0 },
        });
        inputOf(mounted).focus();
        const heard = await listen();
        await keyboard.press('ArrowDown');
        await expect.poll(heard).toEqual(['assertive: −1']);
      },
      PHASE,
    );

    scenario(
      'a commit that changed the text is announced; typing is not',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: quantity(),
          props: { maxValue: 10 },
        });
        const input = inputOf(mounted);
        input.focus();
        const heard = await listen();
        await typeText(keyboard, '7');
        await keyboard.press('Enter');
        input.select();
        await typeText(keyboard, '25');
        await keyboard.press('Enter');
        await expect.poll(heard).toEqual(['assertive: 10']);
      },
      PHASE,
    );
  });

  group('hover, focus and state', () => {
    scenario(
      'hover and focus on the input mark every field part',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: quantity() });
        const input = inputOf(mounted);
        await pointer.move(input);
        expectOnEveryPart(mounted, 'data-hovered', true);
        await pointer.click(input);
        expectOnEveryPart(mounted, 'data-focused', true);
        expectOnEveryPart(mounted, 'data-focus-visible', false);
        expect(mounted.part('increment').hasAttribute('data-focused')).toBe(
          false,
        );
        await pointer.move(mounted.part('increment'));
        expectOnEveryPart(mounted, 'data-hovered', false);
      },
      PHASE,
    );

    scenario(
      'a press on the wrapper outside any control focuses the input; on the rest of the root, not',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: quantity({
            inWrapper: [h('span', { id: 'unit' }, 'pcs')],
          }),
        });
        await pointer.click(mounted.container.querySelector('#unit')!);
        expect(document.activeElement).toBe(inputOf(mounted));

        // The root around the wrapper only holds the parts.
        inputOf(mounted).blur();
        await pointer.click(mounted.part('description'));
        expect(document.activeElement).not.toBe(inputOf(mounted));
      },
      PHASE,
    );

    scenario(
      'focusChange reports focus and blur',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: quantity(), events: EVENTS });
        await pointer.click(inputOf(mounted));
        inputOf(mounted).blur();
        expect(
          mounted.events
            .filter((event) => event.name === 'focusChange')
            .map((event) => event.detail),
        ).toEqual([true, false]);
      },
      PHASE,
    );

    scenario(
      'public state reports the value, what can step, interaction, scrubbing and the props',
      async ({ mount }) => {
        const mounted = await mount({
          template: quantity(),
          props: { defaultValue: 5, minValue: 5 },
        });
        expect(mounted.state()).toEqual({
          value: 5,
          canIncrement: true,
          canDecrement: false,
          isFocused: false,
          isFocusVisible: false,
          isHovered: false,
          isDisabled: false,
          isReadOnly: false,
          isRequired: false,
          isInvalid: false,
          isErrorShown: false,
          isScrubbing: false,
        });
      },
      // With isScrubbing, the scrub area's phase (owner, 2026-12-08, #362).
      SCRUB,
    );

    scenario(
      'typing, stepping, hovering and focusing never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({ template: quantity(), events: EVENTS });
        const input = inputOf(mounted);
        const renders = mounted.renderCount();
        await pointer.move(input);
        await pointer.click(input);
        await typeText(keyboard, '12');
        await keyboard.press('ArrowUp');
        await pointer.click(mounted.part('increment'));
        input.blur();
        expect(changes(mounted)).toEqual([13, 14]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the role description and the label of an empty field',
      async ({ mount, spoken }) => {
        await mount({ template: bare() });
        expect(await spoken()).toContain('Number field, Quantity');
      },
      PHASE,
    );

    scenario(
      'reads the formatted value',
      async ({ mount, spoken }) => {
        await mount({ template: bare(), props: { defaultValue: 1024 } });
        expect(await spoken()).toContain('Number field, Quantity, 1,024');
      },
      PHASE,
    );

    scenario(
      'reads a currency as shown',
      async ({ mount, spoken }) => {
        await mount({
          template: bare({ label: 'Price' }),
          props: {
            defaultValue: 12.5,
            formatOptions: { style: 'currency', currency: 'EUR' },
          },
        });
        expect(await spoken()).toContain('Number field, Price, €12.50');
      },
      PHASE,
    );

    scenario(
      'reads read only after the value',
      async ({ mount, spoken }) => {
        await mount({
          template: bare(),
          props: { defaultValue: 5, isReadOnly: true },
        });
        expect(await spoken()).toContain(
          'Number field, Quantity, 5, read only',
        );
      },
      PHASE,
    );

    scenario(
      'reads disabled after the value',
      async ({ mount, spoken }) => {
        await mount({
          template: bare(),
          props: { defaultValue: 5, isDisabled: true },
        });
        expect(await spoken()).toContain('Number field, Quantity, 5, disabled');
      },
      PHASE,
    );

    scenario(
      'reads the error, invalid and required',
      async ({ mount, spoken }) => {
        await mount({
          template: bare({ error: 'At most 10' }),
          props: { defaultValue: 5, isInvalid: true, isRequired: true },
        });
        expect(await spoken()).toContain(
          'Number field, Quantity, 5, At most 10, invalid, required',
        );
      },
      PHASE,
    );

    scenario(
      'in another language, reads the screen reader’s own role word',
      async ({ mount, spoken }) => {
        await mount({
          template: bare({ label: 'Menge', lang: 'de-DE' }),
          props: { defaultValue: 5 },
        });
        expect(await spoken()).toContain('textbox, Menge, 5');
      },
      PHASE,
    );

    scenario(
      'reads the buttons with the label, and a button at a bound as disabled',
      async ({ mount, spoken }) => {
        await mount({
          template: bare({ withButtons: true }),
          props: { defaultValue: 10, maxValue: 10 },
        });
        const phrases = await spoken();
        // `aria-controls` is read as a count of controlled elements.
        expect(phrases).toContain('button, Decrease Quantity, 1 control');
        expect(phrases).toContain(
          'button, Increase Quantity, 1 control, disabled',
        );
      },
      PHASE,
    );
  });

  group('scrub area', () => {
    scenario(
      'idle, the scrub area carries its orientation and its touch styles, and the drawn cursor is hidden',
      async ({ mount }) => {
        const mounted = await mount({
          template: scrubPage(),
          props: { defaultValue: 50 },
        });
        const area = areaOf(mounted);
        const cursor = cursorOf(mounted);
        expect(area.getAttribute('data-orientation')).toBe('horizontal');
        expect(area.hasAttribute('data-scrubbing')).toBe(false);
        expect(area.style.touchAction).toBe('none');
        expect(userSelectOf(area)).toBe('none');
        for (const name of [
          'role',
          'tabindex',
          'aria-label',
          'aria-labelledby',
          'aria-hidden',
          'aria-disabled',
        ]) {
          expect(area.hasAttribute(name), name).toBe(false);
        }
        expect(cursor.getAttribute('aria-hidden')).toBe('true');
        expect(cursor.hidden).toBe(true);
        expect(cursor.style.position).toBe('fixed');
        expect(cursor.style.pointerEvents).toBe('none');
        expect(mounted.state().isScrubbing).toBe(false);
        expectOnEveryPart(mounted, 'data-scrubbing', false);
      },
      SCRUB,
    );

    scenario(
      'a drag right steps the value up, a step every 2 px, each change reported as a scrub',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const { seen, onValueChange } = seeing();
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50, onValueChange },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r20'));
          expect(inputOf(mounted).value).toBe('60');
          await pointer.up();
          expect(mounted.state().value).toBe(60);
          expect(seen.at(-1)).toEqual({ value: 60, reason: 'scrub' });
          expect(seen.every((change) => change.reason === 'scrub')).toBe(true);
        });
      },
      SCRUB,
    );

    scenario(
      'a drag left steps the value down',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'l20'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('40');
        });
      },
      SCRUB,
    );

    scenario(
      'in a right-to-left page, a drag left steps the value up',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage({ isRtl: true }),
            props: { defaultValue: 50 },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'l20'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('60');
        });
      },
      SCRUB,
    );

    scenario(
      'vertical, up steps the value up, down steps it down, and sideways does nothing',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50, scrubOrientation: 'vertical' },
          });
          const area = areaOf(mounted);
          expect(area.getAttribute('data-orientation')).toBe('vertical');
          await pointer.down(area);
          await pointer.move(markOf(mounted, 'u20'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('60');

          await pointer.down(area);
          await pointer.move(markOf(mounted, 'd20'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('50');

          await pointer.down(area);
          await pointer.move(markOf(mounted, 'r20'));
          expect(mounted.state().isScrubbing).toBe(true);
          await pointer.up();
          expect(inputOf(mounted).value).toBe('50');
        });
      },
      SCRUB,
    );

    scenario(
      'pixelsPerStep sets how far a step is',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50, pixelsPerStep: 4 },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r20'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('55');
        });
      },
      SCRUB,
    );

    scenario(
      'the distance counts from the press and carries over, so a slow drag steps as far as a fast one',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r1'));
          expect(inputOf(mounted).value).toBe('50');
          await pointer.move(markOf(mounted, 'r4'));
          expect(inputOf(mounted).value).toBe('52');
          for (const mark of ['r5', 'r6', 'r7', 'r8'] as const) {
            await pointer.move(markOf(mounted, mark));
          }
          await pointer.up();
          expect(inputOf(mounted).value).toBe('54');
        });
      },
      SCRUB,
    );

    scenario(
      'with Shift held, a scrub steps by pageStep',
      async ({ mount, pointer, keyboard }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          await keyboard.down('Shift');
          try {
            await pointer.down(areaOf(mounted));
            await pointer.move(markOf(mounted, 'r4'));
            await pointer.up();
          } finally {
            await keyboard.up('Shift');
          }
          expect(inputOf(mounted).value).toBe('70');
        });
      },
      SCRUB,
    );

    scenario(
      'a scrub stops at a bound',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const { seen, onValueChange } = seeing();
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50, maxValue: 55, onValueChange },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r20'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('55');
          expect(seen.at(-1)).toEqual({ value: 55, reason: 'scrub' });
        });
      },
      SCRUB,
    );

    scenario(
      'a scrub steps onto the step from a value off it',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 52, step: 5 },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r4'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('60');
        });
      },
      SCRUB,
    );

    scenario(
      'isScrubbing and data-scrubbing mark the drag from 3 px until the release',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          const area = areaOf(mounted);
          const cursor = cursorOf(mounted);
          await pointer.down(area);
          await pointer.move(markOf(mounted, 'r1'));
          expect(mounted.state().isScrubbing).toBe(false);
          expect(area.hasAttribute('data-scrubbing')).toBe(false);

          await pointer.move(markOf(mounted, 'r20'));
          expect(mounted.state().isScrubbing).toBe(true);
          expectOnEveryPart(mounted, 'data-scrubbing', true);
          expect(area.hasAttribute('data-scrubbing')).toBe(true);
          expect(cursor.hasAttribute('data-scrubbing')).toBe(true);

          await pointer.up();
          expect(mounted.state().isScrubbing).toBe(false);
          expectOnEveryPart(mounted, 'data-scrubbing', false);
          expect(area.hasAttribute('data-scrubbing')).toBe(false);
          expect(cursor.hasAttribute('data-scrubbing')).toBe(false);
        });
      },
      SCRUB,
    );

    scenario(
      'a scrub leaves focus where it was and selects no text, and its release clicks nothing',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          const before = beforeOf(mounted);
          before.focus();
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r20'));
          await pointer.up();
          expect(inputOf(mounted).value).toBe('60');
          expect(document.activeElement).toBe(before);
          expect(window.getSelection()?.toString() ?? '').toBe('');
        });
      },
      SCRUB,
    );

    scenario(
      'a press that lifts before it drags focuses the input with its text selected, and reports nothing',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const { seen, onValueChange } = seeing();
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50, onValueChange },
          });
          await pointer.click(areaOf(mounted));
          const input = inputOf(mounted);
          expect(document.activeElement).toBe(input);
          expect([input.selectionStart, input.selectionEnd]).toEqual([0, 2]);
          expect(mounted.state().isScrubbing).toBe(false);
          expect(seen).toEqual([]);
        });
      },
      SCRUB,
    );

    scenario(
      'Escape cancels a scrub: the value goes back, reported as a scrub, and the key is prevented',
      async ({ mount, pointer, keyboard }) => {
        await withoutPointerLock(async () => {
          const { seen, onValueChange } = seeing();
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50, onValueChange },
          });
          const input = inputOf(mounted);
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r20'));
          expect(input.value).toBe('60');
          const prevented = defaultPrevented('keydown');
          await keyboard.press('Escape');
          expect(prevented()).toEqual([true]);
          expect(input.value).toBe('50');
          expect(mounted.state().isScrubbing).toBe(false);
          expect(seen.at(-1)).toEqual({ value: 50, reason: 'scrub' });

          // The rest of the drag does nothing.
          await pointer.move(markOf(mounted, 'r10'));
          await pointer.up();
          expect(input.value).toBe('50');
          expect(mounted.state().value).toBe(50);
        });
      },
      SCRUB,
    );

    scenario(
      'the window losing focus cancels a scrub',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r20'));
          window.dispatchEvent(new Event('blur'));
          expect(inputOf(mounted).value).toBe('50');
          expect(mounted.state().isScrubbing).toBe(false);
          await pointer.up();
          expect(mounted.state().value).toBe(50);
        });
      },
      SCRUB,
    );

    scenario(
      'disabled or read-only, the scrub area does nothing and drops its touch styles',
      async ({ mount, pointer }) => {
        await withoutPointerLock(async () => {
          const { seen, onValueChange } = seeing();
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50, isDisabled: true, onValueChange },
          });
          const area = areaOf(mounted);
          const scrub = async () => {
            await pointer.down(area);
            await pointer.move(markOf(mounted, 'r20'));
            expect(mounted.state().isScrubbing).toBe(false);
            expect(area.hasAttribute('data-scrubbing')).toBe(false);
            await pointer.up();
          };
          expect(area.hasAttribute('data-disabled')).toBe(true);
          expect(area.style.touchAction).toBe('');
          expect(userSelectOf(area)).toBe('');
          await scrub();

          await mounted.setProps({ isDisabled: false, isReadOnly: true });
          expect(area.hasAttribute('data-readonly')).toBe(true);
          expect(area.style.touchAction).toBe('');
          expect(userSelectOf(area)).toBe('');
          await scrub();
          expect(inputOf(mounted).value).toBe('50');
          expect(seen).toEqual([]);

          await mounted.setProps({ isReadOnly: false });
          expect(area.style.touchAction).toBe('none');
          expect(userSelectOf(area)).toBe('none');
        });
      },
      SCRUB,
    );

    scenario(
      'the consumer’s own inline touch-action and user-select stay',
      async ({ mount }) => {
        const mounted = await mount({
          template: scrubPage({
            areaStyle:
              'touch-action: pan-y; -webkit-user-select: text; user-select: text',
          }),
        });
        const area = areaOf(mounted);
        expect(area.style.touchAction).toBe('pan-y');
        expect(userSelectOf(area)).toBe('text');
      },
      SCRUB,
    );

    scenario(
      'with pointer lock, a mouse scrub locks once it drags, steps by the movement and draws the cursor at the pointer',
      async ({ mount, pointer }) => {
        await withPointerLock(async (lock) => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          const cursor = cursorOf(mounted);
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r1'));
          expect(lock.requests()).toBe(0);

          await pointer.move(markOf(mounted, 'r10'));
          expect(lock.requests()).toBe(1);
          await expect.poll(() => lock.locked() !== null).toBe(true);
          await pointer.move(markOf(mounted, 'r20'));
          expect(inputOf(mounted).value).toBe('60');
          await expect.poll(() => cursor.hidden).toBe(false);
          expect(cursor.hasAttribute('data-scrubbing')).toBe(true);
          expectDrawnAt(cursor, AREA_CENTRE.x + 20, AREA_CENTRE.y);

          await pointer.up();
          expect(lock.locked()).toBe(null);
          expect(cursor.hidden).toBe(true);
          expect(lock.requests()).toBe(1);
          expect(mounted.state().value).toBe(60);
        });
      },
      SCRUB,
    );

    scenario(
      'inside a box that makes a containing block for fixed elements, the drawn cursor still sits at the pointer',
      async ({ mount, pointer }) => {
        await withPointerLock(async (lock) => {
          const mounted = await mount({
            template: scrubPage({ cursor: 'moved' }),
            props: { defaultValue: 50 },
          });
          const cursor = cursorOf(mounted);
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r10'));
          await expect.poll(() => lock.locked() !== null).toBe(true);
          await pointer.move(markOf(mounted, 'r20'));
          await expect.poll(() => cursor.hidden).toBe(false);
          expectDrawnAt(cursor, AREA_CENTRE.x + 20, AREA_CENTRE.y);
          await pointer.up();
        });
      },
      SCRUB,
    );

    scenario(
      'without pointer lock, a scrub follows the pointer and never draws the cursor',
      async ({ mount, pointer }) => {
        await withPointerLock(async (lock) => {
          await withoutPointerLock(async () => {
            const mounted = await mount({
              template: scrubPage(),
              props: { defaultValue: 50 },
            });
            const cursor = cursorOf(mounted);
            await pointer.down(areaOf(mounted));
            await pointer.move(markOf(mounted, 'r10'));
            await pointer.move(markOf(mounted, 'r20'));
            await wait(50);
            expect(cursor.hidden).toBe(true);
            await pointer.up();
            expect(inputOf(mounted).value).toBe('60');
            expect(lock.requests()).toBe(0);
          });
        });
      },
      SCRUB,
    );

    scenario(
      'a refused lock leaves the scrub unlocked',
      async ({ mount, pointer }) => {
        await withPointerLock(
          async (lock) => {
            const mounted = await mount({
              template: scrubPage(),
              props: { defaultValue: 50 },
            });
            const cursor = cursorOf(mounted);
            await pointer.down(areaOf(mounted));
            await pointer.move(markOf(mounted, 'r10'));
            expect(lock.requests()).toBe(1);
            await wait(50);
            await pointer.move(markOf(mounted, 'r20'));
            expect(cursor.hidden).toBe(true);
            await pointer.up();
            expect(inputOf(mounted).value).toBe('60');
            expect(lock.locked()).toBe(null);
          },
          { isRefused: true },
        );
      },
      SCRUB,
    );

    scenario(
      'a touch scrubs without locking the pointer',
      async ({ mount, touch }) => {
        await withPointerLock(async (lock) => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          await touch.down(areaOf(mounted));
          await touch.move(markOf(mounted, 'r20'));
          expect(mounted.state().isScrubbing).toBe(true);
          await touch.up();
          expect(inputOf(mounted).value).toBe('60');
          expect(lock.requests()).toBe(0);
          expect(cursorOf(mounted).hidden).toBe(true);
        });
      },
      SCRUB_TOUCH,
    );

    scenario(
      'a scrub announces its new text once, when it ends',
      async ({ mount, pointer, listen }) => {
        await withoutPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          const heard = await listen();
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r10'));
          await pointer.move(markOf(mounted, 'r20'));
          await pointer.up();
          await expect.poll(heard).toEqual(['assertive: 60']);
        });
      },
      SCRUB,
    );

    scenario(
      'scrubbing, with the pointer locked, and a click on the area never re-render the owner',
      async ({ mount, pointer }) => {
        await withPointerLock(async () => {
          const mounted = await mount({
            template: scrubPage(),
            props: { defaultValue: 50 },
          });
          const cursor = cursorOf(mounted);
          const renders = mounted.renderCount();
          await pointer.down(areaOf(mounted));
          await pointer.move(markOf(mounted, 'r10'));
          await pointer.move(markOf(mounted, 'r20'));
          await expect.poll(() => cursor.hidden).toBe(false);
          await pointer.up();
          await pointer.click(areaOf(mounted));
          expect(document.activeElement).toBe(inputOf(mounted));
          expect(mounted.state().value).toBe(60);
          expect(mounted.renderCount()).toBe(renders);
        });
      },
      SCRUB,
    );

    scenario(
      'a scrub area around the label’s text adds nothing to what is read, and the drawn cursor isn’t read',
      async ({ mount, spoken }) => {
        await mount({
          template: h(
            'div',
            { part: 'root', lang: 'en-US' },
            h(
              'label',
              { part: 'label' },
              h('span', { part: 'scrubArea' }, 'Width'),
            ),
            h('input', { part: 'input' }),
            h('span', { part: 'scrubCursor' }, '↔'),
          ),
          props: { defaultValue: 100 },
        });
        const phrases = await spoken();
        expect(phrases).toContain('Number field, Width, 100');
        expect(phrases.some((phrase) => phrase.includes('↔'))).toBe(false);
      },
      SCRUB,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the field by its label and role, and ArrowUp reads the new value',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            field: /Quantity How many to order number field/,
            value: /^0$/,
          },
          nvda: {
            field: /Quantity, Number field, How many to order, blank/,
            // The spinbutton's new value, then the field's own announcement
            // of it (the spec's Announcements); VoiceOver reads it once.
            value: /^0(\. 0)?$/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: [
            h('input', { id: 'before', 'aria-label': 'Before' }),
            quantity(),
          ],
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.field);
        await screenReader.press('ArrowUp');
        expect.soft(await screenReader.spoken()).toMatch(heard.value);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
