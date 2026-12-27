/**
 * Slider conformance, from the spec approved by @tenphi on 2026-12-06
 * (`packages/core/src/components/slider/spec.md`): a number, or a range of
 * two, picked with native range inputs inside thumbs the consumer places
 * from CSS variables. The anatomy and ARIA per state, the value text, the
 * keyboard map, pointer and touch drags on the thumbs and the track, focus,
 * forms, the two events, public state, render counts and spoken output.
 * Field's own linking is Field's suite. Phase 11, but for any number of
 * thumbs (owner, 2026-12-08, #362): the indexed thumbs and inputs, keyed by
 * index, their names, bounds, positions, output, keys, presses on stacked
 * thumbs, forms, render counts and spoken output, which are phase 29.
 * What it commits for an owner that answers late (#671) is phase 77,
 * and for one that limits an adjustment phase 78.
 */

import { defineConformance, h, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateElement, TemplateNode } from '@uniaria/testing';
import { expect, vi } from 'vitest';

import type { SliderProps, SliderState } from './types';

type MountedSlider = Mounted<SliderProps, SliderState>;

const PHASE = { phase: 11 } as const;
const TOUCH = { phase: 11, needs: ['touch'] } as const;
/** Any number of thumbs (owner, 2026-12-08, #362). */
const THUMBS = { phase: 29 } as const;
/** An owner that answers after the gesture has ended (#671). */
const LATE = { phase: 77 } as const;
/** A form's reset while a change waits for its owner's answer (#716). */
const LATE_RESET = { phase: 81 } as const;
/** An owner that answers an adjustment at once, with its own value. */
const AT_ONCE = { phase: 78 } as const;
/** What counts as the value while an owner hasn't answered (#699). */
const UNANSWERED = { phase: 79 } as const;

const EVENTS = ['valueChange', 'valueCommit'];

/** The percentages a mark can sit at, along the track. */
const MARKS = [10, 20, 25, 31, 40, 50, 60, 70, 75, 80, 90];

/**
 * Fixed places: the slider at (40, 40), its 200 × 20 px track 20 px in from
 * the root's sides, thumbs 16 px wide centered on `--slider-position`, and
 * marks (`data-at`) that take no pointer, so a press on one lands on the
 * track or a thumb at that percentage. `#far` and `#near` sit right and left
 * of the track, past its ends, and inside the test frame (414 px wide by
 * default): Firefox drops a held button once the pointer leaves it.
 * `#before` and `#after` are out of the way.
 * Vertical tracks are 20 × 200 px and run from the bottom; right-to-left ones
 * from the right.
 */
const LAYOUT = h(
  'style',
  null,
  `.sl-before { position: fixed; left: 320px; top: 0; width: 80px }
   .sl-after { position: fixed; left: 320px; top: 360px; width: 80px }
   .sl-far { position: fixed; left: 340px; top: 120px; width: 10px; height: 10px }
   .sl-near { position: fixed; left: 0; top: 120px; width: 10px; height: 10px }
   .sl-root { position: fixed; left: 40px; top: 40px; width: 240px; margin: 0 }
   .sl-root p { margin: 0 }
   .sl-root [hidden] { display: none }
   .sl-label, .sl-output { display: block; height: 20px }
   .sl-track { position: relative; width: 200px; height: 20px; margin: 0 20px }
   .sl-fill { position: absolute; top: 0; bottom: 0; left: var(--slider-start); right: calc(100% - var(--slider-end)) }
   .sl-thumb { position: absolute; top: 0; left: var(--slider-position); width: 16px; height: 20px; translate: -50% 0 }
   .sl-grip { position: absolute; top: 0; left: 12px; width: 4px; height: 20px }
   .sl-mark { position: absolute; top: 0; left: var(--at); width: 2px; height: 20px; translate: -50% 0; pointer-events: none }
   [dir='rtl'] .sl-thumb { left: auto; right: var(--slider-position); translate: 50% 0 }
   [dir='rtl'] .sl-mark { left: auto; right: var(--at); translate: 50% 0 }
   .sl-vertical .sl-track { width: 20px; height: 200px; margin: 0 }
   .sl-vertical .sl-fill { left: 0; right: 0; top: calc(100% - var(--slider-end)); bottom: var(--slider-start) }
   .sl-vertical .sl-thumb { left: 0; top: auto; bottom: var(--slider-position); width: 20px; height: 16px; translate: 0 50% }
   .sl-vertical .sl-mark { left: 0; top: auto; bottom: var(--at); width: 20px; height: 2px; translate: 0 50% }
   ${MARKS.map((at) => `.sl-at-${at} { --at: ${at}% }`).join('\n')}`,
);

interface SliderOptions {
  /** The label's text; `null` renders no label part. */
  readonly label?: string | null;
  readonly labelTag?: string;
  readonly labelId?: string;
  /** Render the output part. */
  readonly hasOutput?: boolean;
  /** Render the end thumb and its input. */
  readonly isRange?: boolean;
  /**
   * Render this many indexed thumbs and inputs, keyed `"0"` on, in place of
   * the named ones.
   */
  readonly thumbs?: number;
  readonly inputId?: string;
  readonly hasDescription?: boolean;
  /** Put a grip in the first thumb, 6 px right of its center (3 units). */
  readonly hasGrip?: boolean;
  /** Lay the track out vertically. */
  readonly isVertical?: boolean;
  /** The root's language. */
  readonly lang?: string;
}

function markOf(at: number): TemplateElement {
  return h('span', { class: `sl-mark sl-at-${at}`, 'data-at': String(at) });
}

/**
 * The slider's root around a label, an output, the track with its fill,
 * marks and thumbs, a description and an error.
 */
function slider({
  label = 'Volume',
  labelTag = 'span',
  labelId,
  hasOutput = false,
  isRange = false,
  thumbs,
  inputId,
  hasDescription = true,
  hasGrip = false,
  isVertical = false,
  lang = 'en-US',
}: SliderOptions = {}): TemplateElement {
  const named = [
    h(
      'div',
      { part: 'thumb', class: 'sl-thumb' },
      h('input', {
        part: 'input',
        type: 'range',
        ...(inputId ? { id: inputId } : {}),
      }),
      ...(hasGrip ? [h('span', { class: 'sl-grip' })] : []),
    ),
    ...(isRange
      ? [
          h(
            'div',
            { part: 'endThumb', class: 'sl-thumb' },
            h('input', { part: 'endInput', type: 'range' }),
          ),
        ]
      : []),
  ];
  const indexed = Array.from({ length: thumbs ?? 0 }, (_, index) =>
    h(
      'div',
      { part: 'indexedThumb', 'data-key': String(index), class: 'sl-thumb' },
      h('input', {
        part: 'indexedInput',
        'data-key': String(index),
        type: 'range',
      }),
    ),
  );
  return h(
    'div',
    {
      part: 'root',
      class: isVertical ? 'sl-root sl-vertical' : 'sl-root',
      lang,
    },
    ...(label === null
      ? []
      : [
          h(
            labelTag,
            {
              part: 'label',
              class: 'sl-label',
              ...(labelId ? { id: labelId } : {}),
            },
            label,
          ),
        ]),
    ...(hasOutput ? [h('output', { part: 'output', class: 'sl-output' })] : []),
    h(
      'div',
      { part: 'track', class: 'sl-track' },
      h('div', { part: 'fill', class: 'sl-fill' }),
      ...MARKS.map(markOf),
      ...(thumbs === undefined ? named : indexed),
    ),
    ...(hasDescription
      ? [h('p', { part: 'description' }, 'Drag or use the arrow keys')]
      : []),
    h('p', { part: 'error' }, 'Too loud'),
  );
}

/** The slider between text fields to Tab from, and the places past it. */
function page(
  options: SliderOptions = {},
  wrap: (root: TemplateElement) => TemplateNode = (root) => root,
): TemplateNode[] {
  return [
    LAYOUT,
    h('input', { id: 'before', class: 'sl-before', 'aria-label': 'Before' }),
    wrap(slider(options)),
    h('input', { id: 'after', class: 'sl-after', 'aria-label': 'After' }),
    h('div', { id: 'far', class: 'sl-far' }),
    h('div', { id: 'near', class: 'sl-near' }),
  ];
}

/** The page in a right-to-left wrapper. */
function rtlPage(options: SliderOptions = {}): TemplateNode[] {
  return page(options, (root) => h('div', { dir: 'rtl' }, root));
}

/** The page in a form with a reset button. */
function formPage(options: SliderOptions = {}): TemplateNode[] {
  return [
    h(
      'form',
      { id: 'form' },
      ...page(options),
      h('button', { type: 'reset', class: 'sl-before' }, 'Reset'),
    ),
  ];
}

const PRICE = {
  formatOptions: {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  },
} as const;

function inputOf(mounted: MountedSlider): HTMLInputElement {
  return mounted.part('input') as HTMLInputElement;
}

function endInputOf(mounted: MountedSlider): HTMLInputElement {
  return mounted.part('endInput') as HTMLInputElement;
}

/** An indexed part by its key. */
function itemPart(
  mounted: MountedSlider,
  part: 'indexedThumb' | 'indexedInput',
  index: number,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector('slider', part)}[data-key="${index}"]`,
  );
  if (!element) throw new Error(`No ${part} "${index}".`);
  return element;
}

/** The indexed thumb at an index. */
const thumbAt = (mounted: MountedSlider, index: number) =>
  itemPart(mounted, 'indexedThumb', index);

/** The indexed input at an index. */
const inputAt = (mounted: MountedSlider, index: number) =>
  itemPart(mounted, 'indexedInput', index) as HTMLInputElement;

/** Every indexed input's value, in order. */
function inputValues(mounted: MountedSlider, count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    inputAt(mounted, index),
  ).map((input) => input.value);
}

/** Every indexed input's bounds, `[min, max]`, in order. */
function boundsOf(mounted: MountedSlider, count: number): string[][] {
  return Array.from({ length: count }, (_, index) => {
    const input = inputAt(mounted, index);
    return [input.min, input.max];
  });
}

function byId(mounted: MountedSlider, id: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(`#${id}`);
  if (!element) throw new Error(`no #${id}`);
  return element;
}

/** The mark at a percentage of the track. */
function markAt(mounted: MountedSlider, at: number): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `[data-at="${at}"]`,
  );
  if (!element) throw new Error(`no mark at ${at}`);
  return element;
}

function details(mounted: MountedSlider, name: string): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

/** The `valueChange` details so far, in order. */
const changes = (mounted: MountedSlider) => details(mounted, 'valueChange');

/** The `valueCommit` details so far, in order. */
const commits = (mounted: MountedSlider) => details(mounted, 'valueCommit');

const lastOf = (list: readonly unknown[]): unknown => list[list.length - 1];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A CSS variable's percentage on an element, as a number. */
function percent(element: HTMLElement, variable: string): number {
  const value = element.style.getPropertyValue(variable).trim();
  expect(value, `${variable} is a percentage`).toMatch(/%$/);
  return Number.parseFloat(value);
}

/** Text with every kind of space as a plain one. */
const plain = (text: string | null): string => (text ?? '').replace(/\s/g, ' ');

function partsOf(mounted: MountedSlider, isRange: boolean): string[] {
  return [
    'root',
    'label',
    'output',
    'track',
    'fill',
    'thumb',
    'input',
    ...(isRange ? ['endThumb', 'endInput'] : []),
    'description',
    'error',
  ].filter((name) => mounted.parts(name).length > 0);
}

/** A state attribute is on every part, or on none. */
function expectOnEveryPart(
  mounted: MountedSlider,
  attribute: string,
  present: boolean,
  isRange = false,
): void {
  for (const name of partsOf(mounted, isRange)) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(present);
  }
}

/** Records whether each keydown that reaches the document was prevented. */
function watchKeys(mounted: MountedSlider): {
  prevented: () => boolean[];
  stop: () => void;
} {
  const seen: boolean[] = [];
  const doc = mounted.container.ownerDocument;
  const onKeyDown = (event: KeyboardEvent) => seen.push(event.defaultPrevented);
  doc.addEventListener('keydown', onKeyDown);
  return {
    prevented: () => [...seen],
    stop: () => doc.removeEventListener('keydown', onKeyDown),
  };
}

/** What a phone's screen reader does: sets the input, which fires `input`. */
function adjust(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function reset(
  mounted: MountedSlider,
  pointer: { click(target: Element): Promise<void> },
): Promise<void> {
  await pointer.click(
    mounted.container.querySelector<HTMLElement>('button[type="reset"]')!,
  );
}

function formOf(mounted: MountedSlider): HTMLFormElement {
  return mounted.container.querySelector('form')!;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

export const sliderConformance = defineConformance<SliderProps, SliderState>(
  'slider',
  ({ scenario, group }) => {
    group('anatomy', () => {
      scenario(
        'composes Field on a group, and labels its one thumb with the label',
        async ({ mount }) => {
          const mounted = await mount({ template: page() });
          const root = mounted.part('root');
          const label = mounted.part('label');
          const input = inputOf(mounted);
          const description = mounted.part('description');

          expect(root.getAttribute('data-uni')).toBe('slider');
          expect(root.getAttribute('role')).toBe('group');
          expect(root.getAttribute('aria-labelledby')).toBe(label.id);
          expect(root.getAttribute('aria-describedby')).toBe(description.id);
          expect(label.tagName).toBe('SPAN');
          expect(label.hasAttribute('for')).toBe(false);

          expect(input.type).toBe('range');
          expect(input.id).not.toBe('');
          expect(input.getAttribute('min')).toBe('0');
          expect(input.getAttribute('max')).toBe('100');
          expect(input.getAttribute('step')).toBe('1');
          expect(input.getAttribute('aria-labelledby')).toBe(label.id);
          expect(input.hasAttribute('aria-label')).toBe(false);
          expect(input.getAttribute('aria-describedby')).toBe(description.id);
          expect(mounted.part('error').hidden).toBe(true);
        },
        PHASE,
      );

      scenario(
        'starts at the minimum without a value',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { minValue: 10, maxValue: 20 },
          });
          const input = inputOf(mounted);
          expect(mounted.state().value).toBe(10);
          expect(input.value).toBe('10');
          expect(input.getAttribute('aria-valuetext')).toBe('10');
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(0);
        },
        PHASE,
      );

      scenario(
        "names a range's thumbs Minimum and Maximum, then the label",
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Price', isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          const label = mounted.part('label');
          const input = inputOf(mounted);
          const endInput = endInputOf(mounted);

          expect(input.getAttribute('aria-label')).toBe('Minimum');
          expect(input.getAttribute('aria-labelledby')).toBe(
            `${input.id} ${label.id}`,
          );
          expect(endInput.getAttribute('aria-label')).toBe('Maximum');
          expect(endInput.getAttribute('aria-labelledby')).toBe(
            `${endInput.id} ${label.id}`,
          );
          expect(endInput.id).not.toBe(input.id);
          expect(endInput.getAttribute('aria-describedby')).toBe(
            mounted.part('description').id,
          );
          expect(mounted.state().value).toEqual([20, 80]);
        },
        PHASE,
      );

      scenario(
        'startThumbLabel and endThumbLabel rename the thumbs',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Dates', isRange: true }),
            props: {
              defaultValue: [20, 80],
              startThumbLabel: 'From',
              endThumbLabel: 'To',
            },
          });
          expect(inputOf(mounted).getAttribute('aria-label')).toBe('From');
          expect(endInputOf(mounted).getAttribute('aria-label')).toBe('To');
        },
        PHASE,
      );

      scenario(
        'bounds each range input by the other thumb, less the gap',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Price', isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          const input = inputOf(mounted);
          const endInput = endInputOf(mounted);
          expect([input.min, input.max]).toEqual(['0', '80']);
          expect([endInput.min, endInput.max]).toEqual(['20', '100']);
          expect([input.value, endInput.value]).toEqual(['20', '80']);

          await mounted.setProps({ minStepsBetweenThumbs: 5 });
          expect(input.max).toBe('75');
          expect(endInput.min).toBe('25');
        },
        PHASE,
      );

      scenario(
        'places the thumbs and the fill with CSS variables',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 25 },
          });
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(25);
          expect(percent(mounted.part('root'), '--slider-start')).toBe(0);
          expect(percent(mounted.part('root'), '--slider-end')).toBe(25);
        },
        PHASE,
      );

      scenario(
        "places a range's thumbs, and its fill between them",
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80], minValue: 0, maxValue: 200 },
          });
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(10);
          expect(percent(mounted.part('endThumb'), '--slider-position')).toBe(
            40,
          );
          expect(percent(mounted.part('root'), '--slider-start')).toBe(10);
          expect(percent(mounted.part('root'), '--slider-end')).toBe(40);
        },
        PHASE,
      );

      scenario(
        'writes the value text into the output, and links it to the inputs',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ hasOutput: true }),
            props: { defaultValue: 50 },
          });
          const output = mounted.part('output');
          expect(output.textContent).toBe('50');
          expect(output.getAttribute('for')).toBe(inputOf(mounted).id);
          expect(output.getAttribute('aria-live')).toBe('off');
        },
        PHASE,
      );

      scenario(
        "writes a range's text as one range",
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Price', isRange: true, hasOutput: true }),
            props: { defaultValue: [20, 80], ...PRICE },
          });
          const output = mounted.part('output');
          expect(plain(output.textContent)).toBe('$20 – $80');
          expect(output.getAttribute('for')).toBe(
            `${inputOf(mounted).id} ${endInputOf(mounted).id}`,
          );
          expect(inputOf(mounted).getAttribute('aria-valuetext')).toBe('$20');
          expect(endInputOf(mounted).getAttribute('aria-valuetext')).toBe(
            '$80',
          );
        },
        PHASE,
      );

      scenario(
        "lays each input invisibly over its thumb, out of the pointer's way",
        async ({ mount }) => {
          const mounted = await mount({ template: page() });
          const style = getComputedStyle(inputOf(mounted));
          expect(style.position).toBe('absolute');
          expect(style.opacity).toBe('0');
          expect(style.pointerEvents).toBe('none');
          const input = inputOf(mounted).getBoundingClientRect();
          const thumb = mounted.part('thumb').getBoundingClientRect();
          expect([input.width, input.height]).toEqual([
            thumb.width,
            thumb.height,
          ]);
        },
        PHASE,
      );

      scenario(
        'turns touch scrolling off on the track and the thumbs',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          expect(mounted.part('track').style.touchAction).toBe('none');
          expect(mounted.part('thumb').style.touchAction).toBe('none');
          expect(mounted.part('endThumb').style.touchAction).toBe('none');
        },
        PHASE,
      );

      scenario(
        'never links a label element with for',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ labelTag: 'label' }),
            props: { labelElementType: 'label' },
          });
          const label = mounted.part('label');
          expect(label.hasAttribute('for')).toBe(false);
          expect(inputOf(mounted).getAttribute('aria-labelledby')).toBe(
            label.id,
          );
        },
        PHASE,
      );

      scenario(
        "keeps the consumer's ids, and every reference follows them",
        async ({ mount }) => {
          const mounted = await mount({
            template: page({
              label: 'Price',
              labelId: 'price-label',
              isRange: true,
              inputId: 'low',
              hasOutput: true,
            }),
            props: { defaultValue: [20, 80] },
          });
          const input = inputOf(mounted);
          const endInput = endInputOf(mounted);
          expect(input.id).toBe('low');
          expect(input.getAttribute('aria-labelledby')).toBe('low price-label');
          expect(mounted.part('root').getAttribute('aria-labelledby')).toBe(
            'price-label',
          );
          expect(mounted.part('output').getAttribute('for')).toBe(
            `low ${endInput.id}`,
          );
        },
        PHASE,
      );
    });

    group('value text', () => {
      scenario(
        'formats the value for the locale',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ lang: 'de-DE', hasOutput: true }),
            props: { maxValue: 2000, step: 0.5, defaultValue: 1234.5 },
          });
          expect(inputOf(mounted).getAttribute('aria-valuetext')).toBe(
            '1.234,5',
          );
          expect(mounted.part('output').textContent).toBe('1.234,5');
          expect(inputOf(mounted).value).toBe('1234.5');
        },
        PHASE,
      );

      scenario(
        'the locale prop wins over the page language',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: {
              maxValue: 2000,
              defaultValue: 1234,
              locale: 'de-DE',
            },
          });
          expect(inputOf(mounted).getAttribute('aria-valuetext')).toBe('1.234');
        },
        PHASE,
      );

      scenario(
        "shows at least as many decimals as the step's",
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { maxValue: 0.01, step: 0.0001, defaultValue: 0.0005 },
          });
          expect(inputOf(mounted).getAttribute('aria-valuetext')).toBe(
            '0.0005',
          );
        },
        PHASE,
      );

      scenario(
        'shows a value from props off the step or the bounds as it would be kept, and reports nothing',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 33.4 },
            events: EVENTS,
          });
          const input = inputOf(mounted);
          expect(input.getAttribute('aria-valuetext')).toBe('33');
          expect(input.value).toBe('33');
          expect(mounted.state().value).toBe(33);

          await mounted.setProps({ value: 150 });
          expect(input.getAttribute('aria-valuetext')).toBe('100');
          expect(mounted.state().value).toBe(100);
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'keeps a range from props sorted',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { value: [80, 20] },
            events: EVENTS,
          });
          expect(mounted.state().value).toEqual([20, 80]);
          expect([inputOf(mounted).value, endInputOf(mounted).value]).toEqual([
            '20',
            '80',
          ]);
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );
    });

    group('states', () => {
      scenario(
        'vertical: aria-orientation, and data-orientation on every part',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isVertical: true, isRange: true }),
            props: { orientation: 'vertical', defaultValue: [20, 80] },
          });
          expect(inputOf(mounted).getAttribute('aria-orientation')).toBe(
            'vertical',
          );
          expect(endInputOf(mounted).getAttribute('aria-orientation')).toBe(
            'vertical',
          );
          for (const name of partsOf(mounted, true)) {
            expect(
              mounted.part(name).getAttribute('data-orientation'),
              name,
            ).toBe('vertical');
          }
        },
        PHASE,
      );

      scenario(
        'horizontal by default, on every part',
        async ({ mount }) => {
          const mounted = await mount({ template: page() });
          for (const name of partsOf(mounted, false)) {
            expect(
              mounted.part(name).getAttribute('data-orientation'),
              name,
            ).toBe('horizontal');
          }
        },
        PHASE,
      );

      scenario(
        'disabled: the inputs are disabled, data-disabled on every part',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80], isDisabled: true },
          });
          expect(inputOf(mounted).disabled).toBe(true);
          expect(endInputOf(mounted).disabled).toBe(true);
          expectOnEveryPart(mounted, 'data-disabled', true, true);
          expect(mounted.state().isDisabled).toBe(true);

          await mounted.setProps({ isDisabled: false });
          expect(inputOf(mounted).disabled).toBe(false);
          expectOnEveryPart(mounted, 'data-disabled', false, true);
        },
        PHASE,
      );

      scenario(
        'read-only: aria-readonly on the inputs, data-readonly on every part',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { isReadOnly: true },
          });
          expect(inputOf(mounted).getAttribute('aria-readonly')).toBe('true');
          expect(inputOf(mounted).disabled).toBe(false);
          expectOnEveryPart(mounted, 'data-readonly', true);
          expect(mounted.state().isReadOnly).toBe(true);
        },
        PHASE,
      );

      scenario(
        'required: aria-required on the inputs, data-required on every part',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { isRequired: true },
          });
          expect(inputOf(mounted).getAttribute('aria-required')).toBe('true');
          expect(inputOf(mounted).hasAttribute('required')).toBe(false);
          expectOnEveryPart(mounted, 'data-required', true);
          expect(mounted.state().isRequired).toBe(true);
        },
        PHASE,
      );

      scenario(
        'invalid: aria-invalid and the error on the inputs, data-invalid on every part',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80], isInvalid: true },
          });
          const error = mounted.part('error');
          expect(error.hidden).toBe(false);
          for (const input of [inputOf(mounted), endInputOf(mounted)]) {
            expect(input.getAttribute('aria-invalid')).toBe('true');
            expect(input.getAttribute('aria-describedby')).toBe(
              `${mounted.part('description').id} ${error.id}`,
            );
          }
          expectOnEveryPart(mounted, 'data-invalid', true, true);
          expect(mounted.state().isInvalid).toBe(true);
          expect(mounted.state().isErrorShown).toBe(true);
        },
        PHASE,
      );
    });

    group('keyboard', () => {
      scenario(
        'every arrow steps the value, Right and Up up, Left and Down down',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowLeft');
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          expect(changes(mounted)).toEqual([51, 52, 51, 50, 49]);
          expect(inputOf(mounted).value).toBe('49');
          expect(inputOf(mounted).getAttribute('aria-valuetext')).toBe('49');
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(49);
        },
        PHASE,
      );

      scenario(
        'every arrow works on a vertical slider too',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ isVertical: true }),
            props: { orientation: 'vertical', defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowLeft');
          await keyboard.press('ArrowLeft');
          expect(changes(mounted)).toEqual([51, 52, 51, 50, 49]);
        },
        PHASE,
      );

      scenario(
        'swaps Right and Left on a horizontal slider in a right-to-left page',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: rtlPage(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowLeft');
          await keyboard.press('ArrowLeft');
          await keyboard.press('ArrowUp');
          expect(changes(mounted)).toEqual([49, 50, 51, 52]);
        },
        PHASE,
      );

      scenario(
        'keeps Right up on a vertical slider in a right-to-left page',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: rtlPage({ isVertical: true }),
            props: { orientation: 'vertical', defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([51]);
        },
        PHASE,
      );

      scenario(
        'Shift with an arrow, Page Up and Page Down take a page step',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.down('Shift');
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          await keyboard.up('Shift');
          await keyboard.press('PageUp');
          await keyboard.press('PageDown');
          await keyboard.press('PageDown');
          expect(changes(mounted)).toEqual([60, 50, 40, 50, 40, 30]);
        },
        PHASE,
      );

      scenario(
        'the page step is a tenth of the range, on the step, and pageStep sets it',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 0, step: 3 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('PageUp');
          expect(lastOf(changes(mounted))).toBe(9);

          await mounted.setProps({ pageStep: 30 });
          await keyboard.press('PageUp');
          expect(lastOf(changes(mounted))).toBe(39);
        },
        PHASE,
      );

      scenario(
        'Home and End go to the bounds',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('End');
          await keyboard.press('Home');
          expect(changes(mounted)).toEqual([100, 0]);
        },
        PHASE,
      );

      scenario(
        "Home and End stop a range's thumb at the other, less the gap",
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80], minStepsBetweenThumbs: 10 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('End');
          expect(mounted.state().value).toEqual([70, 80]);
          await keyboard.press('Home');
          expect(mounted.state().value).toEqual([0, 80]);

          endInputOf(mounted).focus();
          await keyboard.press('Home');
          expect(mounted.state().value).toEqual([0, 10]);
          await keyboard.press('End');
          expect(changes(mounted)).toEqual([
            [70, 80],
            [0, 80],
            [0, 10],
            [0, 100],
          ]);
        },
        PHASE,
      );

      scenario(
        'thumbs meet but never cross, and a step that moves nothing reports nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [49, 50] },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([[50, 50]]);

          endInputOf(mounted).focus();
          await keyboard.press('ArrowLeft');
          expect(changes(mounted)).toEqual([[50, 50]]);
          expect(mounted.state().value).toEqual([50, 50]);
        },
        PHASE,
      );

      scenario(
        'a step never goes past the bounds',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 99 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowRight');
          await keyboard.press('PageUp');
          expect(changes(mounted)).toEqual([100]);
        },
        PHASE,
      );

      scenario(
        'steps with decimals land on the step exactly',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { maxValue: 1, step: 0.1, defaultValue: 0.2 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([0.3]);
          expect(inputOf(mounted).getAttribute('aria-valuetext')).toBe('0.3');
        },
        PHASE,
      );

      scenario(
        'prevents the keys it handles, so the native range never steps too',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
          });
          const keys = watchKeys(mounted);
          inputOf(mounted).focus();
          for (const key of [
            'ArrowRight',
            'ArrowUp',
            'PageUp',
            'Home',
            'End',
          ]) {
            await keyboard.press(key);
          }
          keys.stop();
          expect(keys.prevented()).toEqual([true, true, true, true, true]);
          expect(inputOf(mounted).value).toBe('100');
        },
        PHASE,
      );

      scenario(
        'read-only: the keys are prevented and nothing moves',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50, isReadOnly: true },
            events: EVENTS,
          });
          const keys = watchKeys(mounted);
          inputOf(mounted).focus();
          expect(document.activeElement).toBe(inputOf(mounted));
          await keyboard.press('ArrowRight');
          await keyboard.press('End');
          keys.stop();
          expect(keys.prevented()).toEqual([true, true]);
          expect(inputOf(mounted).value).toBe('50');
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Tab goes to the first thumb, then the end thumb, whatever the values',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [50, 50] },
          });
          byId(mounted, 'before').focus();
          await keyboard.tab();
          expect(document.activeElement).toBe(inputOf(mounted));
          await keyboard.tab();
          expect(document.activeElement).toBe(endInputOf(mounted));
          await keyboard.tab();
          expect(document.activeElement).toBe(byId(mounted, 'after'));
        },
        PHASE,
      );

      scenario(
        'each key press commits once it comes up',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.down('ArrowRight');
          expect(commits(mounted)).toEqual([]);
          await keyboard.up('ArrowRight');
          expect(commits(mounted)).toEqual([51]);
          await keyboard.press('ArrowRight');
          expect(commits(mounted)).toEqual([51, 52]);
        },
        PHASE,
      );

      scenario(
        'a held key drags: it repeats, and commits once on release',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.down('ArrowRight');
          await keyboard.down('ArrowRight');
          await keyboard.down('ArrowRight');
          expect(changes(mounted)).toEqual([51, 52, 53]);
          expect(commits(mounted)).toEqual([]);
          expect(mounted.state().isDragging).toBe(true);
          expect(mounted.part('thumb').hasAttribute('data-dragging')).toBe(
            true,
          );

          await keyboard.up('ArrowRight');
          expect(commits(mounted)).toEqual([53]);
          expect(mounted.state().isDragging).toBe(false);
          expect(mounted.part('thumb').hasAttribute('data-dragging')).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        'a held key commits when focus leaves before it comes up',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.down('ArrowRight');
          byId(mounted, 'after').focus();
          expect(commits(mounted)).toEqual([51]);
          await keyboard.up('ArrowRight');
          expect(commits(mounted)).toEqual([51]);
        },
        PHASE,
      );
    });

    group('pointer', () => {
      scenario(
        'a press on the track moves the thumb there at once, and commits on release',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          expect(changes(mounted)).toEqual([25]);
          expect(commits(mounted)).toEqual([]);
          expect(inputOf(mounted).value).toBe('25');
          expect(document.activeElement).toBe(inputOf(mounted));

          await pointer.up();
          expect(commits(mounted)).toEqual([25]);
        },
        PHASE,
      );

      scenario(
        'a press on the track keeps dragging the thumb, and commits once',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          await pointer.move(markAt(mounted, 75));
          expect(lastOf(changes(mounted))).toBe(75);
          expect(mounted.state().value).toBe(75);
          expect(commits(mounted)).toEqual([]);

          await pointer.up();
          expect(commits(mounted)).toEqual([75]);
        },
        PHASE,
      );

      scenario(
        'a thumb keeps its offset from the pointer, so it never jumps to it',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ hasGrip: true }),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          const grip = mounted.container.querySelector('.sl-grip')!;
          await pointer.down(grip);
          expect(changes(mounted)).toEqual([]);
          await pointer.move(markAt(mounted, 75));
          expect(mounted.state().value).toBe(72);

          await pointer.up();
          expect(commits(mounted)).toEqual([72]);
        },
        PHASE,
      );

      scenario(
        'a press on a thumb that never moves changes nothing',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.click(mounted.part('thumb'));
          expect(mounted.events).toEqual([]);
          expect(mounted.state().value).toBe(50);
        },
        PHASE,
      );

      scenario(
        'a drag goes on outside the slider, and stops at the bounds',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(mounted.part('thumb'));
          await pointer.move(byId(mounted, 'far'));
          expect(mounted.state().value).toBe(100);
          await pointer.move(byId(mounted, 'near'));
          expect(mounted.state().value).toBe(0);

          await pointer.up();
          expect(commits(mounted)).toEqual([0]);
        },
        PHASE,
      );

      scenario(
        'runs from the bottom on a vertical slider',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isVertical: true }),
            props: { orientation: 'vertical', defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          expect(mounted.state().value).toBe(25);
          await pointer.move(markAt(mounted, 80));
          expect(mounted.state().value).toBe(80);
          await pointer.up();
          expect(commits(mounted)).toEqual([80]);
        },
        PHASE,
      );

      scenario(
        'runs from the right in a right-to-left page',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: rtlPage(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          expect(mounted.state().value).toBe(25);
          await pointer.move(markAt(mounted, 70));
          expect(mounted.state().value).toBe(70);
          await pointer.up();
        },
        PHASE,
      );

      scenario(
        'in a range, a press on the track moves the nearest thumb and focuses it',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 40));
          await pointer.up();
          expect(mounted.state().value).toEqual([40, 80]);
          expect(document.activeElement).toBe(inputOf(mounted));

          await pointer.down(markAt(mounted, 70));
          await pointer.up();
          expect(mounted.state().value).toEqual([40, 70]);
          expect(document.activeElement).toBe(endInputOf(mounted));
          expect(commits(mounted)).toEqual([
            [40, 80],
            [40, 70],
          ]);
        },
        PHASE,
      );

      scenario(
        'the nearest thumb is by the distance before snapping',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 40], step: 10 },
            events: EVENTS,
          });
          // 31 is nearer 40; snapped to 30 it would be as near 20.
          await pointer.down(markAt(mounted, 31));
          await pointer.up();
          expect(mounted.state().value).toEqual([20, 30]);
        },
        PHASE,
      );

      scenario(
        'on stacked thumbs, the first move picks the thumb that follows',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [50, 50] },
            events: EVENTS,
          });
          await pointer.down(mounted.part('endThumb'));
          await pointer.move(markAt(mounted, 75));
          expect(mounted.state().value).toEqual([50, 75]);
          expect(document.activeElement).toBe(endInputOf(mounted));
          await pointer.up();
          expect(commits(mounted)).toEqual([[50, 75]]);
        },
        PHASE,
      );

      scenario(
        'on stacked thumbs, a first move down takes the first thumb',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [50, 50] },
            events: EVENTS,
          });
          await pointer.down(mounted.part('endThumb'));
          await pointer.move(markAt(mounted, 25));
          expect(mounted.state().value).toEqual([25, 50]);
          expect(document.activeElement).toBe(inputOf(mounted));
          await pointer.up();
        },
        PHASE,
      );

      scenario(
        'stacked thumbs at the maximum can still be pulled apart',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [100, 100] },
            events: EVENTS,
          });
          await pointer.down(mounted.part('endThumb'));
          await pointer.move(markAt(mounted, 75));
          expect(mounted.state().value).toEqual([75, 100]);
          await pointer.up();
        },
        PHASE,
      );

      scenario(
        'stacked thumbs at the minimum can still be pulled apart',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [0, 0] },
            events: EVENTS,
          });
          await pointer.down(mounted.part('thumb'));
          await pointer.move(markAt(mounted, 25));
          expect(mounted.state().value).toEqual([0, 25]);
          await pointer.up();
        },
        PHASE,
      );

      scenario(
        'a press on the track below stacked thumbs moves the first',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [50, 50] },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          await pointer.up();
          expect(mounted.state().value).toEqual([25, 50]);
          expect(document.activeElement).toBe(inputOf(mounted));
        },
        PHASE,
      );

      scenario(
        'a press on the track above stacked thumbs moves the second',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [50, 50] },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 75));
          await pointer.up();
          expect(mounted.state().value).toEqual([50, 75]);
          expect(document.activeElement).toBe(endInputOf(mounted));
        },
        PHASE,
      );

      scenario(
        'Escape during a drag puts the value back, and commits nothing',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(mounted.part('thumb'));
          await pointer.move(markAt(mounted, 75));
          expect(mounted.state().value).toBe(75);

          await keyboard.press('Escape');
          expect(mounted.state().value).toBe(50);
          expect(lastOf(changes(mounted))).toBe(50);
          expect(mounted.state().isDragging).toBe(false);
          await pointer.move(markAt(mounted, 25));
          expect(mounted.state().value).toBe(50);
          await pointer.up();
          expect(commits(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Escape after a press on the track puts back the value from before it',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          await pointer.move(markAt(mounted, 40));
          await keyboard.press('Escape');
          expect(mounted.state().value).toBe(50);
          await pointer.up();
          expect(commits(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'only the main button drags',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25), { button: 'right' });
          await pointer.move(markAt(mounted, 75));
          await pointer.up({ button: 'right' });
          expect(mounted.events).toEqual([]);
          expect(mounted.state().value).toBe(50);
        },
        PHASE,
      );

      scenario(
        'disabled or read-only, a press moves nothing',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50, isDisabled: true },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          await pointer.move(markAt(mounted, 75));
          await pointer.up();
          expect(mounted.events).toEqual([]);

          await mounted.setProps({ isDisabled: false, isReadOnly: true });
          await pointer.down(markAt(mounted, 25));
          await pointer.move(markAt(mounted, 75));
          await pointer.up();
          await pointer.down(mounted.part('thumb'));
          await pointer.move(markAt(mounted, 25));
          await pointer.up();
          expect(mounted.events).toEqual([]);
          expect(mounted.state().value).toBe(50);
        },
        PHASE,
      );

      scenario(
        'disabling it during a drag ends the drag as finished',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(mounted.part('thumb'));
          await pointer.move(markAt(mounted, 75));
          await mounted.setProps({ isDisabled: true });
          expect(mounted.state().isDragging).toBe(false);
          expect(mounted.state().value).toBe(75);
          expect(commits(mounted)).toEqual([75]);

          await pointer.move(markAt(mounted, 25));
          await pointer.up();
          expect(mounted.state().value).toBe(75);
          expect(commits(mounted)).toEqual([75]);
        },
        PHASE,
      );

      scenario(
        'making it read-only during a drag ends the drag as finished',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await pointer.down(mounted.part('thumb'));
          await pointer.move(markAt(mounted, 75));
          await mounted.setProps({ isReadOnly: true });
          expect(mounted.state().isDragging).toBe(false);
          expect(commits(mounted)).toEqual([75]);
          await pointer.move(markAt(mounted, 25));
          await pointer.up();
          expect(mounted.state().value).toBe(75);
        },
        PHASE,
      );

      scenario(
        'a drag shows on the dragged thumb, its input and every other part',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          await pointer.down(mounted.part('endThumb'));
          await pointer.move(markAt(mounted, 90));
          expect(mounted.state().isDragging).toBe(true);
          for (const name of [
            'root',
            'label',
            'track',
            'fill',
            'endThumb',
            'endInput',
            'description',
            'error',
          ]) {
            expect(mounted.part(name).hasAttribute('data-dragging'), name).toBe(
              true,
            );
          }
          expect(mounted.part('thumb').hasAttribute('data-dragging')).toBe(
            false,
          );
          expect(mounted.part('input').hasAttribute('data-dragging')).toBe(
            false,
          );

          await pointer.up();
          expect(mounted.state().isDragging).toBe(false);
          expectOnEveryPart(mounted, 'data-dragging', false, true);
        },
        PHASE,
      );

      scenario(
        'hovering a thumb shows on it and its input',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          await pointer.move(mounted.part('thumb'));
          expect(mounted.part('thumb').hasAttribute('data-hovered')).toBe(true);
          expect(mounted.part('input').hasAttribute('data-hovered')).toBe(true);
          expect(mounted.part('endThumb').hasAttribute('data-hovered')).toBe(
            false,
          );

          await pointer.move(byId(mounted, 'far'));
          expect(mounted.part('thumb').hasAttribute('data-hovered')).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        "a phone screen reader's adjustment sets the value and commits",
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
            events: EVENTS,
          });
          adjust(endInputOf(mounted), '90');
          expect(changes(mounted)).toEqual([[20, 90]]);
          expect(commits(mounted)).toEqual([[20, 90]]);
          expect(mounted.state().value).toEqual([20, 90]);
          expect(endInputOf(mounted).getAttribute('aria-valuetext')).toBe('90');
        },
        PHASE,
      );

      scenario(
        "a screen reader's adjustment past a limit of the owner commits what the owner sets",
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 50 },
            events: EVENTS,
          });
          adjust(inputOf(mounted), '82');
          // Right after, as an app that sets its state in the event.
          await mounted.setProps({ value: 55 });
          await settle();
          expect(changes(mounted)).toEqual([82]);
          expect(commits(mounted)).toEqual([55]);

          adjust(inputOf(mounted), '52');
          await mounted.setProps({ value: 52 });
          await settle();
          expect(commits(mounted)).toEqual([55, 52]);

          // Refused: the owner keeps its value, and later sets another.
          adjust(inputOf(mounted), '90');
          await mounted.setProps({ value: 52 });
          await new Promise((resolve) => setTimeout(resolve, 300));
          await mounted.setProps({ value: 30 });
          await settle();
          expect(commits(mounted)).toEqual([55, 52]);
        },
        AT_ONCE,
      );

      scenario(
        "read-only, a phone screen reader's adjustment is put back",
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50, isReadOnly: true },
            events: EVENTS,
          });
          adjust(inputOf(mounted), '60');
          await settle();
          expect(inputOf(mounted).value).toBe('50');
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a touch drags a thumb',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await touch.down(mounted.part('thumb'));
          await touch.move(markAt(mounted, 75));
          expect(mounted.state().value).toBe(75);
          await touch.up();
          expect(commits(mounted)).toEqual([75]);
        },
        TOUCH,
      );

      scenario(
        'a tap on the track moves the thumb there',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
            events: EVENTS,
          });
          await touch.tap(markAt(mounted, 25));
          expect(mounted.state().value).toBe(25);
          expect(commits(mounted)).toEqual([25]);
        },
        TOUCH,
      );
    });

    group('focus', () => {
      scenario(
        'a press on a thumb focuses its input, without a focus ring',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          await pointer.click(mounted.part('endThumb'));
          const endInput = endInputOf(mounted);
          expect(document.activeElement).toBe(endInput);
          expect(mounted.state().focusedThumb).toBe(1);
          expect(mounted.part('endThumb').hasAttribute('data-focused')).toBe(
            true,
          );
          expect(endInput.hasAttribute('data-focused')).toBe(true);
          expect(endInput.hasAttribute('data-focus-visible')).toBe(false);
          expect(mounted.part('root').hasAttribute('data-focus-within')).toBe(
            true,
          );
          expect(mounted.part('thumb').hasAttribute('data-focused')).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        'a press on the label focuses the first thumb, with a focus ring',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ label: 'Price', isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          await pointer.click(mounted.part('label'));
          const input = inputOf(mounted);
          expect(document.activeElement).toBe(input);
          expect(mounted.state().focusedThumb).toBe(0);
          expect(input.hasAttribute('data-focus-visible')).toBe(true);
          expect(mounted.part('thumb').hasAttribute('data-focus-visible')).toBe(
            true,
          );
        },
        PHASE,
      );

      scenario(
        'Tab shows the focus ring on the thumb, and focus within on every part',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: 50 },
          });
          byId(mounted, 'before').focus();
          await keyboard.tab();
          expect(mounted.part('thumb').hasAttribute('data-focus-visible')).toBe(
            true,
          );
          expect(inputOf(mounted).hasAttribute('data-focus-visible')).toBe(
            true,
          );
          expectOnEveryPart(mounted, 'data-focus-within', true);
          expectOnEveryPart(mounted, 'data-focus-visible', true);

          await keyboard.tab();
          expectOnEveryPart(mounted, 'data-focus-within', false);
          expectOnEveryPart(mounted, 'data-focus-visible', false);
          expect(mounted.state().focusedThumb).toBe(null);
        },
        PHASE,
      );

      scenario(
        'focusedThumb follows focus between the thumbs',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          expect(mounted.state().focusedThumb).toBe(null);
          byId(mounted, 'before').focus();
          await keyboard.tab();
          expect(mounted.state().focusedThumb).toBe(0);
          await keyboard.tab();
          expect(mounted.state().focusedThumb).toBe(1);
          expect(mounted.part('endThumb').hasAttribute('data-focused')).toBe(
            true,
          );
          expect(mounted.part('thumb').hasAttribute('data-focused')).toBe(
            false,
          );
        },
        PHASE,
      );
    });

    group('forms', () => {
      scenario(
        'each input submits under the name, a range twice',
        async ({ mount }) => {
          const mounted = await mount({
            template: formPage({ isRange: true }),
            props: { defaultValue: [20, 80], name: 'price' },
          });
          const form = mounted.container.querySelector('form')!;
          expect(new FormData(form).getAll('price')).toEqual(['20', '80']);
          expect(inputOf(mounted).name).toBe('price');
          expect(endInputOf(mounted).name).toBe('price');
        },
        PHASE,
      );

      scenario(
        'one thumb submits its number, and without a name nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: formPage(),
            props: { defaultValue: 50, name: 'volume' },
          });
          const form = mounted.container.querySelector('form')!;
          expect(new FormData(form).getAll('volume')).toEqual(['50']);
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          expect(new FormData(form).getAll('volume')).toEqual(['51']);

          await mounted.setProps({ name: undefined });
          expect(inputOf(mounted).hasAttribute('name')).toBe(false);
          expect([...new FormData(form).keys()]).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a disabled slider submits nothing',
        async ({ mount }) => {
          const mounted = await mount({
            template: formPage(),
            props: { defaultValue: 50, name: 'volume', isDisabled: true },
          });
          const form = mounted.container.querySelector('form')!;
          expect(new FormData(form).getAll('volume')).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a reset puts back the default, and commits nothing',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: formPage(),
            props: { defaultValue: 30, name: 'volume' },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          expect(commits(mounted)).toEqual([31]);

          await reset(mounted, pointer);
          await expect.poll(() => inputOf(mounted).value).toBe('30');
          await settle();
          expect(inputOf(mounted).value).toBe('30');
          expect(mounted.state().value).toBe(30);
          expect(changes(mounted)).toEqual([31, 30]);
          expect(commits(mounted)).toEqual([31]);
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(30);
        },
        PHASE,
      );

      scenario(
        'a reset puts back a range and both inputs',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: formPage({ isRange: true }),
            props: { defaultValue: [20, 80], name: 'price' },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 40));
          await pointer.up();
          await pointer.down(markAt(mounted, 70));
          await pointer.up();
          expect(mounted.state().value).toEqual([40, 70]);

          await reset(mounted, pointer);
          await expect
            .poll(() => [inputOf(mounted).value, endInputOf(mounted).value])
            .toEqual(['20', '80']);
          await settle();
          expect([inputOf(mounted).value, endInputOf(mounted).value]).toEqual([
            '20',
            '80',
          ]);
          expect([inputOf(mounted).max, endInputOf(mounted).min]).toEqual([
            '80',
            '20',
          ]);
          expect(lastOf(changes(mounted))).toEqual([20, 80]);
        },
        PHASE,
      );

      scenario(
        'a reset asks a controlled slider for the value it mounted with',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: formPage(),
            props: { value: 40 },
            events: EVENTS,
          });
          await mounted.setProps({ value: 60 });
          await reset(mounted, pointer);
          await expect.poll(() => changes(mounted)).toEqual([40]);
          await settle();
          // Still the controlled value until the consumer takes it.
          expect(inputOf(mounted).value).toBe('60');
          expect(commits(mounted)).toEqual([]);

          await mounted.setProps({ value: 40 });
          expect(inputOf(mounted).value).toBe('40');
        },
        PHASE,
      );
    });

    group('a reset with a change still unanswered', () => {
      const start = async (
        mount: Parameters<Parameters<typeof scenario>[1]>[0]['mount'],
      ) => {
        const mounted = await mount({
          template: formPage(),
          props: { value: 20 },
          events: EVENTS,
        });
        adjust(inputOf(mounted), '30');
        expect(changes(mounted)).toEqual([30]);
        return mounted;
      };

      scenario(
        'is asked for once, and wins over that change',
        async ({ mount }) => {
          const mounted = await start(mount);
          formOf(mounted).reset();
          // The app holds that value still, and the change is on its way to it.
          await expect.poll(() => changes(mounted)).toEqual([30, 20]);
          formOf(mounted).reset();
          await wait(50);
          expect(changes(mounted)).toEqual([30, 20]);
          for (const value of [30, 20]) await mounted.setProps({ value });
          expect(inputOf(mounted).value).toBe('20');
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
          expect(changes(mounted)).toEqual([30]);
          expect(inputOf(mounted).value).toBe('20');
        },
        LATE_RESET,
      );
    });

    group('controlled', () => {
      scenario(
        'a controlled value moves only when the consumer passes it back',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 50 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([51]);
          expect(inputOf(mounted).value).toBe('50');
          expect(inputOf(mounted).getAttribute('aria-valuetext')).toBe('50');
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(50);

          await pointer.down(markAt(mounted, 25));
          await pointer.up();
          expect(lastOf(changes(mounted))).toBe(25);
          expect(inputOf(mounted).value).toBe('50');

          await mounted.setProps({ value: 25 });
          expect(inputOf(mounted).value).toBe('25');
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(25);
        },
        PHASE,
      );

      scenario(
        'a press and a key commit once their value arrives, after their end',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 20 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 75));
          await pointer.up();
          expect(commits(mounted)).toEqual([]);
          await mounted.setProps({ value: 75 });
          expect(commits(mounted)).toEqual([75]);

          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          expect(commits(mounted)).toEqual([75]);
          await mounted.setProps({ value: 76 });
          expect(commits(mounted)).toEqual([75, 76]);
          // Set by the owner on its own: no change of a person's.
          await mounted.setProps({ value: 75 });
          await mounted.setProps({ value: 76 });
          expect(commits(mounted)).toEqual([75, 76]);
        },
        LATE,
      );

      scenario(
        'a drag whose steps arrive one by one after its end commits the last',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 0 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          await pointer.move(markAt(mounted, 50));
          await pointer.move(markAt(mounted, 75));
          await pointer.up();
          const steps = changes(mounted);
          expect(steps[0]).toBe(25);
          expect(lastOf(steps)).toBe(75);
          expect(steps.length).toBeGreaterThan(2);
          for (const step of steps) {
            expect(commits(mounted)).toEqual([]);
            await mounted.setProps({ value: step as number });
          }
          expect(commits(mounted)).toEqual([75]);
        },
        LATE,
      );

      scenario(
        'a drag commits what it reached at its end, then its last value',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 0 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 25));
          await pointer.move(markAt(mounted, 50));
          await mounted.setProps({ value: 50 });
          await pointer.move(markAt(mounted, 75));
          await pointer.up();
          // An owner with a limit of its own stays here.
          expect(commits(mounted)).toEqual([50]);
          await mounted.setProps({ value: 75 });
          expect(commits(mounted)).toEqual([50, 75]);
        },
        LATE,
      );

      scenario(
        'after Escape in a next gesture, what shows is what was committed last',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 0 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 75));
          await pointer.up();
          // Its answer comes after the next press, and before that one moves.
          await pointer.down(mounted.part('thumb'));
          await mounted.setProps({ value: 75 });
          expect(commits(mounted)).toEqual([75]);
          await pointer.move(markAt(mounted, 25));
          await mounted.setProps({ value: lastOf(changes(mounted)) as number });
          await keyboard.press('Escape');
          await pointer.up();
          expect(lastOf(changes(mounted))).toBe(75);
          await mounted.setProps({ value: 75 });
          expect(commits(mounted)).toEqual([75]);

          // Nothing was asked for, so there is nothing to put back.
          await pointer.down(markAt(mounted, 50));
          await pointer.up();
          await pointer.down(mounted.part('thumb'));
          await keyboard.press('Escape');
          await pointer.up();
          expect(lastOf(changes(mounted))).toBe(50);
          await mounted.setProps({ value: 50 });
          expect(commits(mounted)).toEqual([75, 50]);
        },
        LATE,
      );

      scenario(
        'Escape goes back to a change that is unanswered, for a second',
        async ({ mount, keyboard, pointer }) => {
          /** A key, and a press that drags; `null` once that took too long. */
          const act = async (isLater: boolean) => {
            const mounted = await mount({
              template: page(),
              props: { value: 20 },
              events: EVENTS,
            });
            inputOf(mounted).focus();
            const from = performance.now();
            await keyboard.press('ArrowRight');
            if (isLater) await wait(1100);
            await pointer.down(markAt(mounted, 75));
            if (isLater || performance.now() - from < 900) return mounted;
            await pointer.up();
            return null;
          };
          for (const isLater of [false, true]) {
            let mounted: MountedSlider | null = null;
            // A page can stall, and the second is over: then once more.
            for (let tries = 0; !mounted && tries < 5; tries += 1) {
              mounted = await act(isLater);
            }
            if (!mounted) throw new Error('No key and press within 900 ms.');
            await keyboard.press('Escape');
            await pointer.up();
            // The person took back the drag, and not the key before it. Later,
            // the owner has refused the key: asked for again, it would refuse
            // again, and the drag could stay.
            const back = isLater ? 20 : 21;
            expect(changes(mounted)).toEqual([21, 75, back]);
            for (const value of [21, 75, back]) {
              await mounted.setProps({ value });
            }
            expect(lastOf(commits(mounted)) ?? 20).toBe(back);
          }
        },
        UNANSWERED,
      );

      scenario(
        'a thumb leaves what was asked for on the other one, for a second',
        async ({ mount }) => {
          const start = async (value = [20, 80]) => {
            const mounted = await mount({
              template: page({ isRange: true }),
              props: { value },
              events: EVENTS,
            });
            adjust(inputOf(mounted), '30');
            return mounted;
          };
          const next = (mounted: MountedSlider) => {
            mounted.clearEvents();
            adjust(endInputOf(mounted), '60');
            return changes(mounted);
          };

          const late = await start();
          expect(next(late)).toEqual([[30, 60]]);

          // An owner that refuses the 30 is asked for it no longer.
          const refused = await start();
          await wait(1100);
          expect(next(refused)).toEqual([[20, 60]]);

          // Whatever the owner sets for the thumb is its answer.
          const answered = await start();
          await answered.setProps({ value: [25, 80] });
          expect(next(answered)).toEqual([[25, 60]]);
        },
        UNANSWERED,
      );

      scenario(
        'an unanswered thumb is left alone once focus left the slider',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { value: [20, 80] },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          adjust(inputOf(mounted), '30');
          // The other thumb is still in the slider.
          endInputOf(mounted).focus();
          adjust(endInputOf(mounted), '60');
          expect(lastOf(changes(mounted))).toEqual([30, 60]);
          endInputOf(mounted).blur();
          endInputOf(mounted).focus();
          adjust(endInputOf(mounted), '70');
          expect(lastOf(changes(mounted))).toEqual([20, 70]);
        },
        UNANSWERED,
      );

      scenario(
        'a value that the owner replaces by another is not committed',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 20 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 75));
          await pointer.up();
          await mounted.setProps({ value: 40 });
          await mounted.setProps({ value: 75 });
          expect(commits(mounted)).toEqual([]);
        },
        LATE,
      );

      scenario(
        'a new change takes the place of one that waits, a mere press does not',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 0 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 75));
          await pointer.up();
          // Asks for nothing.
          await pointer.down(mounted.part('thumb'));
          await pointer.up();
          expect(changes(mounted)).toEqual([75]);
          await mounted.setProps({ value: 75 });
          expect(commits(mounted)).toEqual([75]);

          await pointer.down(markAt(mounted, 25));
          await pointer.up();
          await pointer.down(markAt(mounted, 50));
          await pointer.up();
          await mounted.setProps({ value: 25 });
          expect(commits(mounted)).toEqual([75]);
          await mounted.setProps({ value: 50 });
          expect(commits(mounted)).toEqual([75, 50]);
        },
        LATE,
      );

      scenario(
        'reports the value in the shape it came in',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
            events: EVENTS,
          });
          endInputOf(mounted).focus();
          await keyboard.press('ArrowLeft');
          expect(changes(mounted)).toEqual([[20, 79]]);
          expect(commits(mounted)).toEqual([[20, 79]]);
          expect(mounted.state().value).toEqual([20, 79]);
        },
        PHASE,
      );

      // #640: the value a drag starts from needn't be on a step.
      for (const { value, step } of [
        { value: 37.5, step: 1 },
        { value: 33, step: 10 },
      ]) {
        scenario(
          `Escape during a drag asks for ${value} again, with a step of ${step}`,
          async ({ mount, pointer, keyboard }) => {
            const mounted = await mount({
              template: page(),
              props: { value, step },
              events: EVENTS,
            });
            await pointer.down(mounted.part('thumb'));
            await pointer.move(markAt(mounted, 70));
            await mounted.setProps({ value: 70 });
            await keyboard.press('Escape');
            await pointer.up();
            expect(lastOf(changes(mounted))).toBe(value);
            expect(commits(mounted)).toEqual([]);
          },
          PHASE,
        );
      }

      scenario(
        'Escape takes a press back while the consumer has not answered it',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 20 },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 75));
          await keyboard.press('Escape');
          await keyboard.press('Escape');
          await pointer.up();
          expect(changes(mounted)).toEqual([75, 20]);
          expect(commits(mounted)).toEqual([]);

          await mounted.setProps({ value: 75 });
          await mounted.setProps({ value: 20 });
          expect(inputOf(mounted).value).toBe('20');
        },
        PHASE,
      );

      scenario(
        'a key back to the value is reported while the consumer has not answered',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { value: 0 },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press('Home');
          expect(changes(mounted)).toEqual([]);
          await keyboard.press('End');
          await keyboard.press('Home');
          expect(changes(mounted)).toEqual([100, 0]);
        },
        PHASE,
      );
    });

    group('render counts', () => {
      scenario(
        'hover, focus, keys, presses and drags render nothing',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page({ isRange: true, hasOutput: true }),
            props: { defaultValue: [20, 80] },
          });
          const before = mounted.renderCount();
          await pointer.move(mounted.part('thumb'));
          await pointer.down(mounted.part('thumb'));
          await pointer.move(markAt(mounted, 40));
          await pointer.up();
          await pointer.down(markAt(mounted, 70));
          await pointer.move(markAt(mounted, 60));
          await pointer.up();
          await keyboard.press('ArrowLeft');
          await keyboard.down('ArrowLeft');
          await keyboard.down('ArrowLeft');
          await keyboard.up('ArrowLeft');
          await pointer.click(mounted.part('label'));
          expect(mounted.state().value).toEqual([40, 57]);
          expect(plain(mounted.part('output').textContent)).toBe('40–57');
          expect(mounted.renderCount()).toBe(before);
        },
        PHASE,
      );
    });

    group('spoken output', () => {
      scenario(
        'reads one thumb as a slider named by the label',
        async ({ mount, spoken }) => {
          await mount({
            template: page({ hasDescription: false }),
            props: { defaultValue: 50 },
          });
          expect(await spoken()).toContain(
            'slider, Volume, orientated horizontally, max value 100, min value 0, current value 50',
          );
        },
        PHASE,
      );

      scenario(
        "reads a range's thumbs with their own bounds, and its group",
        async ({ mount, spoken }) => {
          await mount({
            template: page({
              label: 'Price',
              isRange: true,
              hasDescription: false,
            }),
            props: { defaultValue: [20, 80], ...PRICE },
          });
          const phrases = await spoken();
          expect(phrases).toContain('group, Price');
          expect(phrases).toContain(
            'slider, Minimum Price, orientated horizontally, max value 80, min value 0, current value $20',
          );
          expect(phrases).toContain(
            'slider, Maximum Price, orientated horizontally, max value 100, min value 20, current value $80',
          );
        },
        PHASE,
      );

      scenario(
        'reads the output as a status with the range',
        async ({ mount, spoken }) => {
          await mount({
            template: page({
              label: 'Price',
              isRange: true,
              hasOutput: true,
              hasDescription: false,
            }),
            props: { defaultValue: [20, 80], ...PRICE },
          });
          const phrases = (await spoken()).map(plain);
          const status = phrases.indexOf('status');
          expect(status).toBeGreaterThan(-1);
          expect(phrases[status + 1]).toBe('$20 – $80');
        },
        PHASE,
      );

      scenario(
        'reads read only before the value',
        async ({ mount, spoken }) => {
          await mount({
            template: page({ hasDescription: false }),
            props: { defaultValue: 50, isReadOnly: true },
          });
          const phrases = await spoken();
          expect(
            phrases.some(
              (phrase) =>
                phrase.startsWith('slider, Volume') &&
                phrase.endsWith('min value 0, read only, current value 50'),
            ),
            phrases.join(' / '),
          ).toBe(true);
        },
        PHASE,
      );

      scenario(
        'reads a vertical slider as vertical, and disabled',
        async ({ mount, spoken }) => {
          await mount({
            template: page({ isVertical: true, hasDescription: false }),
            props: {
              orientation: 'vertical',
              defaultValue: 50,
              isDisabled: true,
            },
          });
          const phrases = await spoken();
          expect(
            phrases.some(
              (phrase) =>
                phrase.startsWith('slider, Volume, ') &&
                phrase.includes('orientated vertically') &&
                phrase.endsWith('min value 0, disabled, current value 50'),
            ),
            phrases.join(' / '),
          ).toBe(true);
        },
        PHASE,
      );

      scenario(
        'announces nothing as the value changes',
        async ({ mount, keyboard, listen }) => {
          const mounted = await mount({
            template: page({ hasOutput: true }),
            props: { defaultValue: 50 },
          });
          const heard = await listen();
          inputOf(mounted).focus();
          await keyboard.press('ArrowRight');
          await settle();
          expect(await heard()).toEqual([]);
        },
        PHASE,
      );
    });

    group('any number of thumbs', () => {
      scenario(
        'renders a thumb and an input per value by index, each bounded by its neighbours',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Levels', thumbs: 3 }),
            props: { defaultValue: [20, 50, 80] },
          });
          expect(mounted.state().value).toEqual([20, 50, 80]);
          expect(inputValues(mounted, 3)).toEqual(['20', '50', '80']);
          expect(boundsOf(mounted, 3)).toEqual([
            ['0', '50'],
            ['20', '80'],
            ['50', '100'],
          ]);
          const ids = [0, 1, 2].map((index) => inputAt(mounted, index).id);
          expect(ids).not.toContain('');
          expect(new Set(ids).size).toBe(3);
          for (const index of [0, 1, 2]) {
            const input = inputAt(mounted, index);
            expect(input.type).toBe('range');
            expect(input.getAttribute('step')).toBe('1');
            expect(input.getAttribute('aria-describedby')).toBe(
              mounted.part('description').id,
            );
            expect(thumbAt(mounted, index).style.touchAction).toBe('none');
            const style = getComputedStyle(input);
            expect([
              style.position,
              style.opacity,
              style.pointerEvents,
            ]).toEqual(['absolute', '0', 'none']);
          }
          expect(inputAt(mounted, 1).getAttribute('aria-valuetext')).toBe('50');

          await mounted.setProps({ minStepsBetweenThumbs: 5 });
          expect(boundsOf(mounted, 3)).toEqual([
            ['0', '45'],
            ['25', '75'],
            ['55', '100'],
          ]);
        },
        THUMBS,
      );

      scenario(
        'places every thumb, and each position by index on the root',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80], maxValue: 200 },
          });
          const root = mounted.part('root');
          expect(
            [0, 1, 2].map((index) =>
              percent(thumbAt(mounted, index), '--slider-position'),
            ),
          ).toEqual([10, 25, 40]);
          expect(
            [0, 1, 2].map((index) =>
              percent(root, `--slider-position-${index}`),
            ),
          ).toEqual([10, 25, 40]);
          expect(percent(root, '--slider-start')).toBe(10);
          expect(percent(root, '--slider-end')).toBe(40);
        },
        THUMBS,
      );

      scenario(
        'sets each position by index on the root for one thumb and a pair too',
        async ({ mount }) => {
          const one = await mount({
            template: page(),
            props: { defaultValue: 25 },
          });
          expect(percent(one.part('root'), '--slider-position-0')).toBe(25);

          const pair = await mount({
            template: page({ isRange: true }),
            props: { defaultValue: [20, 80] },
          });
          expect(percent(pair.part('root'), '--slider-position-0')).toBe(20);
          expect(percent(pair.part('root'), '--slider-position-1')).toBe(80);
        },
        THUMBS,
      );

      scenario(
        'names each thumb from thumbLabels, then the label',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Levels', thumbs: 3 }),
            props: {
              defaultValue: [20, 50, 80],
              thumbLabels: ['Low', 'Medium', 'High'],
            },
          });
          const label = mounted.part('label');
          ['Low', 'Medium', 'High'].forEach((name, index) => {
            const input = inputAt(mounted, index);
            expect(input.getAttribute('aria-label')).toBe(name);
            expect(input.getAttribute('aria-labelledby')).toBe(
              `${input.id} ${label.id}`,
            );
          });
        },
        THUMBS,
      );

      scenario(
        'labels three thumbs without names by the label alone, and warns in development',
        async ({ mount }) => {
          const spy = vi
            .spyOn(console, 'warn')
            .mockImplementation(() => undefined);
          try {
            const mounted = await mount({
              template: page({ label: 'Levels', thumbs: 3 }),
              props: { defaultValue: [20, 50, 80] },
            });
            const label = mounted.part('label');
            for (const index of [0, 1, 2]) {
              const input = inputAt(mounted, index);
              expect(input.hasAttribute('aria-label')).toBe(false);
              expect(input.getAttribute('aria-labelledby')).toBe(label.id);
            }
            const messages = spy.mock.calls.map((call) => String(call[0]));
            expect(
              messages.some(
                (message) =>
                  message.includes('slider') && message.includes('thumbLabels'),
              ),
              messages.join(' / '),
            ).toBe(true);
          } finally {
            spy.mockRestore();
          }
        },
        THUMBS,
      );

      scenario(
        'thumbLabels names one thumb, and wins over a pair’s thumb labels',
        async ({ mount }) => {
          const one = await mount({
            template: page({ label: 'Volume' }),
            props: { defaultValue: 50, thumbLabels: ['Master'] },
          });
          const input = inputOf(one);
          expect(input.getAttribute('aria-label')).toBe('Master');
          expect(input.getAttribute('aria-labelledby')).toBe(
            `${input.id} ${one.part('label').id}`,
          );

          const pair = await mount({
            template: page({ label: 'Dates', isRange: true }),
            props: {
              defaultValue: [20, 80],
              startThumbLabel: 'From',
              thumbLabels: ['Start'],
            },
          });
          expect(inputOf(pair).getAttribute('aria-label')).toBe('Start');
          // A thumb without an entry keeps a pair's name.
          expect(endInputOf(pair).getAttribute('aria-label')).toBe('Maximum');
        },
        THUMBS,
      );

      scenario(
        'joins three values in the output with " – ", and points it at every input',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Levels', thumbs: 3, hasOutput: true }),
            props: { defaultValue: [20, 50, 80] },
          });
          const output = mounted.part('output');
          expect(plain(output.textContent)).toBe('20 – 50 – 80');
          expect(output.getAttribute('for')).toBe(
            [0, 1, 2].map((index) => inputAt(mounted, index).id).join(' '),
          );
        },
        THUMBS,
      );

      scenario(
        'the indexed parts render a pair as the named parts do',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ label: 'Price', thumbs: 2, hasOutput: true }),
            props: { defaultValue: [20, 80], ...PRICE },
          });
          const label = mounted.part('label');
          const input = inputAt(mounted, 0);
          const endInput = inputAt(mounted, 1);
          expect(input.getAttribute('aria-label')).toBe('Minimum');
          expect(input.getAttribute('aria-labelledby')).toBe(
            `${input.id} ${label.id}`,
          );
          expect(endInput.getAttribute('aria-label')).toBe('Maximum');
          expect(boundsOf(mounted, 2)).toEqual([
            ['0', '80'],
            ['20', '100'],
          ]);
          expect(plain(mounted.part('output').textContent)).toBe('$20 – $80');
          expect(percent(mounted.part('root'), '--slider-start')).toBe(20);
          expect(percent(mounted.part('root'), '--slider-end')).toBe(80);
        },
        THUMBS,
      );

      scenario(
        'an array of one is one thumb, still reported as an array',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: [30] },
            events: EVENTS,
          });
          const input = inputOf(mounted);
          expect(mounted.state().value).toEqual([30]);
          expect([input.min, input.max]).toEqual(['0', '100']);
          expect(input.getAttribute('aria-labelledby')).toBe(
            mounted.part('label').id,
          );
          input.focus();
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([[31]]);
          expect(commits(mounted)).toEqual([[31]]);
          expect(mounted.state().value).toEqual([31]);
        },
        THUMBS,
      );

      scenario(
        'an empty array is one thumb at the minimum',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: [], minValue: 10, maxValue: 20 },
          });
          expect(mounted.state().value).toEqual([10]);
          expect(inputOf(mounted).value).toBe('10');
          expect(percent(mounted.part('thumb'), '--slider-position')).toBe(0);
        },
        THUMBS,
      );

      scenario(
        'keeps three values from props sorted, and neighbours the gap apart',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { value: [80, 20, 50], minStepsBetweenThumbs: 10 },
            events: EVENTS,
          });
          expect(mounted.state().value).toEqual([20, 50, 80]);
          expect(inputValues(mounted, 3)).toEqual(['20', '50', '80']);

          await mounted.setProps({ value: [20, 25, 30] });
          expect(mounted.state().value).toEqual([20, 30, 40]);
          expect(inputValues(mounted, 3)).toEqual(['20', '30', '40']);
          expect(mounted.events).toEqual([]);
        },
        THUMBS,
      );

      scenario(
        'leaves a thumb with no value alone, until the value reaches it',
        async ({ mount }) => {
          const mounted = await mount({
            template: page({ thumbs: 4 }),
            props: { value: [20, 50, 80] },
          });
          expect(inputAt(mounted, 3).hasAttribute('aria-valuetext')).toBe(
            false,
          );
          expect(
            thumbAt(mounted, 3).style.getPropertyValue('--slider-position'),
          ).toBe('');

          await mounted.setProps({ value: [20, 50, 80, 90] });
          expect(inputAt(mounted, 3).value).toBe('90');
          expect(inputAt(mounted, 3).getAttribute('aria-valuetext')).toBe('90');
          expect(percent(thumbAt(mounted, 3), '--slider-position')).toBe(90);
          expect(inputAt(mounted, 2).max).toBe('90');
        },
        THUMBS,
      );

      scenario(
        'a key moves one thumb, which stops at its neighbours',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80] },
            events: EVENTS,
          });
          inputAt(mounted, 1).focus();
          await keyboard.press('ArrowRight');
          await keyboard.press('End');
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([
            [20, 51, 80],
            [20, 80, 80],
          ]);
          await keyboard.press('Home');
          expect(lastOf(changes(mounted))).toEqual([20, 20, 80]);
          expect(boundsOf(mounted, 3)).toEqual([
            ['0', '20'],
            ['20', '80'],
            ['20', '100'],
          ]);
        },
        THUMBS,
      );

      scenario(
        'Home and End stop the gap short of the neighbours',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80], minStepsBetweenThumbs: 5 },
            events: EVENTS,
          });
          inputAt(mounted, 1).focus();
          await keyboard.press('End');
          await keyboard.press('Home');
          expect(changes(mounted)).toEqual([
            [20, 75, 80],
            [20, 25, 80],
          ]);
        },
        THUMBS,
      );

      scenario(
        'Tab goes through the thumbs in markup order, and focusedThumb follows',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80] },
          });
          byId(mounted, 'before').focus();
          for (const index of [0, 1, 2]) {
            await keyboard.tab();
            expect(document.activeElement).toBe(inputAt(mounted, index));
            expect(mounted.state().focusedThumb).toBe(index);
            expect(
              thumbAt(mounted, index).hasAttribute('data-focus-visible'),
            ).toBe(true);
            expect(inputAt(mounted, index).hasAttribute('data-focused')).toBe(
              true,
            );
            for (const other of [0, 1, 2].filter((i) => i !== index)) {
              expect(thumbAt(mounted, other).hasAttribute('data-focused')).toBe(
                false,
              );
            }
          }
          await keyboard.tab();
          expect(mounted.state().focusedThumb).toBe(null);
          expect(thumbAt(mounted, 2).hasAttribute('data-focused')).toBe(false);
        },
        THUMBS,
      );

      scenario(
        'a press on the label focuses the first thumb',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ label: 'Levels', thumbs: 3 }),
            props: { defaultValue: [20, 50, 80] },
          });
          await pointer.click(mounted.part('label'));
          expect(document.activeElement).toBe(inputAt(mounted, 0));
          expect(mounted.state().focusedThumb).toBe(0);
          expect(thumbAt(mounted, 0).hasAttribute('data-focus-visible')).toBe(
            true,
          );
        },
        THUMBS,
      );

      scenario(
        'hover shows on the hovered thumb and its input only',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80] },
          });
          await pointer.move(thumbAt(mounted, 1));
          expect(thumbAt(mounted, 1).hasAttribute('data-hovered')).toBe(true);
          expect(inputAt(mounted, 1).hasAttribute('data-hovered')).toBe(true);
          expect(thumbAt(mounted, 0).hasAttribute('data-hovered')).toBe(false);
          expect(thumbAt(mounted, 2).hasAttribute('data-hovered')).toBe(false);

          await pointer.move(byId(mounted, 'far'));
          expect(thumbAt(mounted, 1).hasAttribute('data-hovered')).toBe(false);
        },
        THUMBS,
      );

      scenario(
        'a press on the track moves the nearest of three thumbs, and focuses it',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80] },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 31));
          await pointer.up();
          expect(mounted.state().value).toEqual([31, 50, 80]);
          expect(document.activeElement).toBe(inputAt(mounted, 0));

          await pointer.down(markAt(mounted, 60));
          await pointer.up();
          expect(mounted.state().value).toEqual([31, 60, 80]);
          expect(document.activeElement).toBe(inputAt(mounted, 1));

          await pointer.down(markAt(mounted, 75));
          await pointer.up();
          expect(mounted.state().value).toEqual([31, 60, 75]);
          expect(document.activeElement).toBe(inputAt(mounted, 2));
          expect(mounted.state().focusedThumb).toBe(2);
          expect(commits(mounted)).toEqual([
            [31, 50, 80],
            [31, 60, 80],
            [31, 60, 75],
          ]);
        },
        THUMBS,
      );

      scenario(
        'a dragged thumb stops at its neighbours, and shows the drag alone',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80] },
            events: EVENTS,
          });
          await pointer.down(thumbAt(mounted, 1));
          await pointer.move(byId(mounted, 'far'));
          expect(mounted.state().value).toEqual([20, 80, 80]);
          expect(thumbAt(mounted, 1).hasAttribute('data-dragging')).toBe(true);
          expect(inputAt(mounted, 1).hasAttribute('data-dragging')).toBe(true);
          expect(thumbAt(mounted, 0).hasAttribute('data-dragging')).toBe(false);
          expect(thumbAt(mounted, 2).hasAttribute('data-dragging')).toBe(false);
          expect(mounted.part('root').hasAttribute('data-dragging')).toBe(true);

          await pointer.move(byId(mounted, 'near'));
          expect(mounted.state().value).toEqual([20, 20, 80]);
          await pointer.up();
          expect(commits(mounted)).toEqual([[20, 20, 80]]);
          expect(thumbAt(mounted, 1).hasAttribute('data-dragging')).toBe(false);
        },
        THUMBS,
      );

      scenario(
        'on three stacked thumbs, a first move up takes the last of the stack',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [50, 50, 50] },
            events: EVENTS,
          });
          await pointer.down(thumbAt(mounted, 1));
          await pointer.move(markAt(mounted, 75));
          expect(mounted.state().value).toEqual([50, 50, 75]);
          expect(document.activeElement).toBe(inputAt(mounted, 2));
          await pointer.up();
          expect(commits(mounted)).toEqual([[50, 50, 75]]);
        },
        THUMBS,
      );

      scenario(
        'on three stacked thumbs, a first move down takes the first of the stack',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [50, 50, 50] },
            events: EVENTS,
          });
          await pointer.down(thumbAt(mounted, 1));
          await pointer.move(markAt(mounted, 25));
          expect(mounted.state().value).toEqual([25, 50, 50]);
          expect(document.activeElement).toBe(inputAt(mounted, 0));
          await pointer.up();
        },
        THUMBS,
      );

      scenario(
        'a stack between two thumbs is pulled apart either way',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 4 }),
            props: { defaultValue: [20, 50, 50, 80] },
            events: EVENTS,
          });
          await pointer.down(thumbAt(mounted, 2));
          await pointer.move(markAt(mounted, 60));
          await pointer.up();
          expect(mounted.state().value).toEqual([20, 50, 60, 80]);
          expect(document.activeElement).toBe(inputAt(mounted, 2));

          await pointer.down(thumbAt(mounted, 1));
          await pointer.move(markAt(mounted, 40));
          await pointer.up();
          expect(mounted.state().value).toEqual([20, 40, 60, 80]);
        },
        THUMBS,
      );

      scenario(
        'stacked thumbs at the maximum can still be pulled apart',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [100, 100, 100] },
            events: EVENTS,
          });
          await pointer.down(thumbAt(mounted, 2));
          await pointer.move(markAt(mounted, 75));
          expect(mounted.state().value).toEqual([75, 100, 100]);
          await pointer.up();
        },
        THUMBS,
      );

      scenario(
        'a press on the track beside stacked thumbs takes the one on its side',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { defaultValue: [50, 50, 50] },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 40));
          await pointer.up();
          expect(mounted.state().value).toEqual([40, 50, 50]);
          expect(document.activeElement).toBe(inputAt(mounted, 0));

          await pointer.down(markAt(mounted, 60));
          await pointer.up();
          expect(mounted.state().value).toEqual([40, 50, 60]);
          expect(document.activeElement).toBe(inputAt(mounted, 2));
        },
        THUMBS,
      );

      scenario(
        'each of three inputs submits under the name',
        async ({ mount }) => {
          const mounted = await mount({
            template: formPage({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80], name: 'levels' },
          });
          const form = mounted.container.querySelector('form')!;
          expect(new FormData(form).getAll('levels')).toEqual([
            '20',
            '50',
            '80',
          ]);
          for (const index of [0, 1, 2]) {
            expect(inputAt(mounted, index).name).toBe('levels');
          }
        },
        THUMBS,
      );

      scenario(
        'a reset puts back three values and their inputs',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: formPage({ thumbs: 3 }),
            props: { defaultValue: [20, 50, 80], name: 'levels' },
            events: EVENTS,
          });
          await pointer.down(markAt(mounted, 31));
          await pointer.up();
          await pointer.down(markAt(mounted, 70));
          await pointer.up();
          expect(mounted.state().value).toEqual([31, 50, 70]);

          await reset(mounted, pointer);
          await expect
            .poll(() => inputValues(mounted, 3))
            .toEqual(['20', '50', '80']);
          await settle();
          expect(inputValues(mounted, 3)).toEqual(['20', '50', '80']);
          expect(boundsOf(mounted, 3)).toEqual([
            ['0', '50'],
            ['20', '80'],
            ['50', '100'],
          ]);
          expect(lastOf(changes(mounted))).toEqual([20, 50, 80]);
          expect(lastOf(commits(mounted))).toEqual([31, 50, 70]);
        },
        THUMBS,
      );

      scenario(
        'a controlled array moves only when the consumer passes it back',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page({ thumbs: 3 }),
            props: { value: [20, 50, 80] },
            events: EVENTS,
          });
          inputAt(mounted, 1).focus();
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([[20, 51, 80]]);
          expect(inputAt(mounted, 1).value).toBe('50');
          expect(percent(thumbAt(mounted, 1), '--slider-position')).toBe(50);

          await mounted.setProps({ value: [20, 51, 80] });
          expect(inputAt(mounted, 1).value).toBe('51');
          expect(inputAt(mounted, 0).max).toBe('51');
          expect(percent(mounted.part('root'), '--slider-position-1')).toBe(51);
        },
        THUMBS,
      );

      scenario(
        'presses, drags and keys on three thumbs render nothing',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page({ thumbs: 3, hasOutput: true }),
            props: { defaultValue: [20, 50, 80] },
          });
          const before = mounted.renderCount();
          await pointer.move(thumbAt(mounted, 1));
          await pointer.down(thumbAt(mounted, 1));
          await pointer.move(markAt(mounted, 60));
          await pointer.up();
          await pointer.down(markAt(mounted, 31));
          await pointer.move(markAt(mounted, 25));
          await pointer.up();
          await keyboard.press('ArrowRight');
          await keyboard.tab();
          await keyboard.press('ArrowLeft');
          await pointer.click(mounted.part('label'));
          expect(mounted.state().value).toEqual([26, 59, 80]);
          expect(plain(mounted.part('output').textContent)).toBe(
            '26 – 59 – 80',
          );
          expect(mounted.renderCount()).toBe(before);
        },
        THUMBS,
      );

      scenario(
        'reads named thumbs with their own bounds, and the output joined',
        async ({ mount, spoken }) => {
          await mount({
            template: page({
              label: 'Levels',
              thumbs: 3,
              hasOutput: true,
              hasDescription: false,
            }),
            props: {
              defaultValue: [20, 50, 80],
              thumbLabels: ['Low', 'Medium', 'High'],
            },
          });
          const phrases = (await spoken()).map(plain);
          expect(phrases).toContain('group, Levels');
          expect(phrases).toContain(
            'slider, Low Levels, orientated horizontally, max value 50, min value 0, current value 20',
          );
          expect(phrases).toContain(
            'slider, Medium Levels, orientated horizontally, max value 80, min value 20, current value 50',
          );
          expect(phrases).toContain(
            'slider, High Levels, orientated horizontally, max value 100, min value 50, current value 80',
          );
          const status = phrases.indexOf('status');
          expect(status).toBeGreaterThan(-1);
          expect(phrases[status + 1]).toBe('20 – 50 – 80');
        },
        THUMBS,
      );

      scenario(
        'reads thumbs without names by the label alone',
        async ({ mount, spoken }) => {
          const spy = vi
            .spyOn(console, 'warn')
            .mockImplementation(() => undefined);
          try {
            await mount({
              template: page({
                label: 'Levels',
                thumbs: 3,
                hasDescription: false,
              }),
              props: { defaultValue: [20, 50, 80] },
            });
            expect(await spoken()).toContain(
              'slider, Levels, orientated horizontally, max value 80, min value 20, current value 50',
            );
          } finally {
            spy.mockRestore();
          }
        },
        THUMBS,
      );
    });

    group('real screen readers', () => {
      scenario(
        'Tab reads the slider with its label and value, and an arrow reads the new value',
        async ({ mount, screenReader }) => {
          const heard = {
            voiceover: { slider: /50 Volume slider/, moved: /51/ },
            nvda: { slider: /Volume, slider, 50/, moved: /51/ },
          }[screenReader.name];
          const mounted = await mount({
            template: page({ hasDescription: false }),
            props: { defaultValue: 50 },
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#before')!,
          );
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.slider);
          await screenReader.press('ArrowRight');
          expect.soft(await screenReader.spoken()).toMatch(heard.moved);
        },
        { ...PHASE, needs: ['screenReader'] },
      );

      scenario(
        "reads a range's thumbs by their own names, with the group they share",
        async ({ mount, screenReader }) => {
          const heard = {
            voiceover: { minimum: /Minimum Price/, maximum: /Maximum Price/ },
            nvda: {
              minimum: /Price, grouping\. Minimum Price, slider, \$20/,
              maximum: /Maximum Price, slider, \$80/,
            },
          }[screenReader.name];
          const mounted = await mount({
            template: page({
              label: 'Price',
              isRange: true,
              hasDescription: false,
            }),
            props: { defaultValue: [20, 80], ...PRICE },
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#before')!,
          );
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.minimum);
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.maximum);
        },
        { ...PHASE, needs: ['screenReader'] },
      );
    });
  },
);
