/**
 * TagField conformance, step 2 (suggestions), from the spec approved by
 * @tenphi on 2026-12-08, #362
 * (`packages/core/src/components/tag-field/spec.md`, Suggestions), with the
 * four details #414 settled: with `hasSuggestions` the input is Combobox's
 * combo box, controlling a multi-selectable list in a non-modal popover,
 * with its button; picking and unpicking toggle options, the list staying
 * open and the highlight on the option; typed text means add, naming an
 * option by its text, then ignoring case and accents, then its key, then
 * the only enabled option the filter shows; unlisted text refused, or
 * dropped as focus leaves; custom values with `allowsCustomValue`; options
 * disabled while the field is full; remembered option texts; the keys,
 * presses and states around the list; the announcements, the hidden
 * select, the actions, public state, render counts, spoken output and the
 * agent bridge.
 *
 * Phase 34. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * As in step 1's suite, the template renders a tag for each value a
 * scenario starts with; a value added later has none, so its tag is read
 * from the public state. Every scenario passes `items`: reading the options
 * from markup is the element's own test.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import { HELD_EXIT, expectExitInState } from '../exit';
import type {
  TagFieldItem,
  TagFieldProps,
  TagFieldState,
  TagFieldTag,
} from './types';

type MountedField = Mounted<TagFieldProps, TagFieldState>;

const PHASE = { phase: 34 } as const;
/** `isExiting` in the public state (#643). */
const EXITING = { phase: 70 } as const;
const TOUCH = { phase: 34, needs: ['touch'] } as const;

const COMPONENT = 'tag-field';

/** The named parts every template renders and the state attributes reach. */
const PARTS = [
  'root',
  'label',
  'wrapper',
  'tagList',
  'input',
  'button',
  'popover',
  'list',
  'empty',
  'error',
];

const EVENTS = [
  'valueChange',
  'inputChange',
  'openChange',
  'focusChange',
  'tagsChange',
];

const BACKSPACE_HINT = 'Press Backspace to go to the selected values.';

const ANA = 'ana@acme.com';
const BO = 'bo@acme.com';
const CARA = 'cara@acme.com';
const DAN = 'dan@acme.com';
const EVE = 'eve@acme.com';

/** People keyed by their address. "a" matches Ana, Cara and Dan. */
const PEOPLE: readonly TagFieldItem[] = [
  { key: ANA, textValue: 'Ana' },
  { key: BO, textValue: 'Bo' },
  { key: CARA, textValue: 'Cara' },
  { key: DAN, textValue: 'Dan' },
  { key: EVE, textValue: 'Ève' },
];

const KEYS = PEOPLE.map((person) => person.key);

const TEXTS = new Map(PEOPLE.map((person) => [person.key, person.textValue!]));

/** The props every scenario starts from. */
const SUGGESTIONS = { hasSuggestions: true, items: PEOPLE } as const;

/**
 * Fixed places: the field at (150, 30) with its label above the wrapper
 * (260×30 at y 50: the tags when inside, the input, then the 30px button);
 * the tags 60px wide; the popover 260px wide, 4px below the wrapper, its
 * options 24px tall; `#before` above-left and `#after` and `#other` below,
 * so nothing a scenario presses is covered. A filtered-out option stays out
 * of the layout.
 */
const LAYOUT = h(
  'style',
  null,
  `.tf-before { position: fixed; left: 0; top: 0; width: 100px }
   .tf-root { position: fixed; left: 150px; top: 30px; margin: 0 }
   .tf-label { display: block; height: 20px }
   .tf-wrapper { display: flex; align-items: center; width: 260px; height: 30px }
   .tf-input { flex: 1; min-width: 40px; height: 30px; margin: 0; padding: 0 4px; box-sizing: border-box }
   .tf-button { flex: none; width: 30px; height: 30px; margin: 0; padding: 0 }
   .tf-tags { display: flex; gap: 4px }
   .tf-tag { width: 60px; height: 24px }
   .tf-root p { margin: 0 }
   .tf-pop { width: 260px; margin: 4px 0 0; padding: 0; border: 0 }
   .tf-list { margin: 0; padding: 0; list-style: none }
   .tf-option { display: block; height: 24px; margin: 0; padding: 0 }
   .tf-root [hidden] { display: none }
   .tf-after { position: fixed; left: 0; top: 400px; width: 100px }
   .tf-other { position: fixed; left: 0; top: 440px }`,
);

interface RecipientsOptions {
  /** The values whose tags the template renders, in order. */
  readonly tags?: readonly string[];
  /** The tag list inside the wrapper, before the input, not below it. */
  readonly isInside?: boolean;
  /** Whether each tag renders a remove part. */
  readonly hasRemove?: boolean;
  readonly hasHiddenSelect?: boolean;
  /** Wrap the field in `<form id="native-form">`. */
  readonly inForm?: boolean;
}

/**
 * A tag field "Recipients" with suggestions: a root around the label, the
 * wrapper with the input and the button (its chevron hidden from assistive
 * technology), the tag list below the wrapper (or inside it, before the
 * input), the error with its text, and the popover with the list of
 * people and the empty part; the hidden select when asked. `#before` comes
 * before it, `#after` and `#other` after it.
 */
function recipients({
  tags = [],
  isInside = false,
  hasRemove = true,
  hasHiddenSelect = false,
  inForm = false,
}: RecipientsOptions = {}): TemplateNode[] {
  const tag = (key: string): TemplateElement =>
    h(
      'div',
      { part: 'tag', 'data-key': key, class: 'tf-tag' },
      h(
        'div',
        { part: 'tagCell', 'data-key': key },
        TEXTS.get(key) ?? key,
        ...(hasRemove
          ? [h('button', { part: 'tagRemove', 'data-key': key }, '×')]
          : []),
      ),
    );
  const tagList = h(
    'div',
    { part: 'tagList', class: 'tf-tags' },
    ...tags.map(tag),
  );
  const field = h(
    'div',
    { part: 'root', class: 'tf-root' },
    h('label', { part: 'label', class: 'tf-label' }, 'Recipients'),
    h(
      'div',
      { part: 'wrapper', class: 'tf-wrapper' },
      ...(isInside ? [tagList] : []),
      h('input', { part: 'input', class: 'tf-input' }),
      h(
        'button',
        { part: 'button', class: 'tf-button' },
        h('span', { 'aria-hidden': 'true' }, '▾'),
      ),
    ),
    ...(isInside ? [] : [tagList]),
    h('p', { part: 'error' }, h('span', { part: 'errorText' })),
    h(
      'div',
      { part: 'popover', class: 'tf-pop' },
      h(
        'ul',
        { part: 'list', class: 'tf-list' },
        ...PEOPLE.map((person) =>
          h(
            'li',
            { part: 'option', 'data-key': person.key, class: 'tf-option' },
            person.textValue!,
          ),
        ),
      ),
      h('p', { part: 'empty' }, 'No one matches'),
    ),
    ...(hasHiddenSelect
      ? [h('select', { part: 'hiddenSelect', name: 'recipients' })]
      : []),
  );
  return [
    LAYOUT,
    h('input', { id: 'before', class: 'tf-before', 'aria-label': 'Before' }),
    inForm ? h('form', { id: 'native-form' }, field) : field,
    h('input', { id: 'after', class: 'tf-after', 'aria-label': 'After' }),
    h('button', { id: 'other', class: 'tf-other' }, 'Other'),
  ];
}

function byId(mounted: { container: HTMLElement }, id: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(`#${id}`);
  if (!element) throw new Error(`No #${id} in the page`);
  return element;
}

const input = (mounted: MountedField) =>
  mounted.part('input') as HTMLInputElement;

const button = (mounted: MountedField) =>
  mounted.part('button') as HTMLButtonElement;

/** An item part for a key. */
function itemPart(
  mounted: MountedField,
  part: string,
  key: string,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

const option = (mounted: MountedField, key: string) =>
  itemPart(mounted, 'option', key);
const tag = (mounted: MountedField, key: string) =>
  itemPart(mounted, 'tag', key);

/** The keys of the options the filter leaves, in document order. */
function shownKeys(mounted: MountedField): string[] {
  return mounted
    .parts('option')
    .filter((element) => !element.hidden)
    .map((element) => element.dataset.key!);
}

/** The option `aria-activedescendant` points at, or `null`. */
function highlighted(mounted: MountedField): string | null {
  const id = input(mounted).getAttribute('aria-activedescendant');
  if (!id) return null;
  const element = mounted.container.ownerDocument.getElementById(id);
  return element?.dataset.key ?? null;
}

function active(mounted: { container: HTMLElement }): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** The popover is in the top layer. */
function isShown(mounted: MountedField): boolean {
  return mounted.part('popover').matches(':popover-open');
}

/** Open: the input says so and the popover is shown. */
function isOpen(mounted: MountedField): boolean {
  return (
    input(mounted).getAttribute('aria-expanded') === 'true' && isShown(mounted)
  );
}

/** Waits until the popover has closed. */
async function closed(mounted: MountedField): Promise<void> {
  await expect.poll(() => isShown(mounted)).toBe(false);
  expect(input(mounted).getAttribute('aria-expanded')).toBe('false');
}

function details(mounted: MountedField, name: string): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

const changes = (mounted: MountedField) => details(mounted, 'valueChange');
const inputChanges = (mounted: MountedField) => details(mounted, 'inputChange');
const opens = (mounted: MountedField) => details(mounted, 'openChange');
const focusChanges = (mounted: MountedField) => details(mounted, 'focusChange');
const tagChanges = (mounted: MountedField) => details(mounted, 'tagsChange');

/** The ids an attribute lists; empty when it is missing. */
function idList(element: Element, attribute: string): string[] {
  return element.getAttribute(attribute)?.split(' ').filter(Boolean) ?? [];
}

/** A state attribute is on every named part, or on none. */
function expectOnEveryPart(
  mounted: MountedField,
  attribute: string,
  present: boolean,
): void {
  for (const name of PARTS) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(present);
  }
}

/**
 * The field shows `message` as its error, or shows none: the error part,
 * its text, `aria-invalid` and the error in the input's description.
 */
function expectRefusal(mounted: MountedField, message: string | null): void {
  const isShownNow = message !== null;
  const field = input(mounted);
  const error = mounted.part('error');
  expect(error.hidden, 'error hidden').toBe(!isShownNow);
  expect(field.getAttribute('aria-invalid'), 'aria-invalid').toBe(
    isShownNow ? 'true' : null,
  );
  expect(idList(field, 'aria-describedby').includes(error.id)).toBe(isShownNow);
  expectOnEveryPart(mounted, 'data-invalid', isShownNow);
  if (isShownNow) {
    expect(mounted.part('errorText').textContent).toBe(message);
  }
  expect(mounted.state().rejection?.message ?? null).toBe(message);
}

/** Types `text` into whatever has focus, one key at a time. */
async function typeText(keyboard: KeyboardInput, text: string): Promise<void> {
  for (const character of text) {
    await keyboard.press(character === ' ' ? 'Space' : character);
  }
}

/** Focuses the input and types `text` at the end of what it holds. */
async function typeIn(
  mounted: MountedField,
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  const field = input(mounted);
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
  await typeText(keyboard, text);
}

/** Focuses the input, selects its text and types `text` over it. */
async function retype(
  mounted: MountedField,
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  const field = input(mounted);
  field.focus();
  field.select();
  await typeText(keyboard, text);
}

/** Focuses the input, types `text` and presses Enter. */
async function add(
  mounted: MountedField,
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  await typeIn(mounted, keyboard, text);
  await keyboard.press('Enter');
}

/** Focuses the input and opens the list with ArrowDown. */
async function openWithKeys(
  mounted: MountedField,
  keyboard: KeyboardInput,
): Promise<void> {
  input(mounted).focus();
  await keyboard.press('ArrowDown');
  await expect.poll(() => isOpen(mounted)).toBe(true);
}

/**
 * Records every keydown's key, and whether it was prevented once the page
 * had seen it, in order, until `stop()`. It listens on the window, after
 * every listener in the document.
 */
function watchKeys(mounted: { container: HTMLElement }): {
  readonly prevented: [string, boolean][];
  stop(): void;
} {
  const prevented: [string, boolean][] = [];
  const view = mounted.container.ownerDocument.defaultView!;
  const onKeyDown = (event: KeyboardEvent) => {
    prevented.push([event.key, event.defaultPrevented]);
  };
  view.addEventListener('keydown', onKeyDown);
  return {
    prevented,
    stop: () => view.removeEventListener('keydown', onKeyDown),
  };
}

/**
 * Pastes `text` at the input's caret, as step 1's suite does: a synthetic
 * event, its data on the event itself, so every engine takes it.
 */
function paste(mounted: MountedField, text: string): ClipboardEvent {
  const field = input(mounted);
  field.focus();
  const clipboardData = new DataTransfer();
  clipboardData.setData('text/plain', text);
  const event = new ClipboardEvent('paste', {
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, 'clipboardData', { value: clipboardData });
  field.dispatchEvent(event);
  return event;
}

/** A tag in the public state; its text is the person's, else the key. */
function tagOf(
  key: string,
  {
    textValue = TEXTS.get(key) ?? key,
    isDisabled = false,
    error = null,
  }: Partial<TagFieldTag> = {},
): TagFieldTag {
  return { key, textValue, isDisabled, error };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The live-region phrases heard so far that carry `text`. */
async function heardOf(
  heard: () => Promise<string[]>,
  text: string,
): Promise<string[]> {
  return (await heard()).filter((phrase) => phrase.includes(text));
}

/** The page's tag fields an agent sees under `label`. */
const listed = (label: string) =>
  createAgent()
    .snapshot()
    .filter(
      (entry) =>
        entry.component === COMPONENT &&
        entry.label === label &&
        !entry.offPage,
    );

export const tagFieldSuggestionsConformance = defineConformance<
  TagFieldProps,
  TagFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('suggestions: anatomy', () => {
    scenario(
      'the input is a combo box with list autocomplete, named by the label, controlling the list, with no name',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
        });
        const field = input(mounted);
        const label = mounted.part('label');
        expect(field.getAttribute('role')).toBe('combobox');
        expect(field.getAttribute('aria-autocomplete')).toBe('list');
        expect(field.getAttribute('aria-expanded')).toBe('false');
        expect(field.getAttribute('aria-controls')).toBe(
          mounted.part('list').id,
        );
        expect(field.getAttribute('aria-labelledby')).toBe(label.id);
        expect(label.getAttribute('for')).toBe(field.id);
        expect(field.getAttribute('autocomplete')).toBe('off');
        expect(field.getAttribute('autocorrect')).toBe('off');
        expect(field.getAttribute('spellcheck')).toBe('false');
        for (const name of ['aria-activedescendant', 'name', 'aria-invalid']) {
          expect(field.hasAttribute(name), name).toBe(false);
        }
        expect(mounted.state()).toMatchObject({
          value: [],
          isOpen: false,
          focusedKey: null,
          isEmpty: false,
        });
      },
      PHASE,
    );

    scenario(
      'the list is a multi-selectable listbox named by the label, and the options that are values are selected',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: [BO] }),
          props: { ...SUGGESTIONS, defaultValue: [BO] },
        });
        const list = mounted.part('list');
        expect(list.getAttribute('role')).toBe('listbox');
        expect(list.getAttribute('aria-multiselectable')).toBe('true');
        expect(idList(list, 'aria-labelledby')).toContain(
          mounted.part('label').id,
        );
        expect(mounted.parts('option')).toHaveLength(5);
        for (const key of KEYS) {
          const element = option(mounted, key);
          const isValue = key === BO;
          expect(element.getAttribute('role')).toBe('option');
          expect(element.getAttribute('aria-selected'), key).toBe(
            isValue ? 'true' : 'false',
          );
          expect(element.hasAttribute('data-selected'), key).toBe(isValue);
        }
      },
      PHASE,
    );

    scenario(
      'the button is out of the tab order, named "Show suggestions" and the label, with a listbox popup',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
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
        await mounted.setProps({ buttonLabel: 'Personen anzeigen' });
        expect(chevron.getAttribute('aria-label')).toBe('Personen anzeigen');
      },
      PHASE,
    );

    scenario(
      'the popover is a manual popover with role presentation, hidden while closed',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
        });
        const popover = mounted.part('popover');
        expect(popover.getAttribute('popover')).toBe('manual');
        expect(popover.getAttribute('role')).toBe('presentation');
        for (const name of ['tabindex', 'aria-labelledby', 'aria-modal']) {
          expect(popover.hasAttribute(name), name).toBe(false);
        }
        expect(isShown(mounted)).toBe(false);
      },
      PHASE,
    );

    scenario(
      "the tags of values given at mount take their options' texts; a value outside the items shows its key",
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: [BO, 'zed@example.org'] }),
          props: { ...SUGGESTIONS, defaultValue: [BO, 'zed@example.org'] },
        });
        expect(mounted.state().tags).toEqual([
          tagOf(BO),
          tagOf('zed@example.org'),
        ]);
        expect(tag(mounted, BO).getAttribute('aria-label')).toBe('Bo');
        expect(tag(mounted, 'zed@example.org').getAttribute('aria-label')).toBe(
          'zed@example.org',
        );
      },
      PHASE,
    );
  });

  group('suggestions: picking', () => {
    scenario(
      'Enter on the highlighted option picks it, and a press picks another; the list stays open, the highlight stays, focus stays in the input',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await openWithKeys(mounted, keyboard);
        expect(highlighted(mounted)).toBe(ANA);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([[ANA]]);
        expect(isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe(ANA);
        expect(mounted.state().focusedKey).toBe(ANA);
        expect(option(mounted, ANA).getAttribute('aria-selected')).toBe('true');

        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await pointer.click(option(mounted, DAN));
        await expect.poll(() => changes(mounted)).toHaveLength(3);
        expect(changes(mounted)).toEqual([[ANA], [ANA, BO], [ANA, BO, DAN]]);
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
        expect(opens(mounted)).toEqual([true]);
        expect(focusChanges(mounted)).toEqual([true]);
        expect(mounted.state().tags).toEqual([
          tagOf(ANA),
          tagOf(BO),
          tagOf(DAN),
        ]);
      },
      PHASE,
    );

    scenario(
      'a press, or Enter with no text, on a picked option unpicks it; a locked one is disabled and stays picked',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA, CARA, DAN] }),
          props: {
            ...SUGGESTIONS,
            defaultValue: [ANA, CARA, DAN],
            disabledKeys: [DAN],
          },
          events: EVENTS,
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        const dan = option(mounted, DAN);
        expect(dan.getAttribute('aria-selected')).toBe('true');
        expect(dan.getAttribute('aria-disabled')).toBe('true');
        expect(dan.hasAttribute('data-disabled')).toBe(true);

        await pointer.click(option(mounted, ANA));
        await expect.poll(() => changes(mounted)).toEqual([[CARA, DAN]]);
        expect(isOpen(mounted)).toBe(true);
        expect(option(mounted, ANA).getAttribute('aria-selected')).toBe(
          'false',
        );

        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe(CARA);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([[CARA, DAN], [DAN]]);
        // The arrows pass the locked option.
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe(EVE);

        await pointer.click(dan);
        await pause(100);
        expect(changes(mounted)).toHaveLength(2);
        expect(mounted.state().value).toEqual([DAN]);
        expect(mounted.state().tags).toEqual([
          tagOf(DAN, { isDisabled: true }),
        ]);
      },
      PHASE,
    );

    scenario(
      'after a pick the text leaves the input and the list shows every option, the highlight on the picked one',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'ca');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(shownKeys(mounted)).toEqual([CARA]);
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe(CARA);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([[CARA]]);
        expect(input(mounted).value).toBe('');
        expect(inputChanges(mounted)).toEqual(['c', 'ca', '']);
        await expect.poll(() => shownKeys(mounted)).toEqual(KEYS);
        expect(isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe(CARA);
        expect(mounted.state()).toMatchObject({
          inputValue: '',
          query: '',
          isFiltered: false,
          focusedKey: CARA,
        });
      },
      PHASE,
    );

    scenario(
      'with text typed, Enter on a highlighted picked option refuses it as a duplicate named by the option and takes the text out; on an unpicked one it picks',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: [BO] }),
          props: {
            ...SUGGESTIONS,
            defaultValue: [BO],
            shouldHighlightFirstMatch: true,
          },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'b');
        expect(mounted.state().focusedKey).toBe(BO);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('');
        expectRefusal(mounted, '"Bo" is already added');
        expect(mounted.state().rejection).toMatchObject({
          reason: 'duplicate',
          text: 'Bo',
        });

        await typeText(keyboard, 'car');
        expect(mounted.state().focusedKey).toBe(CARA);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([[BO, CARA]]);
        expect(input(mounted).value).toBe('');
        expectRefusal(mounted, null);
      },
      PHASE,
    );

    scenario(
      'typing clears the highlight, and Enter then adds the only option the filter shows',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await openWithKeys(mounted, keyboard);
        expect(highlighted(mounted)).toBe(ANA);
        await typeText(keyboard, 'd');
        expect(highlighted(mounted)).toBe(null);
        expect(mounted.state().focusedKey).toBe(null);
        expect(shownKeys(mounted)).toEqual([DAN]);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([[DAN]]);
        expect(input(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'touch: a tap on an option picks it and keeps focus in the input',
      async ({ mount, keyboard, touch }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await openWithKeys(mounted, keyboard);
        await touch.tap(option(mounted, BO));
        await expect.poll(() => changes(mounted)).toEqual([[BO]]);
        await pause(100);
        expect(active(mounted)).toBe(input(mounted));
        expect(isOpen(mounted)).toBe(true);
      },
      TOUCH,
    );
  });

  group('suggestions: typed text', () => {
    scenario(
      'Enter adds the option the text names: its exact text, then its text ignoring case and accents, then its key',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        await add(mounted, keyboard, 'EVE');
        await add(mounted, keyboard, BO);
        expect(changes(mounted)).toEqual([[ANA], [ANA, EVE], [ANA, EVE, BO]]);
        expect(input(mounted).value).toBe('');
        expect(mounted.state().tags).toEqual([
          tagOf(ANA),
          tagOf(EVE),
          tagOf(BO),
        ]);
        expectRefusal(mounted, null);
      },
      PHASE,
    );

    scenario(
      'a delimiter and focus leaving add the only enabled option the filter shows; leaving closes the list',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: { ...SUGGESTIONS, disabledKeys: [DAN] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'car');
        await keyboard.press(',');
        expect(changes(mounted)).toEqual([[CARA]]);
        expect(input(mounted).value).toBe('');
        // "an" shows Ana and Dan, and Dan is disabled.
        await typeText(keyboard, 'an');
        await keyboard.press(',');
        expect(changes(mounted)).toEqual([[CARA], [CARA, ANA]]);
        await typeText(keyboard, 'b');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.tab();
        expect(active(mounted)).toBe(byId(mounted, 'after'));
        expect(changes(mounted)).toEqual([
          [CARA],
          [CARA, ANA],
          [CARA, ANA, BO],
        ]);
        expect(input(mounted).value).toBe('');
        await closed(mounted);
      },
      PHASE,
    );

    scenario(
      'text that names no option, or several, is refused as unlisted and stays; as focus leaves it is dropped with no message',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await add(mounted, keyboard, 'zed');
        expectRefusal(mounted, '"zed" is not in the list');
        expect(mounted.state().rejection).toMatchObject({
          reason: 'unlisted',
          text: 'zed',
        });
        expect(input(mounted).value).toBe('zed');

        await retype(mounted, keyboard, 'an');
        await keyboard.press('Enter');
        expectRefusal(mounted, '"an" is not in the list');
        expect(input(mounted).value).toBe('an');

        await keyboard.tab();
        expect(active(mounted)).toBe(byId(mounted, 'after'));
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('');
        expect(inputChanges(mounted).at(-1)).toBe('');
        expectRefusal(mounted, null);
      },
      PHASE,
    );

    scenario(
      'Tab into the tags refuses unlisted text as Enter does, and adds text that names an option',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA] }),
          props: { ...SUGGESTIONS, defaultValue: [ANA] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'car');
        await keyboard.tab();
        expect(active(mounted)).toBe(tag(mounted, ANA));
        expect(changes(mounted)).toEqual([[ANA, CARA]]);
        expect(input(mounted).value).toBe('');

        await typeIn(mounted, keyboard, 'zed');
        await keyboard.tab();
        expect(active(mounted)).toBe(tag(mounted, ANA));
        expect(changes(mounted)).toEqual([[ANA, CARA]]);
        expect(input(mounted).value).toBe('zed');
        expectRefusal(mounted, '"zed" is not in the list');
        expect(focusChanges(mounted)).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'text naming a disabled option is refused as disabled, and text naming a value as a duplicate',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA] }),
          props: { ...SUGGESTIONS, defaultValue: [ANA], disabledKeys: [DAN] },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Dan');
        expectRefusal(mounted, '"Dan" is not available');
        expect(mounted.state().rejection?.reason).toBe('disabled');
        expect(input(mounted).value).toBe('Dan');

        await retype(mounted, keyboard, 'ana');
        await keyboard.press('Enter');
        expectRefusal(mounted, '"ana" is already added');
        expect(input(mounted).value).toBe('');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a paste adds the options its parts name, and keeps an unlisted part as typed',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        const event = paste(mounted, 'ana, Zed\nBo');
        expect(event.defaultPrevented).toBe(true);
        await expect.poll(() => changes(mounted)).toEqual([[ANA, BO]]);
        expect(input(mounted).value).toBe('Zed');
        expectRefusal(mounted, '"Zed" is not in the list');
      },
      PHASE,
    );

    scenario(
      'with allowsCustomValue, text naming no option is added through normalizeTag and validateTag, which options skip',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: {
            ...SUGGESTIONS,
            allowsCustomValue: true,
            normalizeTag: (text) => text.toLowerCase(),
            validateTag: (value) =>
              value.endsWith('@example.org') || 'Use an example.org address',
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Zed@Example.org');
        expect(changes(mounted)).toEqual([['zed@example.org']]);

        await add(mounted, keyboard, 'zed@acme.com');
        expectRefusal(mounted, 'Use an example.org address');
        expect(input(mounted).value).toBe('zed@acme.com');

        await retype(mounted, keyboard, 'ANA');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([
          ['zed@example.org'],
          ['zed@example.org', ANA],
        ]);
        expectRefusal(mounted, null);
        expect(mounted.state().tags).toEqual([
          tagOf('zed@example.org'),
          tagOf(ANA),
        ]);
      },
      PHASE,
    );
  });

  group('suggestions: the limit', () => {
    scenario(
      'while full, the options that are not values are disabled and typed text naming one is refused for the limit; the picked ones can still be unpicked',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients(),
          props: { ...SUGGESTIONS, maxTags: 2 },
          events: EVENTS,
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, ANA));
        await pointer.click(option(mounted, BO));
        await expect.poll(() => changes(mounted)).toEqual([[ANA], [ANA, BO]]);
        expect(mounted.state().isFull).toBe(true);
        expectOnEveryPart(mounted, 'data-full', true);
        for (const key of [CARA, DAN, EVE]) {
          expect(option(mounted, key).getAttribute('aria-disabled'), key).toBe(
            'true',
          );
          expect(option(mounted, key).hasAttribute('data-disabled'), key).toBe(
            true,
          );
        }
        for (const key of [ANA, BO]) {
          expect(option(mounted, key).hasAttribute('aria-disabled'), key).toBe(
            false,
          );
        }
        await pointer.click(option(mounted, CARA));
        await pause(100);
        expect(changes(mounted)).toHaveLength(2);

        await typeIn(mounted, keyboard, 'Cara');
        await keyboard.press('Enter');
        expectRefusal(mounted, 'You can add up to 2');
        expect(mounted.state().rejection?.reason).toBe('limit');
        expect(input(mounted).value).toBe('Cara');

        // Escape closes the list, then clears the text.
        await keyboard.press('Escape');
        await keyboard.press('Escape');
        expect(input(mounted).value).toBe('');
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, BO));
        await expect
          .poll(() => changes(mounted))
          .toEqual([[ANA], [ANA, BO], [ANA]]);
        expectOnEveryPart(mounted, 'data-full', false);
        expect(option(mounted, CARA).hasAttribute('aria-disabled')).toBe(false);
      },
      PHASE,
    );
  });

  group('suggestions: remembered texts', () => {
    scenario(
      "a picked option's tag keeps its text when the option leaves the items, until getTagTextValue names another",
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: recipients(),
          props: { ...SUGGESTIONS, filter: false },
          events: EVENTS,
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, CARA));
        await expect.poll(() => changes(mounted)).toEqual([[CARA]]);
        expect(mounted.state().tags).toEqual([tagOf(CARA)]);

        await mounted.setProps({
          items: PEOPLE.filter((person) => person.key !== CARA),
        });
        expect(mounted.state().tags).toEqual([tagOf(CARA)]);

        await mounted.setProps({
          getTagTextValue: (key) => (key === CARA ? 'Cara Lee' : undefined),
        });
        const renamed = [tagOf(CARA, { textValue: 'Cara Lee' })];
        expect(mounted.state().tags).toEqual(renamed);
        expect(tagChanges(mounted).at(-1)).toEqual(renamed);
      },
      PHASE,
    );
  });

  group('suggestions: keys', () => {
    scenario(
      'ArrowDown opens the list on the first option and ArrowUp on the last; focus stays in the input',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await openWithKeys(mounted, keyboard);
        expect(highlighted(mounted)).toBe(ANA);
        expect(active(mounted)).toBe(input(mounted));
        await keyboard.press('Escape');
        await closed(mounted);
        await keyboard.press('ArrowUp');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe(EVE);
        expect(opens(mounted)).toEqual([true, false, true]);
      },
      PHASE,
    );

    scenario(
      'Escape on the open list closes it, keeping the text and clearing a refusal; then it clears the text; then it is left alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await add(mounted, keyboard, 'zed');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expectRefusal(mounted, '"zed" is not in the list');
        const keys = watchKeys(mounted);
        await keyboard.press('Escape');
        await closed(mounted);
        expect(input(mounted).value).toBe('zed');
        expectRefusal(mounted, null);
        await keyboard.press('Escape');
        expect(input(mounted).value).toBe('');
        await keyboard.press('Escape');
        keys.stop();
        expect(keys.prevented).toEqual([
          ['Escape', true],
          ['Escape', true],
          ['Escape', false],
        ]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Backspace in the empty input closes the list and focuses the last tag',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA, BO] }),
          props: { ...SUGGESTIONS, defaultValue: [ANA, BO] },
          events: EVENTS,
        });
        await openWithKeys(mounted, keyboard);
        await keyboard.press('Backspace');
        expect(active(mounted)).toBe(tag(mounted, BO));
        await closed(mounted);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'inside the box, ArrowLeft at the start of the text closes the list and reaches the last tag, keeping the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA], isInside: true }),
          props: { ...SUGGESTIONS, defaultValue: [ANA] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'b');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowLeft');
        expect(active(mounted)).toBe(input(mounted));
        await keyboard.press('ArrowLeft');
        expect(active(mounted)).toBe(tag(mounted, ANA));
        await closed(mounted);
        expect(input(mounted).value).toBe('b');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('suggestions: pointer', () => {
    scenario(
      'a press on the button opens the list and another closes it, focus in the input',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(input(mounted));
        await pointer.click(button(mounted));
        await closed(mounted);
        expect(active(mounted)).toBe(input(mounted));
        expect(opens(mounted)).toEqual([true, false]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press on a tag closes the list, keeping the text, and focuses the tag',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({
            tags: [ANA],
            isInside: true,
            hasRemove: false,
          }),
          props: { ...SUGGESTIONS, defaultValue: [ANA] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'b');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(tag(mounted, ANA));
        expect(active(mounted)).toBe(tag(mounted, ANA));
        await closed(mounted);
        expect(input(mounted).value).toBe('b');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press outside closes the list and adds the text as focus leaves, reaching what it hit',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'car');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(byId(mounted, 'after'));
        await closed(mounted);
        expect(active(mounted)).toBe(byId(mounted, 'after'));
        expect(changes(mounted)).toEqual([[CARA]]);
        expect(input(mounted).value).toBe('');
      },
      PHASE,
    );
  });

  group('suggestions: states', () => {
    scenario(
      'every named part carries data-open while the list shows, and data-empty while no option matches',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
        });
        expectOnEveryPart(mounted, 'data-open', false);
        await openWithKeys(mounted, keyboard);
        expectOnEveryPart(mounted, 'data-open', true);
        expectOnEveryPart(mounted, 'data-empty', false);
        await typeText(keyboard, 'zed');
        expect(mounted.state().isEmpty).toBe(true);
        expectOnEveryPart(mounted, 'data-empty', true);
        expect(mounted.part('empty').hidden).toBe(false);
        await keyboard.press('Escape');
        await closed(mounted);
        await expect
          .poll(() => mounted.part('root').hasAttribute('data-open'))
          .toBe(false);
        expectOnEveryPart(mounted, 'data-open', false);
      },
      PHASE,
    );

    scenario(
      'disabled: the input and the button are disabled, and nothing opens',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA] }),
          props: { ...SUGGESTIONS, defaultValue: [ANA], isDisabled: true },
          events: EVENTS,
        });
        expect(input(mounted).disabled).toBe(true);
        expect(button(mounted).disabled).toBe(true);
        expectOnEveryPart(mounted, 'data-disabled', true);
        await pointer.click(button(mounted));
        await mounted.call('open');
        await pause(100);
        expect(isShown(mounted)).toBe(false);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'read-only: the list opens and the highlight moves, but nothing is picked or unpicked',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA] }),
          props: { ...SUGGESTIONS, defaultValue: [ANA], isReadOnly: true },
          events: EVENTS,
        });
        expect(input(mounted).readOnly).toBe(true);
        expect(mounted.part('list').getAttribute('aria-readonly')).toBe('true');
        expectOnEveryPart(mounted, 'data-readonly', true);
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('Escape');
        await closed(mounted);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        const moved = highlighted(mounted);
        expect(moved).not.toBe(null);
        await keyboard.press('Enter');
        await pointer.click(option(mounted, BO));
        await pointer.click(option(mounted, ANA));
        await pause(100);
        expect(isOpen(mounted)).toBe(true);
        expect(mounted.state().value).toEqual([ANA]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'loading: the list is busy at once, and the named parts carry data-loading once the load outlasts loadingDelay',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: { ...SUGGESTIONS, loadingDelay: 300 },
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
      PHASE,
    );
  });

  group('suggestions: announcements', () => {
    scenario(
      'a pick is announced as added and an unpick as removed, politely',
      async ({ mount, pointer, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, BO));
        await expect
          .poll(() => heardOf(heard, 'Added'))
          .toEqual(['polite: Added Bo']);
        await pointer.click(option(mounted, BO));
        await expect
          .poll(() => heardOf(heard, 'Removed'))
          .toEqual(['polite: Removed Bo']);
        expect(changes(mounted)).toEqual([[BO], []]);
      },
      PHASE,
    );

    scenario(
      'the option count is announced politely as the list opens and as typing narrows it',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
        });
        input(mounted).focus();
        const heard = await listen();
        await keyboard.press('ArrowDown');
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual(['polite: 5 options available']);
        await keyboard.press('a');
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual([
            'polite: 5 options available',
            'polite: 3 options available',
          ]);
      },
      PHASE,
    );
  });

  group('suggestions: forms and actions', () => {
    scenario(
      "the hidden select submits the picked keys, each with its option's text",
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: recipients({
            tags: [ANA],
            hasHiddenSelect: true,
            inForm: true,
          }),
          props: { ...SUGGESTIONS, defaultValue: [ANA] },
        });
        const form = byId(mounted, 'native-form') as HTMLFormElement;
        expect(new FormData(form).getAll('recipients')).toEqual([ANA]);
        await pointer.click(button(mounted));
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(option(mounted, CARA));
        await expect
          .poll(() => new FormData(form).getAll('recipients'))
          .toEqual([ANA, CARA]);
        const select = mounted.part('hiddenSelect') as HTMLSelectElement;
        expect(
          [...select.options].map((each) => [each.value, each.text]),
        ).toEqual([
          [ANA, 'Ana'],
          [CARA, 'Cara'],
        ]);
      },
      PHASE,
    );

    scenario(
      'open() opens the list, leaving focus where it is, and close() closes it keeping the text',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        const before = byId(mounted, 'before');
        before.focus();
        await mounted.call('open');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(active(mounted)).toBe(before);
        expect(shownKeys(mounted)).toEqual(KEYS);
        await mounted.call('close');
        await closed(mounted);
        expect(active(mounted)).toBe(before);
        expect(opens(mounted)).toEqual([true, false]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('suggestions: public state and render counts', () => {
    scenario(
      'typing, opening, highlighting and picking render nothing, and the public state follows them',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await typeIn(mounted, keyboard, 'a');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(mounted.state()).toMatchObject({
          isOpen: true,
          inputValue: 'a',
          query: 'a',
          isFiltered: true,
          isEmpty: false,
          focusedKey: null,
        });
        await keyboard.press('ArrowDown');
        expect(mounted.state().focusedKey).toBe(ANA);
        await keyboard.press('Enter');
        expect(mounted.state()).toMatchObject({
          value: [ANA],
          tags: [tagOf(ANA)],
          isOpen: true,
          inputValue: '',
          query: '',
          isFiltered: false,
          focusedKey: ANA,
        });
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('suggestions: spoken output', () => {
    scenario(
      'after a key, reads the closed input as a combo box with the values and the Backspace hint',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA, BO] }),
          props: { ...SUGGESTIONS, defaultValue: [ANA, BO] },
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(active(mounted)).toBe(input(mounted));
        const phrases = await spoken();
        expect(phrases).toContain(
          `combobox, Recipients, Selected: Ana, Bo. ${BACKSPACE_HINT}, has popup listbox, not expanded, autocomplete in list, 1 control`,
        );
        expect(
          phrases.some((phrase) => phrase.startsWith('listbox, Recipients')),
        ).toBe(false);
      },
      PHASE,
    );

    scenario(
      'reads the open list as multi-selectable, its picked options selected',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: recipients({ tags: [BO] }),
          props: { ...SUGGESTIONS, defaultValue: [BO] },
        });
        await mounted.call('open');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        const phrases = await spoken();
        expect(phrases).toContain(
          'listbox, Recipients, orientated vertically, multi-selectable',
        );
        expect(phrases).toContain(
          'option, Ana, not selected, position 1, set size 5',
        );
        expect(phrases).toContain(
          'option, Bo, selected, position 2, set size 5',
        );
      },
      PHASE,
    );

    scenario(
      'reads the button by its own label and the field',
      async ({ mount, spoken }) => {
        await mount({ template: recipients(), props: SUGGESTIONS });
        expect(await spoken()).toContain(
          'button, Show suggestions Recipients, 1 control, not expanded, has popup listbox',
        );
      },
      PHASE,
    );
  });

  group('suggestions: agent bridge', () => {
    scenario(
      'lists the field open or closed, with setOpen, and the options then the custom values as its items',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: [BO, 'zed@example.org'] }),
          props: {
            ...SUGGESTIONS,
            allowsCustomValue: true,
            defaultValue: [BO, 'zed@example.org'],
          },
        });
        const [entry, ...others] = listed('Recipients');
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'tag-field',
          open: false,
          value: [BO, 'zed@example.org'],
          items: [
            ...PEOPLE.map((person) => ({
              value: person.key,
              label: person.textValue,
            })),
            { value: 'zed@example.org', label: 'zed@example.org' },
          ],
        });
        expect([...entry!.actions].sort()).toEqual([
          'add',
          'clear',
          'remove',
          'setOpen',
          'setQuery',
          'setValue',
        ]);
        await mounted.call('open');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(listed('Recipients')[0]).toMatchObject({ open: true });
      },
      PHASE,
    );

    scenario(
      "takes an agent's setOpen, an add naming an option, and setValue by the options' labels; text naming none changes nothing",
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: SUGGESTIONS,
          events: EVENTS,
        });
        const opened = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'setOpen', args: [true] }],
        });
        expect(opened.ok).toBe(true);
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(opens(mounted)).toEqual([true]);

        const added = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'add', args: ['Cara'] }],
        });
        expect(added.ok).toBe(true);
        expect(changes(mounted)).toEqual([[CARA]]);

        const unlisted = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'add', args: ['zed'] }],
        });
        expect(unlisted.ok).toBe(false);
        expect(changes(mounted)).toEqual([[CARA]]);

        const set = await createAgent().act({
          steps: [
            {
              ref: 'Recipients',
              action: 'setValue',
              args: [['Ana', 'Dan']],
            },
          ],
        });
        expect(set.ok).toBe(true);
        expect(mounted.state().value).toEqual([ANA, DAN]);
      },
      PHASE,
    );
  });

  group('exit', () => {
    scenario(
      'isExiting while it closes, until its exit animation ends',
      async ({ mount }) => {
        const mounted = await mount({
          template: [HELD_EXIT, ...recipients()],
          props: SUGGESTIONS,
        });
        await expectExitInState(mounted, mounted.part('popover'));
      },
      EXITING,
    );
  });
});
