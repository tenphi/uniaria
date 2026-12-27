/**
 * Combobox conformance, from the spec approved by @tenphi on 2026-10-18
 * (`packages/core/src/components/combobox/spec.md`): a `role="combobox"`
 * input with list autocomplete, named by its label, controlling Listbox's
 * list in a non-modal popover; a button that never takes focus; filtering as
 * the user types, with groups, a custom filter, the empty part and the
 * option count announced; the highlighted option in
 * `aria-activedescendant`, moved by the keys and by hover; choosing, and the
 * text settling on Enter and as focus leaves; Escape and Tab; presses on the
 * button, the options, the input and outside, and touch; the states; the
 * hidden input for forms, reset and required validation; focus within;
 * public state, render counts and spoken output. `isFiltered` and `query`
 * joined the public state on 2026-12-06 (owner). The box around the input
 * and the button became the `wrapper` part on 2026-12-06 (owner, #192), as
 * in TextField and NumberField: every template renders it, so every
 * scenario is phase 11 until the adapters' runs reach it. Loading
 * (`isLoading`, `loadingDelay`) joined on 2026-12-06 (owner, #126): the
 * list busy, the delayed `data-loading`, typing keeping the list open and
 * the count waiting for the load, phase 12. The popover's
 * `role="presentation"` joined on 2026-12-07 (owner, the Menu spec, Resolved
 * questions 13), phase 13. Its list is non-modal, so a press outside it
 * still acts. The fuzzy filter joined on 2026-12-08 (owner, #362): the
 * open list's matches ranked best first, the keys following the ranking,
 * and settling on the one option whose letters the text holds, phase 24. An
 * owner of the text that still has to answer what was typed: phase 85.
 *
 * Every scenario passes `items`; reading them from markup is the element's
 * own test.
 */

import {
  VIRTUALIZER,
  defineConformance,
  h,
  partSelector,
  rows,
} from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect, vi } from 'vitest';

import { HELD_EXIT, expectExitInState } from '../exit';
import type { ComboboxItem, ComboboxProps, ComboboxState } from './types';

type MountedCombobox = Mounted<ComboboxProps, ComboboxState>;

const PHASE = { phase: 11 } as const;
/** `isExiting` in the public state (#643). */
const EXITING = { phase: 70 } as const;
const TOUCH = { phase: 11, needs: ['touch'] } as const;
/** `isFiltered` and `query` in the public state (owner, 2026-12-06). */
const FILTER_STATE = { phase: 11 } as const;
/** Loading (owner, 2026-12-06, #126). */
const LOADING = { phase: 12 } as const;
/** The popover's presentation role (owner, 2026-12-07). */
const PRESENTATION = { phase: 13 } as const;
/** The fuzzy filter (owner, 2026-12-08, #362). */
const FUZZY = { phase: 24 } as const;
/** No count while nobody is in the field (#576). */
const UNATTENDED = { phase: 59 } as const;
/** Texts whose owner hasn't answered yet (#751). */
const ON_ITS_WAY = { phase: 85 } as const;

/** The named parts every template renders and the state attributes reach. */
const PARTS = [
  'root',
  'label',
  'wrapper',
  'input',
  'button',
  'popover',
  'list',
  'empty',
  'error',
];

const EVENTS = ['valueChange', 'inputChange', 'openChange', 'focusChange'];

const FRUIT: readonly ComboboxItem[] = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
  { key: 'cherry', textValue: 'Cherry' },
  { key: 'date', textValue: 'Date' },
];

const GROUPED: readonly ComboboxItem[] = [
  {
    key: 'fruit',
    textValue: 'Fruit',
    items: [
      { key: 'apple', textValue: 'Apple' },
      { key: 'banana', textValue: 'Banana' },
    ],
  },
  {
    key: 'vegetables',
    textValue: 'Vegetables',
    items: [
      { key: 'carrot', textValue: 'Carrot' },
      { key: 'leek', textValue: 'Leek' },
    ],
  },
];

/** Commands, for the fuzzy filter: none in score order. */
const COMMANDS: readonly ComboboxItem[] = [
  { key: 'reset', textValue: 'Reset' },
  { key: 'push', textValue: 'Git push' },
  { key: 'settings', textValue: 'Settings' },
  { key: 'set', textValue: 'Set' },
  { key: 'quick-set', textValue: 'Quick set' },
];

/** Twenty options, of which four fit the list at once. */
const MANY: readonly ComboboxItem[] = Array.from(
  { length: 20 },
  (_, index) => ({ key: `item-${index}`, textValue: `Item ${index}` }),
);

/**
 * Fixed places: the combo box at (150, 30) with its label above the wrapper
 * (160×30 at y 50: the input, then the 30px button); the popover 160px
 * wide, 4px below the wrapper, its options 24px tall; `#before` above-left
 * and `#after` and `#other` below, so nothing a scenario presses is covered.
 * A filtered-out option stays out of the layout.
 */
const LAYOUT = h(
  'style',
  null,
  `.sc-before { position: fixed; left: 0; top: 0; width: 100px }
   .sc-root { position: fixed; left: 150px; top: 30px; margin: 0 }
   .sc-label { display: block; height: 20px }
   .sc-wrapper { display: flex; width: 160px; height: 30px }
   .sc-input { width: 130px; height: 30px; margin: 0; padding: 0 4px; box-sizing: border-box }
   .sc-button { width: 30px; height: 30px; margin: 0; padding: 0 }
   .sc-root p { margin: 0 }
   .sc-pop { width: 160px; margin: 4px 0 0; padding: 0; border: 0 }
   .sc-list { margin: 0; padding: 0; list-style: none }
   .sc-scroll { max-height: 96px; overflow: auto }
   .sc-option { display: block; height: 24px; margin: 0; padding: 0 }
   .sc-root [hidden] { display: none }
   .sc-after { position: fixed; left: 0; top: 400px; width: 100px }
   .sc-other { position: fixed; left: 0; top: 440px }`,
);

interface FruitOptions {
  readonly items?: readonly ComboboxItem[];
  readonly hasDescription?: boolean;
  /** Render the empty part. */
  readonly hasEmpty?: boolean;
  /** Extra classes on the list. */
  readonly listClass?: string;
  /** Wrap the combo box in `<form id="form">`. */
  readonly inForm?: boolean;
  /** Render the root around the parts; it is optional. */
  readonly hasRoot?: boolean;
  /** More markup inside the wrapper, before the input: a prefix. */
  readonly inWrapper?: readonly TemplateNode[];
  /**
   * Render the shown options from `renderedKeys`, in list order, as a
   * consumer of the fuzzy filter does, instead of every item. Not grouped.
   */
  readonly isRanked?: boolean;
}

/**
 * A combo box "Fruit": the label, the wrapper with the input and the button
 * (its chevron hidden from assistive technology), the description, the
 * error, the popover with the list and the empty part, and the hidden input
 * named `fruit`; `#before` before it, `#after` and `#other` after it.
 */
function fruit({
  items = FRUIT,
  hasDescription = false,
  hasEmpty = true,
  listClass = '',
  inForm = false,
  hasRoot = true,
  inWrapper = [],
  isRanked = false,
}: FruitOptions = {}): TemplateNode[] {
  const isGrouped = items.some((item) => item.items);
  const tag = isGrouped ? 'div' : 'li';
  const render = (item: ComboboxItem): TemplateElement =>
    item.items
      ? h(
          'div',
          { part: 'group', 'data-key': item.key },
          h(
            'span',
            { part: 'groupLabel', 'data-key': item.key },
            item.textValue!,
          ),
          ...item.items.map(render),
        )
      : h(
          tag,
          { part: 'option', 'data-key': item.key, class: 'sc-option' },
          item.textValue ?? item.key,
        );
  const parts = [
    h('label', { part: 'label', class: 'sc-label' }, 'Fruit'),
    h(
      'div',
      { part: 'wrapper', class: 'sc-wrapper' },
      ...inWrapper,
      h('input', { part: 'input', class: 'sc-input' }),
      h(
        'button',
        { part: 'button', class: 'sc-button' },
        h('span', { 'aria-hidden': 'true' }, '▾'),
      ),
    ),
    ...(hasDescription ? [h('p', { part: 'description' }, 'Pick some')] : []),
    h('p', { part: 'error' }, 'Pick one'),
    h(
      'div',
      { part: 'popover', class: 'sc-pop' },
      h(
        isGrouped ? 'div' : 'ul',
        { part: 'list', class: `sc-list ${listClass}`.trim() },
        ...(isRanked
          ? [
              rows(({ keys }) =>
                keys.map((key) =>
                  render(items.find((each) => each.key === key)!),
                ),
              ),
            ]
          : items.map(render)),
      ),
      ...(hasEmpty ? [h('p', { part: 'empty' }, 'No fruit')] : []),
    ),
    h('input', { part: 'hiddenInput', name: 'fruit' }),
  ];
  const combo = hasRoot
    ? [h('div', { part: 'root', class: 'sc-root' }, ...parts)]
    : parts;
  return [
    LAYOUT,
    h('input', { id: 'before', class: 'sc-before', 'aria-label': 'Before' }),
    ...(inForm ? [h('form', { id: 'form' }, ...combo)] : combo),
    h('input', { id: 'after', class: 'sc-after', 'aria-label': 'After' }),
    h('button', { id: 'other', class: 'sc-other' }, 'Other'),
  ];
}

/** A thousand options, `item-0` to `item-999`, for virtualized lists. */
const THOUSAND: readonly ComboboxItem[] = Array.from(
  { length: 1000 },
  (_, index) => ({ key: `item-${index}`, textValue: `Item ${index}` }),
);

/** The props of a virtualized combo box (Listbox virtualization spec). */
const VIRTUAL = {
  items: THOUSAND,
  virtualizer: VIRTUALIZER,
  itemSize: 20,
} as const;

/**
 * The combo box "Fruit" with a virtualized list: a scroller 100px tall in
 * the popover around the list, and 20px rows rendered from `renderedKeys`,
 * as the virtualization spec's consumer writes them.
 */
function virtualFruit(): TemplateNode[] {
  const text = new Map(THOUSAND.map((item) => [item.key, item.textValue!]));
  return [
    LAYOUT,
    h(
      'style',
      null,
      '.vs-scroller { height: 100px; overflow: auto }' +
        ' .vs-row { height: 20px; inset-inline-end: 0; margin: 0; padding: 0; font: 12px/20px sans-serif; overflow: hidden }',
    ),
    h('input', { id: 'before', class: 'sc-before', 'aria-label': 'Before' }),
    h(
      'div',
      { part: 'root', class: 'sc-root' },
      h('label', { part: 'label', class: 'sc-label' }, 'Fruit'),
      h(
        'div',
        { part: 'wrapper', class: 'sc-wrapper' },
        h('input', { part: 'input', class: 'sc-input' }),
        h(
          'button',
          { part: 'button', class: 'sc-button' },
          h('span', { 'aria-hidden': 'true' }, '▾'),
        ),
      ),
      h('p', { part: 'error' }, 'Pick one'),
      h(
        'div',
        { part: 'popover', class: 'sc-pop' },
        h(
          'div',
          { part: 'scroller', class: 'vs-scroller' },
          h(
            'div',
            { part: 'list', class: 'sc-list' },
            rows(({ keys }) =>
              keys.map((key) =>
                h(
                  'div',
                  { part: 'option', 'data-key': key, class: 'vs-row' },
                  text.get(key)!,
                ),
              ),
            ),
          ),
        ),
        h('p', { part: 'empty' }, 'No fruit'),
      ),
      h('input', { part: 'hiddenInput', name: 'fruit' }),
    ),
    h('input', { id: 'after', class: 'sc-after', 'aria-label': 'After' }),
  ];
}

/** Whether an element lies wholly inside the scroller's view. */
function isInView(mounted: MountedCombobox, element: Element): boolean {
  const view = mounted.part('scroller').getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return box.top >= view.top - 0.5 && box.bottom <= view.bottom + 0.5;
}

/** Every rendered option's key, in document order. */
function renderedKeys(mounted: MountedCombobox): string[] {
  return mounted.parts('option').map((element) => element.dataset.key!);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function byId(mounted: MountedCombobox, id: string): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#${id}`)!;
}

/**
 * Composes `text` as a phone's keyboard does, which composes every word and
 * keeps the composition open while the user taps elsewhere: synthetic, since
 * Playwright drives no input method.
 */
function compose(field: HTMLInputElement, text: string): void {
  field.focus();
  field.dispatchEvent(
    new CompositionEvent('compositionstart', { bubbles: true }),
  );
  field.value = text;
  field.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      isComposing: true,
      inputType: 'insertCompositionText',
      data: text,
    }),
  );
}

function input(mounted: MountedCombobox): HTMLInputElement {
  return mounted.part('input') as HTMLInputElement;
}

function button(mounted: MountedCombobox): HTMLButtonElement {
  return mounted.part('button') as HTMLButtonElement;
}

function hiddenInput(mounted: MountedCombobox): HTMLInputElement {
  return mounted.part('hiddenInput') as HTMLInputElement;
}

function form(mounted: MountedCombobox): HTMLFormElement {
  return byId(mounted, 'form') as HTMLFormElement;
}

/** The item part of `part` for a key. */
function item(mounted: MountedCombobox, part: string, key: string) {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector('combobox', part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

const option = (mounted: MountedCombobox, key: string) =>
  item(mounted, 'option', key);

/** The keys of the options the filter leaves, in document order. */
function shownKeys(mounted: MountedCombobox): string[] {
  return mounted
    .parts('option')
    .filter((element) => !element.hidden)
    .map((element) => element.dataset.key!);
}

/** The option `aria-activedescendant` points at, or `null`. */
function highlighted(mounted: MountedCombobox): string | null {
  const id = input(mounted).getAttribute('aria-activedescendant');
  if (!id) return null;
  const element = mounted.container.ownerDocument.getElementById(id);
  return element?.dataset.key ?? null;
}

function active(mounted: MountedCombobox): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** The popover is in the top layer. */
function isShown(mounted: MountedCombobox): boolean {
  return mounted.part('popover').matches(':popover-open');
}

/** Open: the input says so and the popover is shown. */
function isOpen(mounted: MountedCombobox): boolean {
  return (
    input(mounted).getAttribute('aria-expanded') === 'true' && isShown(mounted)
  );
}

/** Waits until the popover has closed. */
async function closed(mounted: MountedCombobox): Promise<void> {
  await expect.poll(() => isShown(mounted)).toBe(false);
  expect(input(mounted).getAttribute('aria-expanded')).toBe('false');
}

function details(mounted: MountedCombobox, name: string): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

const changes = (mounted: MountedCombobox) => details(mounted, 'valueChange');
const texts = (mounted: MountedCombobox) => details(mounted, 'inputChange');
const opens = (mounted: MountedCombobox) => details(mounted, 'openChange');

/** A state attribute is on every named part, or on none. */
function expectOnEveryPart(
  mounted: MountedCombobox,
  attribute: string,
  present: boolean,
  parts: readonly string[] = PARTS,
): void {
  for (const name of parts) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(present);
  }
}

/** Types `text` into the focused element, one key press per character. */
async function typeText(keyboard: KeyboardInput, text: string): Promise<void> {
  for (const character of text) {
    await keyboard.press(character === ' ' ? 'Space' : character);
  }
}

/** Focuses the input, selects its text and types `text` over it. */
async function retype(
  mounted: MountedCombobox,
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  const field = input(mounted);
  field.focus();
  field.select();
  if (text === '') await keyboard.press('Backspace');
  else await typeText(keyboard, text);
}

/** Presses `key` with modifiers held, released in reverse. */
async function chord(
  keyboard: KeyboardInput,
  modifiers: readonly string[],
  key: string,
): Promise<void> {
  for (const modifier of modifiers) await keyboard.down(modifier);
  await keyboard.press(key);
  for (const modifier of [...modifiers].reverse()) await keyboard.up(modifier);
}

/**
 * Records, for every keydown until `stop()`, whether it was prevented once
 * the page had seen it, in order.
 */
function watchKeys(mounted: MountedCombobox): {
  readonly prevented: [string, boolean][];
  stop(): void;
} {
  const prevented: [string, boolean][] = [];
  const document = mounted.container.ownerDocument;
  const onKeyDown = (event: KeyboardEvent) => {
    prevented.push([event.key, event.defaultPrevented]);
  };
  document.addEventListener('keydown', onKeyDown);
  return {
    prevented,
    stop: () => document.removeEventListener('keydown', onKeyDown),
  };
}

/** Focuses the input and opens the list with `key`. */
async function openWith(
  mounted: MountedCombobox,
  keyboard: KeyboardInput,
  key = 'ArrowDown',
): Promise<void> {
  input(mounted).focus();
  await keyboard.press(key);
  await expect.poll(() => isOpen(mounted)).toBe(true);
}

/** Runs `act` within the second an answer counts for, however slow the page is. */
const inTime = async (act: () => Promise<void>) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    await act();
  } finally {
    vi.useRealTimers();
  }
};

export const comboboxConformance = defineConformance<
  ComboboxProps,
  ComboboxState
>('combobox', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'the input is a combobox with list autocomplete, named by the label, controlling the list',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        const field = input(mounted);
        const label = mounted.part('label');
        const list = mounted.part('list');
        expect(field.getAttribute('role')).toBe('combobox');
        expect(field.getAttribute('aria-autocomplete')).toBe('list');
        expect(field.getAttribute('aria-expanded')).toBe('false');
        expect(field.getAttribute('aria-controls')).toBe(list.id);
        expect(field.getAttribute('aria-labelledby')).toBe(label.id);
        expect(label.getAttribute('for')).toBe(field.id);
        expect(field.getAttribute('autocomplete')).toBe('off');
        expect(field.getAttribute('autocorrect')).toBe('off');
        expect(field.getAttribute('spellcheck')).toBe('false');
        for (const name of [
          'aria-activedescendant',
          'aria-describedby',
          'aria-required',
          'aria-invalid',
          'required',
          'readonly',
          'disabled',
        ]) {
          expect(field.hasAttribute(name), name).toBe(false);
        }
        expect(field.value).toBe('');
        expect(list.getAttribute('role')).toBe('listbox');
        expect(list.getAttribute('aria-labelledby')).toBe(label.id);
        expect(list.hasAttribute('tabindex')).toBe(false);
        for (const each of mounted.parts('option')) {
          expect(each.hasAttribute('tabindex')).toBe(false);
          expect(each.hidden).toBe(false);
        }
        expect(mounted.part('error').hidden).toBe(true);
        for (const name of [
          'data-open',
          'data-disabled',
          'data-readonly',
          'data-required',
          'data-invalid',
          'data-empty',
          'data-focus-within',
          'data-focus-visible',
        ]) {
          expectOnEveryPart(mounted, name, false);
        }
      },
      PHASE,
    );

    scenario(
      'the button is out of the tab order, named "Show suggestions" and the label, with a listbox popup',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        const chevron = button(mounted);
        expect(chevron.type).toBe('button');
        expect(chevron.getAttribute('tabindex')).toBe('-1');
        expect(chevron.getAttribute('aria-label')).toBe('Show suggestions');
        expect(chevron.getAttribute('aria-labelledby')).toBe(
          `${chevron.id} ${mounted.part('label').id}`,
        );
        expect(chevron.getAttribute('aria-haspopup')).toBe('listbox');
        expect(chevron.getAttribute('aria-expanded')).toBe('false');
        expect(chevron.getAttribute('aria-controls')).toBe(
          mounted.part('list').id,
        );
        expect(chevron.disabled).toBe(false);

        await mounted.setProps({ buttonLabel: 'Montrer les suggestions' });
        expect(chevron.getAttribute('aria-label')).toBe(
          'Montrer les suggestions',
        );
      },
      PHASE,
    );

    scenario(
      'the popover is a manual popover with role presentation and no tabindex or name, hidden while closed',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        const popover = mounted.part('popover');
        expect(popover.getAttribute('popover')).toBe('manual');
        expect(popover.getAttribute('role')).toBe('presentation');
        expect(popover.id).not.toBe('');
        for (const name of [
          'tabindex',
          'aria-labelledby',
          'aria-describedby',
          'aria-modal',
        ]) {
          expect(popover.hasAttribute(name), name).toBe(false);
        }
        expect(isShown(mounted)).toBe(false);
        expect(mounted.parts('option')).toHaveLength(4);
      },
      PRESENTATION,
    );

    scenario(
      'the description and the error describe the input, not the list',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({ hasDescription: true }),
          props: { items: FRUIT, isInvalid: true },
        });
        expect(input(mounted).getAttribute('aria-describedby')).toBe(
          `${mounted.part('description').id} ${mounted.part('error').id}`,
        );
        expect(mounted.part('list').hasAttribute('aria-describedby')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'inputId names the input and option ids follow listId',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, inputId: 'pick', listId: 'fruit' },
        });
        expect(input(mounted).id).toBe('pick');
        expect(mounted.part('label').getAttribute('for')).toBe('pick');
        expect(mounted.part('list').id).toBe('fruit');
        expect(input(mounted).getAttribute('aria-controls')).toBe('fruit');
        expect(option(mounted, 'banana').id).toBe('fruit-option-banana');
      },
      PHASE,
    );

    scenario(
      "the input shows the selected option's text and follows the value the consumer sets",
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['banana'] },
          events: EVENTS,
        });
        expect(input(mounted).value).toBe('Banana');
        expect(hiddenInput(mounted).value).toBe('banana');
        expect(option(mounted, 'banana').getAttribute('aria-selected')).toBe(
          'true',
        );

        await mounted.setProps({ value: ['cherry'] });
        await expect.poll(() => input(mounted).value).toBe('Cherry');
        expect(hiddenInput(mounted).value).toBe('cherry');
        await mounted.setProps({ value: [] });
        await expect.poll(() => input(mounted).value).toBe('');
        expect(hiddenInput(mounted).value).toBe('');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'defaultInputValue seeds the text; a custom value shows its own text',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultInputValue: 'Ch' },
        });
        expect(input(mounted).value).toBe('Ch');
        expect(mounted.state()).toMatchObject({ value: [], inputValue: 'Ch' });

        const custom = await mount({
          template: fruit(),
          props: {
            items: FRUIT,
            allowsCustomValue: true,
            defaultValue: ['Mango'],
          },
        });
        expect(input(custom).value).toBe('Mango');
        expect(hiddenInput(custom).value).toBe('Mango');
      },
      PHASE,
    );

    scenario(
      'the hidden input is a hidden input holding the selected key',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['date'] },
        });
        const hidden = hiddenInput(mounted);
        expect(hidden.type).toBe('hidden');
        expect(hidden.name).toBe('fruit');
        expect(hidden.value).toBe('date');
        expect(hidden.disabled).toBe(false);
      },
      PHASE,
    );
  });

  group('typing and filtering', () => {
    scenario(
      'typing opens the list on the matching options, with nothing highlighted and the value kept',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        mounted.clearEvents();
        await typeText(keyboard, 'an');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual(['banana']);
        expect(option(mounted, 'apple').hidden).toBe(true);
        expect(highlighted(mounted)).toBe(null);
        expect(active(mounted)).toBe(input(mounted));
        expect(texts(mounted)).toEqual(['a', 'an']);
        expect(opens(mounted)).toEqual([true]);
        expect(changes(mounted)).toEqual([]);
        expectOnEveryPart(mounted, 'data-open', true);
        expect(mounted.state()).toMatchObject({
          value: [],
          inputValue: 'an',
          isOpen: true,
          focusedKey: null,
          isEmpty: false,
        });
      },
      PHASE,
    );

    scenario(
      'the filter ignores case, accents and surrounding spaces',
      async ({ mount, keyboard }) => {
        const items = [
          { key: 'acai', textValue: 'Açaí' },
          { key: 'creme', textValue: 'Crème brûlée' },
          { key: 'apple', textValue: 'Apple' },
        ];
        const mounted = await mount({
          template: fruit({ items }),
          props: { items },
        });
        input(mounted).focus();
        await typeText(keyboard, ' ACA');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual(['acai']);
        await retype(mounted, keyboard, 'brulee ');
        expect(shownKeys(mounted)).toEqual(['creme']);
      },
      PHASE,
    );

    scenario(
      'clearing the text shows every option again, and the list stays open',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'ch');
        await expect.poll(() => shownKeys(mounted)).toEqual(['cherry']);
        await keyboard.press('Backspace');
        await keyboard.press('Backspace');
        expect(shownKeys(mounted)).toEqual([
          'apple',
          'banana',
          'cherry',
          'date',
        ]);
        expect(isOpen(mounted)).toBe(true);
        expect(opens(mounted)).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'a group with no matching option is hidden with its heading',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ items: GROUPED }),
          props: { items: GROUPED },
        });
        input(mounted).focus();
        await typeText(keyboard, 'car');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual(['carrot']);
        expect(item(mounted, 'group', 'fruit').hidden).toBe(true);
        expect(item(mounted, 'group', 'vegetables').hidden).toBe(false);
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('carrot');
      },
      PHASE,
    );

    scenario(
      'with the empty part, text that matches nothing opens the list on it and marks every part',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'xy');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual([]);
        const empty = mounted.part('empty');
        expect(empty.hidden).toBe(false);
        expect(mounted.part('list').getAttribute('aria-describedby')).toBe(
          empty.id,
        );
        expectOnEveryPart(mounted, 'data-empty', true);
        expect(mounted.state().isEmpty).toBe(true);
        expect(opens(mounted)).toEqual([true]);

        await keyboard.press('Backspace');
        await keyboard.press('Backspace');
        expect(empty.hidden).toBe(true);
        expectOnEveryPart(mounted, 'data-empty', false);
      },
      PHASE,
    );

    scenario(
      'without the empty part, text that matches nothing closes the list once, until something matches',
      async ({ mount, keyboard }) => {
        const parts = PARTS.filter((part) => part !== 'empty');
        const mounted = await mount({
          template: fruit({ hasEmpty: false }),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'a');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await typeText(keyboard, 'xy');
        await closed(mounted);
        expectOnEveryPart(mounted, 'data-empty', true, parts);
        await keyboard.press('Backspace');
        await pause(100);
        expect(isOpen(mounted)).toBe(false);
        await keyboard.press('Backspace');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual(['apple', 'banana', 'date']);
        expect(opens(mounted)).toEqual([true, false, true]);
      },
      PHASE,
    );

    scenario(
      'a custom filter decides the matches, and filter false shows every item',
      async ({ mount, keyboard }) => {
        const startsWith = (text: string, query: string) =>
          text.toLowerCase().startsWith(query.toLowerCase());
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, filter: startsWith },
        });
        input(mounted).focus();
        await typeText(keyboard, 'an');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual([]);
        await retype(mounted, keyboard, 'b');
        expect(shownKeys(mounted)).toEqual(['banana']);

        await mounted.setProps({ filter: false });
        await retype(mounted, keyboard, 'zz');
        expect(shownKeys(mounted)).toEqual([
          'apple',
          'banana',
          'cherry',
          'date',
        ]);
      },
      PHASE,
    );

    scenario(
      "popoverTrigger 'focus' opens the list on focus with every option; 'manual' leaves typing closed",
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, popoverTrigger: 'focus' },
          events: EVENTS,
        });
        await pointer.click(mounted.part('label'));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
        expect(shownKeys(mounted)).toHaveLength(4);
        expect(highlighted(mounted)).toBe(null);

        const manual = await mount({
          template: fruit(),
          props: { items: FRUIT, popoverTrigger: 'manual' },
          events: EVENTS,
        });
        input(manual).focus();
        await typeText(keyboard, 'ba');
        await pause(100);
        expect(isOpen(manual)).toBe(false);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(manual)).toBe(true);
        expect(shownKeys(manual)).toEqual(['banana']);
        expect(highlighted(manual)).toBe('banana');
      },
      PHASE,
    );

    scenario(
      'after choosing, the list opens on every option; after typing, on the matches, or every option when none match',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ hasEmpty: false }),
          props: { items: FRUIT },
        });
        input(mounted).focus();
        await typeText(keyboard, 'ch');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await closed(mounted);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toHaveLength(4);
        expect(highlighted(mounted)).toBe('cherry');
        await keyboard.press('Escape');
        await closed(mounted);

        await retype(mounted, keyboard, 'a');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('Escape');
        await closed(mounted);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual(['apple', 'banana', 'date']);
        expect(highlighted(mounted)).toBe('apple');
        await keyboard.press('Escape');
        await closed(mounted);

        await retype(mounted, keyboard, 'zz');
        await pause(100);
        expect(isOpen(mounted)).toBe(false);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toHaveLength(4);
        expect(input(mounted).value).toBe('zz');
      },
      PHASE,
    );
  });

  group('fuzzy filtering', () => {
    scenario(
      'filter fuzzy opens the list on the matches, best first; the keys follow that order, and choosing one closes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ items: COMMANDS, isRanked: true }),
          props: { items: COMMANDS, filter: 'fuzzy' },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'set');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        const ranked = ['set', 'settings', 'quick-set', 'reset'];
        expect(renderedKeys(mounted)).toEqual(ranked);
        expect(mounted.state().renderedKeys).toEqual(ranked);
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('set');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('settings');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual([['settings']]);
        expect(input(mounted).value).toBe('Settings');
        // The text settled, so the list shows every option in the items'
        // order again.
        expect(mounted.state().renderedKeys).toEqual(
          COMMANDS.map((each) => each.key),
        );
      },
      FUZZY,
    );

    scenario(
      'with filter fuzzy, the text settles on the one option whose letters it holds',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ items: COMMANDS, isRanked: true }),
          props: { items: COMMANDS, filter: 'fuzzy' },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'gtp');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(renderedKeys(mounted)).toEqual(['push']);
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual([['push']]);
        expect(input(mounted).value).toBe('Git push');
      },
      FUZZY,
    );
  });

  group('announcements', () => {
    scenario(
      'the option count is announced politely as the list opens and as typing changes it',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        input(mounted).focus();
        const heard = await listen();
        await keyboard.press('ArrowDown');
        await expect.poll(heard).toEqual(['polite: 4 options available']);
        await keyboard.press('b');
        await expect
          .poll(heard)
          .toEqual([
            'polite: 4 options available',
            'polite: 1 option available',
          ]);
      },
      PHASE,
    );

    scenario(
      'a list open from the start says no count for options that arrive, or a load that ends, while nobody is in the field',
      async ({ mount, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT.slice(0, 2), defaultOpen: true },
        });
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await mounted.setProps({ items: FRUIT });
        await pause(200);
        expect(await heard()).toEqual([]);
        await mounted.setProps({ isLoading: true });
        await mounted.setProps({ isLoading: false });
        await pause(200);
        expect(await heard()).toEqual([]);
      },
      UNATTENDED,
    );

    scenario(
      'a press on the button from outside the field opens the list and says its count once',
      async ({ mount, pointer, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        byId(mounted, 'before').focus();
        const heard = await listen();
        await pointer.click(mounted.part('button'));
        await expect.poll(heard).toEqual(['polite: 4 options available']);
        await pause(200);
        expect(await heard()).toHaveLength(1);
      },
      UNATTENDED,
    );

    scenario(
      'touch: a tap on the button from outside the field opens the list and says its count once',
      async ({ mount, touch, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        byId(mounted, 'before').focus();
        const heard = await listen();
        await touch.tap(mounted.part('button'));
        await expect.poll(heard).toEqual(['polite: 4 options available']);
        await pause(200);
        expect(await heard()).toHaveLength(1);
      },
      { ...UNATTENDED, needs: ['touch'] },
    );

    scenario(
      "a screen reader's click on the button from outside the field opens the list and says its count once",
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        byId(mounted, 'before').focus();
        const heard = await listen();
        mounted.part('button').click();
        await expect.poll(heard).toEqual(['polite: 4 options available']);
        await pause(200);
        expect(await heard()).toHaveLength(1);
      },
      UNATTENDED,
    );

    scenario(
      'open() says no count while nobody is in the field, nor does focus that comes later; focus that comes with it does',
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        const heard = await listen();
        await mounted.call('open');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pause(200);
        input(mounted).focus();
        await pause(200);
        expect(await heard()).toEqual([]);
        await mounted.call('close');
        await closed(mounted);
        byId(mounted, 'before').focus();
        // An app's own button: it opens the list, then focuses the input.
        void mounted.call('open');
        input(mounted).focus();
        await expect.poll(heard).toEqual(['polite: 4 options available']);
      },
      UNATTENDED,
    );

    scenario(
      "with popoverTrigger 'focus', focus opens the list and says its count once",
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, popoverTrigger: 'focus' },
        });
        byId(mounted, 'before').focus();
        const heard = await listen();
        await keyboard.tab();
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await expect.poll(heard).toEqual(['polite: 4 options available']);
        await pause(200);
        expect(await heard()).toHaveLength(1);
      },
      UNATTENDED,
    );

    scenario(
      'a load that ends while a person waits in the field says the count, though it is the same',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pause(200);
        const heard = await listen();
        await mounted.setProps({ isLoading: true });
        await pause(100);
        expect(await heard()).toEqual([]);
        await mounted.setProps({ isLoading: false });
        await expect.poll(heard).toEqual(['polite: 4 options available']);
      },
      UNATTENDED,
    );

    scenario(
      'options that arrive while a person waits in the field are counted, however the list opened',
      async ({ mount, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT.slice(0, 2), defaultOpen: true },
        });
        await expect.poll(() => isOpen(mounted)).toBe(true);
        input(mounted).focus();
        const heard = await listen();
        await mounted.setProps({ items: FRUIT });
        await expect
          .poll(heard)
          .toEqual([`polite: ${FRUIT.length} options available`]);
      },
      UNATTENDED,
    );

    scenario(
      'optionCountAnnouncement translates the count',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: {
            items: FRUIT,
            optionCountAnnouncement: (count) => `${count} fruits`,
          },
        });
        input(mounted).focus();
        const heard = await listen();
        await typeText(keyboard, 'e');
        await expect.poll(heard).toEqual(['polite: 3 fruits']);
      },
      PHASE,
    );
  });

  group('keys', () => {
    scenario(
      'ArrowDown opens on the first option and ArrowUp on the last; focus stays in the input',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        mounted.clearEvents();
        const keys = watchKeys(mounted);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe('apple');
        const apple = option(mounted, 'apple');
        expect(input(mounted).getAttribute('aria-activedescendant')).toBe(
          apple.id,
        );
        expect(apple.hasAttribute('data-focused')).toBe(true);
        expect(apple.hasAttribute('data-focus-visible')).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
        await keyboard.press('Escape');
        await closed(mounted);
        await keyboard.press('ArrowUp');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe('date');
        keys.stop();
        expect(keys.prevented).toEqual([
          ['ArrowDown', true],
          ['Escape', true],
          ['ArrowUp', true],
        ]);
        expect(opens(mounted)).toEqual([true, false, true]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'the arrows open on the selected option',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['banana'] },
        });
        await openWith(mounted, keyboard, 'ArrowUp');
        expect(highlighted(mounted)).toBe('banana');
        await keyboard.press('Escape');
        await closed(mounted);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe('banana');
      },
      PHASE,
    );

    scenario(
      'the arrows move the highlight past disabled options and stop at the ends',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, disabledKeys: ['cherry'] },
          events: EVENTS,
        });
        await openWith(mounted, keyboard);
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('banana');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('date');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('date');
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('banana');
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'from no highlight, ArrowDown highlights the first match and ArrowUp the last, skipping filtered-out options',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        input(mounted).focus();
        await typeText(keyboard, 'e');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe(null);
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('date');
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('cherry');
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('apple');
        await keyboard.press('b');
        expect(highlighted(mounted)).toBe(null);
      },
      PHASE,
    );

    scenario(
      'shouldFocusWrap wraps the arrows from the last option to the first',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, shouldFocusWrap: true },
        });
        await openWith(mounted, keyboard, 'ArrowUp');
        expect(highlighted(mounted)).toBe('date');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('apple');
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('date');
      },
      PHASE,
    );

    scenario(
      'Alt+ArrowDown opens with nothing highlighted, and Alt+ArrowUp closes keeping the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        mounted.clearEvents();
        const keys = watchKeys(mounted);
        await chord(keyboard, ['Alt'], 'ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe(null);
        await keyboard.press('ArrowDown');
        await chord(keyboard, ['Alt'], 'ArrowUp');
        await closed(mounted);
        keys.stop();
        expect(
          keys.prevented.filter(([key]) => key.startsWith('Arrow')),
        ).toEqual([
          ['ArrowDown', true],
          ['ArrowDown', true],
          ['ArrowUp', true],
        ]);
        expect(changes(mounted)).toEqual([]);
        expect(opens(mounted)).toEqual([true, false]);
      },
      PHASE,
    );

    scenario(
      'Home, End, ArrowLeft and ArrowRight are left to the caret and clear the highlight',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        const field = input(mounted);
        field.focus();
        await typeText(keyboard, 'ap');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        const keys = watchKeys(mounted);
        for (const key of ['Home', 'End', 'ArrowLeft', 'ArrowRight']) {
          await keyboard.press('ArrowDown');
          expect(highlighted(mounted)).toBe('apple');
          await keyboard.press(key);
          expect(highlighted(mounted), key).toBe(null);
        }
        keys.stop();
        expect(keys.prevented.filter(([key]) => key !== 'ArrowDown')).toEqual([
          ['Home', false],
          ['End', false],
          ['ArrowLeft', false],
          ['ArrowRight', false],
        ]);
        expect(isOpen(mounted)).toBe(true);
      },
      PHASE,
    );

    scenario(
      'PageDown and PageUp move a highlight by a page of the list, and are left alone without one',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ items: MANY, listClass: 'sc-scroll' }),
          props: { items: MANY },
        });
        input(mounted).focus();
        const keys = watchKeys(mounted);
        await chord(keyboard, ['Alt'], 'ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('PageDown');
        expect(highlighted(mounted)).toBe(null);
        await keyboard.press('ArrowDown');
        await keyboard.press('PageDown');
        expect(highlighted(mounted)).toBe('item-4');
        await keyboard.press('PageUp');
        expect(highlighted(mounted)).toBe('item-0');
        keys.stop();
        expect(
          keys.prevented.filter(([key]) => key.startsWith('Page')),
        ).toEqual([
          ['PageDown', false],
          ['PageDown', true],
          ['PageUp', true],
        ]);
      },
      PHASE,
    );

    scenario(
      'Enter chooses the highlighted option: the value, its text, the list closed, focus kept',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await openWith(mounted, keyboard);
        mounted.clearEvents();
        await keyboard.press('ArrowDown');
        const keys = watchKeys(mounted);
        await keyboard.press('Enter');
        keys.stop();
        expect(keys.prevented).toEqual([['Enter', true]]);
        expect(changes(mounted)).toEqual([['banana']]);
        await closed(mounted);
        expect(input(mounted).value).toBe('Banana');
        expect(texts(mounted)).toEqual(['Banana']);
        expect(hiddenInput(mounted).value).toBe('banana');
        expect(option(mounted, 'banana').getAttribute('aria-selected')).toBe(
          'true',
        );
        expect(active(mounted)).toBe(input(mounted));
        expect(input(mounted).hasAttribute('aria-activedescendant')).toBe(
          false,
        );
        expect(opens(mounted)).toEqual([false]);
      },
      PHASE,
    );

    scenario(
      'choosing the selected option again closes the list with no change',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['cherry'] },
          events: EVENTS,
        });
        await openWith(mounted, keyboard);
        expect(highlighted(mounted)).toBe('cherry');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('Cherry');
      },
      PHASE,
    );

    scenario(
      'Escape on the open list closes it and keeps the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'ba');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        const keys = watchKeys(mounted);
        await keyboard.press('Escape');
        keys.stop();
        await closed(mounted);
        expect(keys.prevented).toEqual([['Escape', true]]);
        expect(input(mounted).value).toBe('ba');
        expect(mounted.state().value).toEqual([]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Escape on the closed input reverts typed text, and is left alone when there is none',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['apple'] },
          events: EVENTS,
        });
        await retype(mounted, keyboard, 'ba');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        const keys = watchKeys(mounted);
        await keyboard.press('Escape');
        await closed(mounted);
        expect(input(mounted).value).toBe('ba');
        await keyboard.press('Escape');
        expect(input(mounted).value).toBe('Apple');
        await keyboard.press('Escape');
        keys.stop();
        expect(keys.prevented).toEqual([
          ['Escape', true],
          ['Escape', true],
          ['Escape', false],
        ]);
        expect(texts(mounted).at(-1)).toBe('Apple');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Tab closes the list without choosing the highlighted option; Shift+Tab too',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'a');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('banana');
        await keyboard.tab();
        await closed(mounted);
        expect(active(mounted)).toBe(byId(mounted, 'after'));
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('');

        await openWith(mounted, keyboard);
        await keyboard.tab({ isBackward: true });
        await closed(mounted);
        expect(active(mounted)).toBe(byId(mounted, 'before'));
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'keys with Ctrl, and keys during IME composition, are left to the browser',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        const keys = watchKeys(mounted);
        await chord(keyboard, ['Control'], 'ArrowDown');
        keys.stop();
        expect(keys.prevented.at(-1)).toEqual(['ArrowDown', false]);
        expect(isOpen(mounted)).toBe(false);

        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        for (const key of ['ArrowDown', 'Enter']) {
          const composing = new KeyboardEvent('keydown', {
            key,
            isComposing: true,
            bubbles: true,
            cancelable: true,
          });
          input(mounted).dispatchEvent(composing);
          expect(composing.defaultPrevented, key).toBe(false);
        }
        expect(highlighted(mounted)).toBe('apple');
        expect(isOpen(mounted)).toBe(true);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('settling the text', () => {
    scenario(
      'Enter selects the option the text names, ignoring case, and the form still submits',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ inForm: true }),
          props: { items: FRUIT },
          events: EVENTS,
        });
        const submitted: unknown[] = [];
        form(mounted).addEventListener('submit', (event) => {
          event.preventDefault();
          submitted.push(new FormData(form(mounted)).get('fruit'));
        });
        input(mounted).focus();
        await typeText(keyboard, 'cherry');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['cherry']]);
        expect(input(mounted).value).toBe('Cherry');
        await closed(mounted);
        await expect.poll(() => submitted).toEqual(['cherry']);
      },
      PHASE,
    );

    scenario(
      'Enter selects the only option the text matches',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'nan');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['banana']]);
        expect(input(mounted).value).toBe('Banana');
      },
      PHASE,
    );

    scenario(
      'text that matches several options or none reverts; blank text clears the value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['apple'] },
          events: EVENTS,
        });
        await retype(mounted, keyboard, 'a');
        await keyboard.press('Enter');
        expect(input(mounted).value).toBe('Apple');
        await retype(mounted, keyboard, 'zz');
        await keyboard.press('Enter');
        expect(input(mounted).value).toBe('Apple');
        expect(changes(mounted)).toEqual([]);

        await retype(mounted, keyboard, '');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([[]]);
        expect(input(mounted).value).toBe('');
        expect(hiddenInput(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'disabled options never match the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, disabledKeys: ['date'] },
          events: EVENTS,
        });
        await retype(mounted, keyboard, 'date');
        await keyboard.press('Enter');
        expect(input(mounted).value).toBe('');
        await retype(mounted, keyboard, 'dat');
        await keyboard.press('Enter');
        expect(input(mounted).value).toBe('');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'allowsCustomValue: unmatched text becomes the value, trimmed; matching text still selects the option',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, allowsCustomValue: true },
          events: EVENTS,
        });
        await retype(mounted, keyboard, 'Mango ');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['Mango']]);
        expect(input(mounted).value).toBe('Mango');
        expect(hiddenInput(mounted).value).toBe('Mango');

        await retype(mounted, keyboard, 'banana');
        await keyboard.press('Enter');
        expect(changes(mounted).at(-1)).toEqual(['banana']);
        expect(input(mounted).value).toBe('Banana');
      },
      PHASE,
    );

    scenario(
      'focus leaving settles the text before the press that moved it acts',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        const seen: unknown[] = [];
        byId(mounted, 'other').addEventListener('click', () => {
          seen.push(mounted.state().value);
        });
        input(mounted).focus();
        await typeText(keyboard, 'che');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(byId(mounted, 'other'));
        await closed(mounted);
        expect(seen).toEqual([['cherry']]);
        expect(input(mounted).value).toBe('Cherry');
        expect(changes(mounted)).toEqual([['cherry']]);
      },
      PHASE,
    );

    scenario(
      'focus leaving settles the text and closes the list with no root rendered',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ hasRoot: false }),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        expect(input(mounted).hasAttribute('data-focus-within')).toBe(true);
        await typeText(keyboard, 'che');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        byId(mounted, 'after').focus();
        await closed(mounted);
        expect(input(mounted).value).toBe('Cherry');
        expect(changes(mounted)).toEqual([['cherry']]);
        expect(details(mounted, 'focusChange')).toEqual([true, false]);
      },
      PHASE,
    );

    scenario(
      'a controlled inputValue is the text, and typing reports the next text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, inputValue: 'Ch' },
          events: EVENTS,
        });
        expect(input(mounted).value).toBe('Ch');
        await mounted.setProps({ inputValue: 'Ba' });
        expect(input(mounted).value).toBe('Ba');
        const field = input(mounted);
        field.focus();
        field.setSelectionRange(2, 2);
        await keyboard.press('n');
        expect(texts(mounted)).toEqual(['Ban']);
        expect(field.value).toBe('Ban');
        await mounted.setProps({ inputValue: 'Ban' });
        expect(field.value).toBe('Ban');
        expect(shownKeys(mounted)).toEqual(['banana']);
      },
      PHASE,
    );

    scenario(
      'Enter chooses what was typed while its owner still has to answer, and no answer takes the text away',
      async ({ mount, keyboard }) => {
        for (const last of [['Enter'], ['ArrowDown', 'Enter']]) {
          await inTime(async () => {
            const mounted = await mount({
              template: fruit(),
              props: { items: FRUIT, inputValue: '' },
              events: EVENTS,
            });
            input(mounted).focus();
            for (const key of ['c', 'h', ...last]) await keyboard.press(key);
            expect(changes(mounted)).toEqual([['cherry']]);
            const asked = texts(mounted) as string[];
            expect(asked).toEqual(['c', 'ch', 'Cherry']);
            for (const inputValue of asked) {
              expect(input(mounted).value).toBe('Cherry');
              await mounted.setProps({ inputValue });
            }
            expect(input(mounted).value).toBe('Cherry');
          });
        }
      },
      ON_ITS_WAY,
    );
  });

  group('actions', () => {
    scenario(
      'open() opens the list as the button does, leaving focus where it is; close() closes it and keeps the text',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['banana'] },
          events: EVENTS,
        });
        const before = byId(mounted, 'before');
        before.focus();
        const text = input(mounted).value;

        await mounted.call('open');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(before);
        expect(highlighted(mounted)).toBe('banana');
        expect(
          option(mounted, 'banana').hasAttribute('data-focus-visible'),
        ).toBe(false);
        expect(shownKeys(mounted)).toEqual(
          mounted.parts('option').map((element) => element.dataset.key!),
        );

        await mounted.call('close');
        await closed(mounted);
        expect(input(mounted).value).toBe(text);
        expect(active(mounted)).toBe(before);
        expect(opens(mounted)).toEqual([true, false]);
        expect(changes(mounted)).toEqual([]);
        expect(texts(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'open() does nothing while disabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, isDisabled: true },
          events: EVENTS,
        });
        await mounted.call('open');
        await pause(100);
        expect(isShown(mounted)).toBe(false);
        expect(opens(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'controlled, open() and close() only report; the consumer opens and closes the list',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, isOpen: false },
          events: EVENTS,
        });
        await mounted.call('open');
        await pause(100);
        expect(isShown(mounted)).toBe(false);
        expect(opens(mounted)).toEqual([true]);

        await mounted.setProps({ isOpen: true });
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await mounted.call('close');
        await pause(100);
        expect(isShown(mounted)).toBe(true);
        expect(opens(mounted)).toEqual([true, false]);

        await mounted.setProps({ isOpen: false });
        await closed(mounted);
      },
      PHASE,
    );
  });

  group('pointer and touch', () => {
    scenario(
      'a press on the wrapper outside the input and the button focuses the input and opens nothing; on the rest of the root, not',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit({
            hasDescription: true,
            inWrapper: [h('span', { id: 'prefix' }, '#')],
          }),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'prefix'));
        expect(active(mounted)).toBe(input(mounted));
        await pause(100);
        expect(isOpen(mounted)).toBe(false);
        expect(opens(mounted)).toEqual([]);

        byId(mounted, 'before').focus();
        await pointer.click(mounted.part('description'));
        expect(active(mounted)).not.toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'a mouse press on the button opens the list on press start, highlighting the selected option, and focuses the input',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['banana'] },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await pointer.down(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
        expect(highlighted(mounted)).toBe('banana');
        expect(
          option(mounted, 'banana').hasAttribute('data-focus-visible'),
        ).toBe(false);
        await pointer.up();
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        expect(opens(mounted)).toEqual([true]);

        await pointer.click(button(mounted));
        await closed(mounted);
        await pause(100);
        expect(isOpen(mounted)).toBe(false);
        expect(opens(mounted)).toEqual([true, false]);
        expect(active(mounted)).toBe(input(mounted));
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'with nothing selected, the button opens the list with nothing highlighted',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe(null);
        expect(active(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'a click on an option chooses it, closes the list and keeps focus in the input',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, 'date'));
        await expect.poll(() => changes(mounted)).toEqual([['date']]);
        await closed(mounted);
        expect(input(mounted).value).toBe('Date');
        expect(active(mounted)).toBe(input(mounted));
        expect(details(mounted, 'focusChange')).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'a press on an option shows its text at once, though an input method composes what was typed',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        compose(input(mounted), 'dat');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        // A screen reader's click, which ends no composition.
        option(mounted, 'date').click();
        await expect.poll(() => changes(mounted)).toEqual([['date']]);
        await expect.poll(() => input(mounted).value).toBe('Date');
      },
      PHASE,
    );

    scenario(
      'a hovering mouse highlights options, never a disabled one',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, disabledKeys: ['date'] },
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.move(option(mounted, 'cherry'));
        const cherry = option(mounted, 'cherry');
        expect(highlighted(mounted)).toBe('cherry');
        expect(cherry.hasAttribute('data-hovered')).toBe(true);
        expect(cherry.hasAttribute('data-focused')).toBe(true);
        expect(cherry.hasAttribute('data-focus-visible')).toBe(false);
        await pointer.move(option(mounted, 'date'));
        expect(option(mounted, 'date').hasAttribute('data-hovered')).toBe(
          false,
        );
        expect(highlighted(mounted)).toBe('cherry');
      },
      PHASE,
    );

    scenario(
      'a press on a disabled option does nothing and the list stays open',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, disabledKeys: ['date'] },
          events: EVENTS,
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, 'date'));
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press on the input while the list is open keeps it open',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'ap');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(input(mounted));
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        expect(opens(mounted)).toEqual([true]);
        expect(input(mounted).value).toBe('ap');
      },
      PHASE,
    );

    scenario(
      'a press outside closes the list, settles the text, and acts on what it hit',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'nan');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(byId(mounted, 'after'));
        await closed(mounted);
        expect(active(mounted)).toBe(byId(mounted, 'after'));
        expect(changes(mounted)).toEqual([['banana']]);
        expect(input(mounted).value).toBe('Banana');
      },
      PHASE,
    );

    scenario(
      "a screen reader's click on the button opens the list on the first option, and on an option chooses it",
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        button(mounted).click();
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe('apple');
        expect(active(mounted)).toBe(input(mounted));
        option(mounted, 'cherry').click();
        await expect.poll(() => changes(mounted)).toEqual([['cherry']]);
        await closed(mounted);
        expect(input(mounted).value).toBe('Cherry');
      },
      PHASE,
    );

    scenario(
      'touch: a finger down on the button opens nothing; the tap opens the list and focuses the input',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await touch.down(button(mounted));
        await pause(100);
        expect(isOpen(mounted)).toBe(false);
        await touch.up();
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
        expect(highlighted(mounted)).toBe(null);
      },
      TOUCH,
    );

    scenario(
      'touch: a tap on an option chooses it and keeps focus in the input',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await touch.tap(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await touch.tap(option(mounted, 'banana'));
        await expect.poll(() => changes(mounted)).toEqual([['banana']]);
        await closed(mounted);
        await pause(100);
        expect(active(mounted)).toBe(input(mounted));
        expect(input(mounted).value).toBe('Banana');
      },
      TOUCH,
    );
  });

  group('the label', () => {
    scenario(
      'a press on the label focuses the input without opening the list',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await pointer.click(mounted.part('label'));
        await expect.poll(() => active(mounted)).toBe(input(mounted));
        await pause(100);
        expect(isOpen(mounted)).toBe(false);
        expect(opens(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('loading', () => {
    scenario(
      'the list is busy at once; the named parts carry data-loading only once a load outlasts loadingDelay, and lose it as it ends',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, loadingDelay: 300 },
        });
        const list = mounted.part('list');
        expect(list.hasAttribute('aria-busy')).toBe(false);
        await mounted.setProps({ isLoading: true });
        expect(list.getAttribute('aria-busy')).toBe('true');
        expectOnEveryPart(mounted, 'data-loading', false);
        await expect
          .poll(() => mounted.part('root').hasAttribute('data-loading'))
          .toBe(true);
        expectOnEveryPart(mounted, 'data-loading', true);
        await mounted.setProps({ isLoading: false });
        expect(list.hasAttribute('aria-busy')).toBe(false);
        expectOnEveryPart(mounted, 'data-loading', false);
      },
      LOADING,
    );

    scenario(
      'without the empty part, typing while loading opens the list on text nothing matches and keeps it open; once loaded, typing closes it again',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ hasEmpty: false }),
          props: { items: FRUIT, isLoading: true },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'xy');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual([]);
        await typeText(keyboard, 'z');
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        await mounted.setProps({ isLoading: false });
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        await typeText(keyboard, 'q');
        await closed(mounted);
        expect(opens(mounted)).toEqual([true, false]);
      },
      LOADING,
    );

    scenario(
      'while loading no option count is announced; when the load ends while the list shows, the count is',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, filter: false, isLoading: true },
        });
        input(mounted).focus();
        const heard = await listen();
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await mounted.setProps({ items: FRUIT.slice(0, 3) });
        await pause(100);
        expect(await heard()).toEqual([]);
        await mounted.setProps({ isLoading: false });
        await expect.poll(heard).toEqual(['polite: 3 options available']);

        await keyboard.press('Escape');
        await closed(mounted);
        await mounted.setProps({ isLoading: true });
        await mounted.setProps({ isLoading: false });
        await pause(100);
        expect(await heard()).toHaveLength(1);
      },
      LOADING,
    );
  });

  group('states', () => {
    scenario(
      'disabled: the input, the button and the hidden input are disabled, nothing opens, every part is marked',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: fruit({ inForm: true }),
          props: { items: FRUIT, isDisabled: true, defaultValue: ['apple'] },
          events: EVENTS,
        });
        expect(input(mounted).disabled).toBe(true);
        expect(button(mounted).disabled).toBe(true);
        expect(hiddenInput(mounted).disabled).toBe(true);
        expect(new FormData(form(mounted)).has('fruit')).toBe(false);
        expectOnEveryPart(mounted, 'data-disabled', true);
        await pointer.click(button(mounted));
        button(mounted).click();
        byId(mounted, 'before').focus();
        await keyboard.tab();
        await pause(100);
        expect(isOpen(mounted)).toBe(false);
        expect(active(mounted)).not.toBe(input(mounted));
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'read-only: the list opens and the highlight moves, but nothing selects and the text stays',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, isReadOnly: true, defaultValue: ['apple'] },
          events: EVENTS,
        });
        expect(input(mounted).readOnly).toBe(true);
        expect(mounted.part('list').getAttribute('aria-readonly')).toBe('true');
        expectOnEveryPart(mounted, 'data-readonly', true);
        input(mounted).focus();
        await keyboard.press('b');
        expect(input(mounted).value).toBe('Apple');
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('banana');
        await keyboard.press('Enter');
        await pointer.click(option(mounted, 'cherry'));
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        expect(mounted.state().value).toEqual(['apple']);
        expect(changes(mounted)).toEqual([]);
        expect(texts(mounted)).toEqual([]);
        await keyboard.press('Escape');
        await closed(mounted);
      },
      PHASE,
    );

    scenario(
      'required and invalid: on the input, natively required, the error shown and linked',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, isRequired: true },
        });
        const field = input(mounted);
        expect(field.getAttribute('aria-required')).toBe('true');
        expect(field.required).toBe(true);
        expectOnEveryPart(mounted, 'data-required', true);
        await mounted.setProps({ isInvalid: true });
        expect(field.getAttribute('aria-invalid')).toBe('true');
        expect(field.getAttribute('aria-describedby')).toBe(
          mounted.part('error').id,
        );
        expect(mounted.part('error').hidden).toBe(false);
        expectOnEveryPart(mounted, 'data-invalid', true);
        expect(mounted.state().isErrorShown).toBe(true);
      },
      PHASE,
    );

    scenario(
      'with no items, the list opens on the empty part, which describes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ items: [] }),
          props: { items: [] },
        });
        await openWith(mounted, keyboard);
        const list = mounted.part('list');
        expect(mounted.part('empty').hidden).toBe(false);
        expect(list.getAttribute('aria-describedby')).toBe(
          mounted.part('empty').id,
        );
        expect(highlighted(mounted)).toBe(null);
        expect(mounted.state().isEmpty).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
      },
      PHASE,
    );
  });

  group('forms', () => {
    scenario(
      'the hidden input submits the selected key or a custom value; the input submits nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({ inForm: true }),
          props: { items: FRUIT, allowsCustomValue: true },
        });
        const entries = () => Array.from(new FormData(form(mounted)).entries());
        expect(entries()).toEqual([['fruit', '']]);
        await mounted.setProps({ value: ['cherry'] });
        expect(entries()).toEqual([['fruit', 'cherry']]);
        await mounted.setProps({ value: ['Mango'] });
        expect(entries()).toEqual([['fruit', 'Mango']]);
      },
      PHASE,
    );

    scenario(
      'the form keeps the changed value when the app renders again with the same props',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({ inForm: true }),
          props: { items: FRUIT, value: ['banana'] },
        });
        const sent = () => new FormData(form(mounted)).get('fruit');
        await mounted.setProps({ value: ['cherry'] });
        expect(sent()).toBe('cherry');
        await mounted.setProps({});
        expect(sent()).toBe('cherry');
      },
      PHASE,
    );

    scenario(
      'a form reset restores the default value and its text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ inForm: true }),
          props: { items: FRUIT, defaultValue: ['banana'] },
        });
        await retype(mounted, keyboard, 'che');
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        expect(mounted.state().value).toEqual(['cherry']);
        form(mounted).reset();
        await expect.poll(() => mounted.state().value).toEqual(['banana']);
        await expect.poll(() => input(mounted).value).toBe('Banana');
        await expect.poll(() => hiddenInput(mounted).value).toBe('banana');
      },
      PHASE,
    );

    scenario(
      'a form reset follows a default set after mount, with or without a change',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ inForm: true }),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await mounted.setProps({ defaultValue: ['banana'] });
        await expect.poll(() => input(mounted).value).toBe('Banana');

        // Unchanged: the default stays, and nothing is reported.
        form(mounted).reset();
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(mounted.state().value).toEqual(['banana']);
        expect(input(mounted).value).toBe('Banana');
        expect(hiddenInput(mounted).value).toBe('banana');
        expect(changes(mounted)).toEqual([]);

        // Changed, then a new default: the reset goes back to it.
        await retype(mounted, keyboard, 'che');
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await mounted.setProps({ defaultValue: ['apple'] });
        expect(mounted.state().value).toEqual(['cherry']);
        form(mounted).reset();
        await expect.poll(() => mounted.state().value).toEqual(['apple']);
        await expect.poll(() => input(mounted).value).toBe('Apple');
        await expect.poll(() => hiddenInput(mounted).value).toBe('apple');
        expect(changes(mounted)).toEqual([['cherry'], ['apple']]);
      },
      PHASE,
    );

    scenario(
      'a required combo box with no value blocks the submit and takes focus',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({ inForm: true }),
          props: { items: FRUIT, isRequired: true },
        });
        let submits = 0;
        form(mounted).addEventListener('submit', (event) => {
          submits++;
          event.preventDefault();
        });
        byId(mounted, 'before').focus();
        form(mounted).requestSubmit();
        await expect.poll(() => active(mounted)).toBe(input(mounted));
        expect(submits).toBe(0);
        // Firefox's validation bubble closes as focus leaves, so it doesn't
        // cover the next scenario.
        byId(mounted, 'before').focus();
        await mounted.setProps({ value: ['apple'] });
        await expect.poll(() => input(mounted).value).toBe('Apple');
        form(mounted).requestSubmit();
        expect(submits).toBe(1);
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'focus within is reported once for the input, the button and the popup together',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        input(mounted).focus();
        expectOnEveryPart(mounted, 'data-focus-within', true);
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, 'banana'));
        await closed(mounted);
        expect(active(mounted)).toBe(input(mounted));
        byId(mounted, 'after').focus();
        expect(details(mounted, 'focusChange')).toEqual([true, false]);
        expectOnEveryPart(mounted, 'data-focus-within', false);
      },
      PHASE,
    );

    scenario(
      'keyboard focus shows focus-visible on every part, and on the option the keys highlight',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(active(mounted)).toBe(input(mounted));
        expectOnEveryPart(mounted, 'data-focus-visible', true);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(
          option(mounted, 'apple').hasAttribute('data-focus-visible'),
        ).toBe(true);
        expect(mounted.state()).toMatchObject({
          isFocusWithin: true,
          isFocusVisible: true,
          focusedKey: 'apple',
        });
      },
      PHASE,
    );

    scenario(
      'the keys scroll the highlighted option into view',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit({ items: MANY, listClass: 'sc-scroll' }),
          props: { items: MANY },
        });
        await openWith(mounted, keyboard, 'ArrowUp');
        expect(highlighted(mounted)).toBe('item-19');
        const list = mounted.part('list').getBoundingClientRect();
        const box = option(mounted, 'item-19').getBoundingClientRect();
        expect(box.top).toBeGreaterThanOrEqual(list.top - 1);
        expect(box.bottom).toBeLessThanOrEqual(list.bottom + 1);
      },
      PHASE,
    );
  });

  group('state', () => {
    scenario(
      'public state follows the text, the highlight, the popup and the value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        expect(mounted.state()).toEqual({
          value: [],
          inputValue: '',
          isOpen: false,
          isExiting: false,
          focusedKey: null,
          isEmpty: false,
          isDisabled: false,
          isReadOnly: false,
          isRequired: false,
          isInvalid: false,
          isErrorShown: false,
          isFocusWithin: false,
          isFocusVisible: false,
          isFiltered: false,
          query: '',
          isVirtualized: false,
          renderedKeys: ['apple', 'banana', 'cherry', 'date'],
          renderedSections: [],
        });
        input(mounted).focus();
        await typeText(keyboard, 'b');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(mounted.state()).toMatchObject({
          inputValue: 'b',
          isOpen: true,
          focusedKey: null,
          isFocusWithin: true,
          isFiltered: true,
          query: 'b',
        });
        await keyboard.press('ArrowDown');
        expect(mounted.state().focusedKey).toBe('banana');
        await keyboard.press('Enter');
        await closed(mounted);
        expect(mounted.state()).toMatchObject({
          value: ['banana'],
          inputValue: 'Banana',
          isOpen: false,
          focusedKey: null,
          isFiltered: false,
          query: '',
        });
      },
      EXITING,
    );

    scenario(
      'isFiltered and query follow typing; ArrowDown opens on every option, and only the revert on a second Escape stops the filter',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual([
          'apple',
          'banana',
          'cherry',
          'date',
        ]);
        expect(mounted.state()).toMatchObject({ isFiltered: false, query: '' });

        await typeText(keyboard, ' ch');
        expect(shownKeys(mounted)).toEqual(['cherry']);
        expect(mounted.state()).toMatchObject({
          inputValue: ' ch',
          isFiltered: true,
          query: 'ch',
        });

        await keyboard.press('Escape');
        await closed(mounted);
        expect(mounted.state()).toMatchObject({
          inputValue: ' ch',
          isFiltered: true,
          query: 'ch',
        });
        await keyboard.press('Escape');
        expect(mounted.state()).toMatchObject({
          inputValue: '',
          isFiltered: false,
          query: '',
        });
      },
      FILTER_STATE,
    );

    scenario(
      'a controlled combo box that refuses to close stays open',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, isOpen: true },
          events: EVENTS,
        });
        await expect.poll(() => isOpen(mounted)).toBe(true);
        input(mounted).focus();
        await keyboard.press('Escape');
        expect(opens(mounted)).toEqual([false]);
        expect(isOpen(mounted)).toBe(true);
        await mounted.setProps({ isOpen: false });
        await closed(mounted);
      },
      PHASE,
    );

    scenario(
      'isExiting while it closes, until its exit animation ends',
      async ({ mount }) => {
        const mounted = await mount({
          template: [HELD_EXIT, ...fruit()],
          props: { items: FRUIT },
        });
        await expectExitInState(mounted, mounted.part('popover'));
      },
      EXITING,
    );

    scenario(
      'typing, opening, highlighting and uncontrolled selection never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        input(mounted).focus();
        await typeText(keyboard, 'b');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await closed(mounted);
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.move(option(mounted, 'date'));
        await pointer.click(option(mounted, 'date'));
        await closed(mounted);
        expect(changes(mounted)).toEqual([['banana'], ['date']]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the closed input as a combobox named by the label, with its text',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, defaultValue: ['apple'] },
        });
        const phrases = await spoken();
        expect(phrases).toContain(
          'combobox, Fruit, Apple, has popup listbox, not expanded, autocomplete in list, 1 control',
        );
        expect(phrases).not.toContain('listbox, Fruit, orientated vertically');
        await mounted.setProps({ value: [] });
        expect(await spoken()).toContain(
          'combobox, Fruit, has popup listbox, not expanded, autocomplete in list, 1 control',
        );
      },
      PHASE,
    );

    scenario(
      'reads the description, the error, invalid and required',
      async ({ mount, spoken }) => {
        await mount({
          template: fruit({ hasDescription: true }),
          props: { items: FRUIT, isInvalid: true, isRequired: true },
        });
        expect(await spoken()).toContain(
          'combobox, Fruit, Pick some Pick one, has popup listbox, not expanded, autocomplete in list, 1 control, invalid, required',
        );
      },
      PHASE,
    );

    scenario(
      'reads a read-only and a disabled combo box',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, isReadOnly: true },
        });
        expect(await spoken()).toContain(
          'combobox, Fruit, has popup listbox, not expanded, autocomplete in list, 1 control, read only',
        );
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        expect(await spoken()).toContain(
          'combobox, Fruit, has popup listbox, not expanded, autocomplete in list, 1 control, disabled',
        );
      },
      PHASE,
    );

    scenario(
      'reads the button by its own label and the field',
      async ({ mount, spoken }) => {
        await mount({ template: fruit(), props: { items: FRUIT } });
        expect(await spoken()).toContain(
          'button, Show suggestions Fruit, 1 control, not expanded, has popup listbox',
        );
      },
      PHASE,
    );

    scenario(
      'reads the open list and the active descendant, and not the filtered-out options',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        input(mounted).focus();
        await typeText(keyboard, 'a');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        let phrases = await spoken();
        expect(phrases).toContain(
          'combobox, Fruit, a, has popup listbox, expanded, autocomplete in list, 1 control',
        );
        expect(phrases).toContain('listbox, Fruit, orientated vertically');
        expect(
          phrases.filter((phrase) => phrase.startsWith('option, ')),
        ).toHaveLength(3);
        expect(
          phrases.some((phrase) => phrase.startsWith('option, Cherry')),
        ).toBe(false);

        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        phrases = await spoken();
        expect(phrases).toContain(
          'combobox, Fruit, a, has popup listbox, expanded, active descendant Banana, autocomplete in list, 1 control',
        );
      },
      PHASE,
    );
  });
  group('virtualization', () => {
    scenario(
      'ArrowUp opens on the last option, rendered, named as the active descendant and scrolled into view',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: virtualFruit(),
          props: VIRTUAL,
        });
        input(mounted).focus();
        await keyboard.press('ArrowUp');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe('item-999');
        const last = option(mounted, 'item-999');
        expect(isInView(mounted, last)).toBe(true);
        expect(last.getAttribute('aria-posinset')).toBe('1000');
        expect(last.getAttribute('aria-setsize')).toBe('1000');
      },
      PHASE,
    );

    scenario(
      'the active descendant names a rendered option after every move',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: virtualFruit(),
          props: VIRTUAL,
        });
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe('item-0');
        for (const key of ['item-5', 'item-10', 'item-15']) {
          await keyboard.press('PageDown');
          expect(highlighted(mounted)).toBe(key);
          expect(isInView(mounted, option(mounted, key))).toBe(true);
        }
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('item-14');
      },
      PHASE,
    );

    scenario(
      'typing renders the matching options, numbered among the matches',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: virtualFruit(),
          props: VIRTUAL,
        });
        input(mounted).focus();
        await typeText(keyboard, 'Item 99');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        const matches = [
          'item-99',
          ...Array.from({ length: 10 }, (_, index) => `item-99${index}`),
        ];
        await expect.poll(() => renderedKeys(mounted)).toEqual(matches);
        expect(mounted.state().renderedKeys).toEqual(matches);
        expect(option(mounted, 'item-99').getAttribute('aria-posinset')).toBe(
          '1',
        );
        expect(option(mounted, 'item-999').getAttribute('aria-setsize')).toBe(
          '11',
        );
      },
      PHASE,
    );

    scenario(
      'the button opens the list scrolled to the selected option',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: virtualFruit(),
          props: { ...VIRTUAL, defaultValue: ['item-500'] },
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await expect.poll(() => highlighted(mounted)).toBe('item-500');
        expect(isInView(mounted, option(mounted, 'item-500'))).toBe(true);
      },
      PHASE,
    );

    scenario(
      'reads a highlighted option outside the first view as the active descendant',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: virtualFruit(),
          props: VIRTUAL,
        });
        input(mounted).focus();
        await keyboard.press('ArrowUp');
        await expect.poll(() => highlighted(mounted)).toBe('item-999');
        const phrases = await spoken();
        expect(phrases).toContain(
          'combobox, Fruit, has popup listbox, expanded, active descendant Item 999, autocomplete in list, 1 control',
        );
        expect(phrases).toContain(
          'option, Item 999, not selected, position 1000, set size 1000',
        );
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'the arrows move the screen reader to each highlighted option, and Enter reads the field with the chosen text',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            field: /Fruit list box pop up collapsed combo box/,
            first: /^Apple$/,
            next: /^Banana$/,
            chosen: /Banana/,
          },
          nvda: {
            field:
              /Fruit, combo box, collapsed, has auto complete, editable, blank/,
            first: /Apple, list item, focused, 1 of 4/,
            next: /Banana, list item, focused, 2 of 4/,
            chosen:
              /Fruit, combo box, collapsed, has auto complete, editable, Banana/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.field);
        // What each reads as the list opens varies from run to run (NVDA: the
        // list or the option count; VoiceOver: the option or nothing), and
        // VoiceOver's speech for a later highlight isn't captured. Both move
        // to the highlighted option: their focus reports name it. Whether
        // VoiceOver speaks it waits for the manual pass (spec, Expected
        // spoken output).
        await screenReader.press('ArrowDown');
        expect.soft(await screenReader.readFocus()).toMatch(heard.first);
        await screenReader.press('ArrowDown');
        if (screenReader.name === 'nvda') {
          expect
            .soft(await screenReader.spoken())
            .toMatch(/Banana, not selected, 2 of 4/);
        }
        expect.soft(await screenReader.readFocus()).toMatch(heard.next);
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(heard.chosen);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
