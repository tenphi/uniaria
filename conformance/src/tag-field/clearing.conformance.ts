/**
 * TagField conformance, step 3 (clearing and creating), from the spec
 * approved by @tenphi on 2026-12-08, #362
 * (`packages/core/src/components/tag-field/spec.md`, Clearing and
 * creating): the `clear` part, which takes out the text and every value that
 * isn't locked in one change, with its name, its place outside the tab order,
 * when it hides, where focus ends after a mouse, a touch and a screen
 * reader's press, and its announcement; and the `create` part, the last row
 * of the suggestions, which offers the typed text as a new value, with its
 * name, when it is offered, the keys and presses that reach it, its place in
 * the option count, its refusals, and spoken output.
 *
 * Phase 57. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * As in the other suites, the template renders a tag for each value a
 * scenario starts with; a value added later has none, so its tag is read
 * from the public state.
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
import { expect } from 'vitest';

import type { TagFieldItem, TagFieldProps, TagFieldState } from './types';

type MountedField = Mounted<TagFieldProps, TagFieldState>;

const PHASE = { phase: 57 } as const;
/** No count while nobody is in the field (#576). */
const UNATTENDED = { phase: 59 } as const;
const TOUCH = { phase: 57, needs: ['touch'] } as const;
const READER = { phase: 57, needs: ['screenReader'] } as const;

const COMPONENT = 'tag-field';

const EVENTS = ['valueChange', 'inputChange', 'openChange', 'focusChange'];

const ANA = 'ana@acme.com';
const BO = 'bo@acme.com';
const CARA = 'cara@acme.com';
const DAN = 'dan@acme.com';

/** People keyed by their address. "an" matches Ana and Dan. */
const PEOPLE: readonly TagFieldItem[] = [
  { key: ANA, textValue: 'Ana' },
  { key: BO, textValue: 'Bo' },
  { key: CARA, textValue: 'Cara' },
  { key: DAN, textValue: 'Dan' },
];

const TEXTS = new Map(PEOPLE.map((person) => [person.key, person.textValue!]));

/** The props the create option needs. */
const CREATING = {
  hasSuggestions: true,
  allowsCustomValue: true,
  items: PEOPLE,
} as const;

/**
 * Fixed places: the field at (150, 30), its label above the wrapper (260×30,
 * with the input, the button and the clear button), the tags below it, the
 * popover 4px below the wrapper, its rows 24px tall; `#before` above-left,
 * `#after` and `#other` below, so nothing a scenario presses is covered.
 */
const LAYOUT = h(
  'style',
  null,
  `.tc-before { position: fixed; left: 0; top: 0; width: 100px }
   .tc-root { position: fixed; left: 150px; top: 30px; margin: 0 }
   .tc-label { display: block; height: 20px }
   .tc-wrapper { display: flex; align-items: center; width: 260px; height: 30px }
   .tc-input { flex: 1; min-width: 40px; height: 30px; margin: 0; padding: 0 4px; box-sizing: border-box }
   .tc-button { flex: none; width: 30px; height: 30px; margin: 0; padding: 0 }
   .tc-tags { display: flex; gap: 4px }
   .tc-tag { width: 60px; height: 24px }
   .tc-root p { margin: 0 }
   .tc-pop { width: 260px; margin: 4px 0 0; padding: 0; border: 0 }
   .tc-scroller { height: 96px; overflow: auto }
   .tc-grows { height: auto; max-height: 96px }
   .tc-grows .tc-list { overflow: auto }
   .tc-list { margin: 0; padding: 0 }
   .tc-option { display: block; box-sizing: border-box; height: 24px; margin: 0; padding: 0; font: 12px/24px sans-serif; inset-inline-end: 0; overflow: hidden }
   .tc-root [hidden] { display: none }
   .tc-after { position: fixed; left: 0; top: 400px; width: 100px }
   .tc-other { position: fixed; left: 0; top: 440px }`,
);

interface RecipientsOptions {
  /** The values whose tags the template renders, in order. */
  readonly tags?: readonly string[];
  /** The popover with the list, the empty part and the create option. */
  readonly hasList?: boolean;
  readonly hasEmpty?: boolean;
  readonly hasCreate?: boolean;
  /** Render the options from `renderedKeys`, in a scroller. */
  readonly isVirtualized?: boolean;
  /** The scroller is as high as its rows, up to four of them. */
  readonly doesScrollerGrow?: boolean;
}

/**
 * A tag field "Recipients" with a clear button after the input and, with
 * `hasList`, the button, the popover and the create option last in the list.
 */
function recipients({
  tags = [],
  hasList = false,
  hasEmpty = true,
  hasCreate = true,
  isVirtualized = false,
  doesScrollerGrow = false,
}: RecipientsOptions = {}): TemplateNode[] {
  const tag = (key: string): TemplateElement =>
    h(
      'div',
      { part: 'tag', 'data-key': key, class: 'tc-tag' },
      h('div', { part: 'tagCell', 'data-key': key }, TEXTS.get(key) ?? key),
    );
  const option = (key: string): TemplateElement =>
    h(
      'div',
      { part: 'option', 'data-key': key, class: 'tc-option' },
      TEXTS.get(key) ?? key,
    );
  // Keyed only so an adapter that patches rows by key keeps its element.
  const create = hasCreate
    ? [
        h(
          'div',
          { part: 'create', 'data-key': 'create', class: 'tc-option' },
          'New',
        ),
      ]
    : [];
  const list = h(
    'div',
    { part: 'list', class: 'tc-list' },
    ...(isVirtualized
      ? [rows(({ keys }) => [...keys.map(option), ...create])]
      : [...PEOPLE.map((person) => option(person.key)), ...create]),
  );
  return [
    LAYOUT,
    h('input', { id: 'before', class: 'tc-before', 'aria-label': 'Before' }),
    h(
      'div',
      { part: 'root', class: 'tc-root' },
      h('label', { part: 'label', class: 'tc-label' }, 'Recipients'),
      h(
        'div',
        { part: 'wrapper', class: 'tc-wrapper' },
        h('input', { part: 'input', class: 'tc-input' }),
        ...(hasList
          ? [
              h(
                'button',
                { part: 'button', class: 'tc-button' },
                h('span', { 'aria-hidden': 'true' }, '▾'),
              ),
            ]
          : []),
        h(
          'button',
          { part: 'clear', class: 'tc-button' },
          h('span', { 'aria-hidden': 'true' }, '×'),
        ),
      ),
      h('div', { part: 'tagList', class: 'tc-tags' }, ...tags.map(tag)),
      h('p', { part: 'error' }, h('span', { part: 'errorText' })),
      ...(hasList
        ? [
            h(
              'div',
              { part: 'popover', class: 'tc-pop' },
              isVirtualized
                ? h(
                    'div',
                    {
                      part: 'scroller',
                      class: doesScrollerGrow
                        ? 'tc-scroller tc-grows'
                        : 'tc-scroller',
                    },
                    list,
                  )
                : list,
              ...(hasEmpty ? [h('p', { part: 'empty' }, 'No one')] : []),
            ),
          ]
        : []),
    ),
    h('input', { id: 'after', class: 'tc-after', 'aria-label': 'After' }),
    h('button', { id: 'other', class: 'tc-other' }, 'Other'),
  ];
}

function byId(mounted: MountedField, id: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(`#${id}`);
  if (!element) throw new Error(`No #${id} in the page`);
  return element;
}

const input = (mounted: MountedField) =>
  mounted.part('input') as HTMLInputElement;
const clear = (mounted: MountedField) =>
  mounted.part('clear') as HTMLButtonElement;
const create = (mounted: MountedField) => mounted.part('create');

function option(mounted: MountedField, key: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, 'option')}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No option "${key}".`);
  return element;
}

const active = (mounted: MountedField): Element | null =>
  mounted.container.ownerDocument.activeElement;

const isOpen = (mounted: MountedField): boolean =>
  input(mounted).getAttribute('aria-expanded') === 'true' &&
  mounted.part('popover').matches(':popover-open');

/** The row `aria-activedescendant` points at: a key, `'create'` or `null`. */
function highlighted(mounted: MountedField): string | null {
  const id = input(mounted).getAttribute('aria-activedescendant');
  if (!id) return null;
  const element = mounted.container.ownerDocument.getElementById(id);
  if (!element) return `nothing has the id ${id}`;
  return element === create(mounted) ? 'create' : element.dataset.key!;
}

const details = (mounted: MountedField, name: string): unknown[] =>
  mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
const changes = (mounted: MountedField) => details(mounted, 'valueChange');
const inputChanges = (mounted: MountedField) => details(mounted, 'inputChange');

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Focuses the input and types `text` at the end of what it holds. */
async function typeIn(
  mounted: MountedField,
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  const field = input(mounted);
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
  for (const character of text) {
    await keyboard.press(character === ' ' ? 'Space' : character);
  }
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

/** The rows that show a focus ring: options' keys, or `'create'`. */
const rings = (mounted: MountedField): string[] =>
  [...mounted.parts('option'), create(mounted)]
    .filter((row) => row.hasAttribute('data-focus-visible'))
    .map((row) => (row === create(mounted) ? 'create' : row.dataset.key!));

/** The scroller shows a row whole. */
function isInView(mounted: MountedField, row: HTMLElement): boolean {
  const view = mounted.part('scroller').getBoundingClientRect();
  const box = row.getBoundingClientRect();
  return (
    box.height > 0 && box.top >= view.top - 1 && box.bottom <= view.bottom + 1
  );
}

/** Two hundred people, named by their number. */
const CROWD: readonly TagFieldItem[] = Array.from(
  { length: 200 },
  (_, index) => ({ key: `p${index}`, textValue: `Person ${index}` }),
);

/** The live-region phrases heard so far that carry `text`. */
const heardOf = async (heard: () => Promise<string[]>, text: string) =>
  (await heard()).filter((phrase) => phrase.includes(text));

export const tagFieldClearingConformance = defineConformance<
  TagFieldProps,
  TagFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('clearing', () => {
    scenario(
      'the clear part is a button out of the tab order, named "Clear all" and the label; clearLabel names it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
        });
        const button = clear(mounted);
        expect(button.type).toBe('button');
        expect(button.getAttribute('tabindex')).toBe('-1');
        expect(button.getAttribute('aria-label')).toBe('Clear all');
        expect(button.getAttribute('aria-labelledby')).toBe(
          `${button.id} ${mounted.part('label').id}`,
        );
        await mounted.setProps({ clearLabel: 'Alle entfernen' });
        expect(button.getAttribute('aria-label')).toBe('Alle entfernen');
        input(mounted).focus();
        await keyboard.tab();
        expect(active(mounted)).not.toBe(button);
      },
      PHASE,
    );

    scenario(
      'it shows while there is text or a value that is not locked',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Root'] }),
          props: { defaultValue: ['Root'], disabledKeys: ['Root'] },
        });
        expect(clear(mounted).hidden).toBe(true);
        await typeIn(mounted, keyboard, 'B');
        expect(clear(mounted).hidden).toBe(false);
        await keyboard.press('Backspace');
        expect(clear(mounted).hidden).toBe(true);
        await typeIn(mounted, keyboard, 'Bo');
        await keyboard.press('Enter');
        expect(input(mounted).value).toBe('');
        expect(clear(mounted).hidden).toBe(false);
      },
      PHASE,
    );

    scenario(
      'it is hidden while the field is disabled or read-only',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'], isDisabled: true },
        });
        expect(clear(mounted).hidden).toBe(true);
        await mounted.setProps({ isDisabled: false, isReadOnly: true });
        expect(clear(mounted).hidden).toBe(true);
        await mounted.setProps({ isReadOnly: false });
        expect(clear(mounted).hidden).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a press clears the text and every value but the locked ones, in one change each, and focus stays in the input',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Root', 'Ana', 'Bo'] }),
          props: {
            defaultValue: ['Root', 'Ana', 'Bo'],
            disabledKeys: ['Root'],
          },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Ca');
        const renders = mounted.renderCount();
        await pointer.click(clear(mounted));
        await expect.poll(() => changes(mounted)).toEqual([['Root']]);
        expect(inputChanges(mounted)).toEqual(['C', 'Ca', '']);
        expect(input(mounted).value).toBe('');
        expect(active(mounted)).toBe(input(mounted));
        expect(details(mounted, 'focusChange')).toEqual([true]);
        expect(clear(mounted).hidden).toBe(true);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'a mouse press moves focus to the input',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await pointer.click(clear(mounted));
        await expect.poll(() => changes(mounted)).toEqual([[]]);
        expect(active(mounted)).toBe(input(mounted));
        expect(inputChanges(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      "a screen reader's click clears and moves focus to the input",
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        clear(mounted).click();
        await expect.poll(() => changes(mounted)).toEqual([[]]);
        await expect.poll(() => active(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'touch: a tap leaves focus where it was',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await touch.tap(clear(mounted));
        await expect.poll(() => changes(mounted)).toEqual([[]]);
        await pause(100);
        expect(active(mounted)).toBe(byId(mounted, 'before'));
      },
      TOUCH,
    );

    scenario(
      'what it removed is announced politely in one announcement, once it took, though the open list says its count again',
      async ({ mount, keyboard, pointer, listen }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA, BO], hasList: true }),
          props: { ...CREATING, defaultValue: [ANA, BO] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'ca');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        const heard = await listen();
        await pointer.click(clear(mounted));
        await expect
          .poll(() => heardOf(heard, 'Removed'))
          .toEqual(['polite: Removed Ana, Bo']);
        expect(changes(mounted)).toEqual([[]]);
        expect(isOpen(mounted), 'the list stays open').toBe(true);
        expect(details(mounted, 'openChange')).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'emptying the text takes the highlight away, so Enter adds nothing',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: { ...CREATING, shouldHighlightFirstMatch: true },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'da');
        await expect.poll(() => mounted.state().focusedKey).toBe(DAN);
        await pointer.click(clear(mounted));
        await expect.poll(() => input(mounted).value).toBe('');
        await pause(50);
        expect(mounted.state().focusedKey).toBe(null);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'text that an input method composes leaves the input as the button clears it',
      async ({ mount }) => {
        const mounted = await mount({ template: recipients() });
        compose(input(mounted), 'an');
        await expect.poll(() => clear(mounted).hidden).toBe(false);
        // A screen reader's click, which ends no composition.
        clear(mounted).click();
        await expect.poll(() => mounted.state().inputValue).toBe('');
        await expect.poll(() => input(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'controlled, the values stay until the consumer changes them, and nothing is announced before',
      async ({ mount, pointer, listen }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { value: ['Ana'] },
          events: EVENTS,
        });
        const heard = await listen();
        await pointer.click(clear(mounted));
        await expect.poll(() => changes(mounted)).toEqual([[]]);
        expect(mounted.state().value).toEqual(['Ana']);
        expect(clear(mounted).hidden).toBe(false);
        await pause(200);
        expect(await heardOf(heard, 'Removed')).toEqual([]);
        await mounted.setProps({ value: [] });
        expect(clear(mounted).hidden).toBe(true);
        await expect
          .poll(() => heardOf(heard, 'Removed'))
          .toEqual(['polite: Removed Ana']);
      },
      PHASE,
    );
  });

  group('creating', () => {
    scenario(
      'the create part is an option, not selected, named by the typed text; createLabel names it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
        });
        const row = create(mounted);
        expect(row.getAttribute('role')).toBe('option');
        expect(row.getAttribute('aria-selected')).toBe('false');
        expect(row.id).not.toBe('');
        expect(row.hidden).toBe(true);
        await typeIn(mounted, keyboard, ' Zed ');
        expect(row.hidden).toBe(false);
        expect(row.getAttribute('aria-label')).toBe('Add "Zed"');
        expect(row.textContent).toBe('New');
        await mounted.setProps({ createLabel: (text) => `${text} anlegen` });
        expect(row.getAttribute('aria-label')).toBe('Zed anlegen');
      },
      PHASE,
    );

    scenario(
      'it is offered while the text names no option and is no value yet, matches or not',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['zed'], hasList: true }),
          props: {
            ...CREATING,
            defaultValue: ['zed'],
            normalizeTag: (text) => text.toLowerCase(),
          },
        });
        const retype = async (text: string) => {
          input(mounted).focus();
          input(mounted).select();
          await typeIn(mounted, keyboard, '');
          input(mounted).select();
          for (const character of text) await keyboard.press(character);
          expect(input(mounted).value).toBe(text);
          return !create(mounted).hidden;
        };
        // Part of an option's text, then the whole, in any case, and a key.
        expect(await retype('An')).toBe(true);
        expect(await retype('ana')).toBe(false);
        expect(await retype(BO)).toBe(false);
        expect(await retype('zeb')).toBe(true);
        // A value already, once normalized.
        expect(await retype('ZED')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'it is not offered without allowsCustomValue, nor while read-only',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: {
            ...CREATING,
            allowsCustomValue: false,
            defaultInputValue: 'Zed',
          },
        });
        expect(create(mounted).hidden).toBe(true);
        await mounted.setProps({ allowsCustomValue: true });
        expect(create(mounted).hidden).toBe(false);
        await mounted.setProps({ isReadOnly: true });
        expect(create(mounted).hidden).toBe(true);
      },
      PHASE,
    );

    scenario(
      'the arrows and the page keys reach it as the last option',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
        });
        const press = async (key: string) => {
          await keyboard.press(key);
          return highlighted(mounted);
        };
        await typeIn(mounted, keyboard, 'an');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe(null);
        expect(await press('ArrowDown')).toBe(ANA);
        expect(await press('ArrowDown')).toBe(DAN);
        expect(await press('ArrowDown')).toBe('create');
        expect(create(mounted).hasAttribute('data-focused')).toBe(true);
        expect(create(mounted).hasAttribute('data-focus-visible')).toBe(true);
        expect(option(mounted, DAN).hasAttribute('data-focused')).toBe(false);
        expect(mounted.state().focusedKey).toBe(null);
        // No wrapping, until shouldFocusWrap turns it on.
        expect(await press('ArrowDown')).toBe('create');
        expect(await press('ArrowUp')).toBe(DAN);
        expect(await press('PageDown')).toBe('create');
        expect(await press('PageUp')).toBe(ANA);
        await mounted.setProps({ shouldFocusWrap: true });
        expect(await press('ArrowUp')).toBe('create');
        expect(await press('ArrowDown')).toBe(ANA);
        // The caret moves, and the highlight goes; ArrowUp then goes last.
        expect(await press('ArrowUp')).toBe('create');
        expect(await press('Home')).toBe(null);
        expect(create(mounted).hasAttribute('data-focused')).toBe(false);
        expect(await press('ArrowUp')).toBe('create');
        expect(active(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'ArrowUp opens the list on it, and Escape closes the list and takes the highlight off it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: { ...CREATING, popoverTrigger: 'manual' },
        });
        await typeIn(mounted, keyboard, 'an');
        expect(isOpen(mounted)).toBe(false);
        await keyboard.press('ArrowUp');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(highlighted(mounted)).toBe('create');
        await keyboard.press('Escape');
        await expect.poll(() => isOpen(mounted)).toBe(false);
        expect(highlighted(mounted)).toBe(null);
        expect(create(mounted).hasAttribute('data-focused')).toBe(false);
        expect(input(mounted).value).toBe('an');
      },
      PHASE,
    );

    scenario(
      "a screen reader's click on the button, or ArrowDown, opens the list on it when no option can be highlighted",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: {
            ...CREATING,
            popoverTrigger: 'manual',
            disabledKeys: PEOPLE.map((person) => person.key),
          },
        });
        await typeIn(mounted, keyboard, 'zed');
        expect(isOpen(mounted)).toBe(false);
        mounted.part('button').click();
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await expect.poll(() => highlighted(mounted)).toBe('create');
        await keyboard.press('Escape');
        await expect.poll(() => isOpen(mounted)).toBe(false);
        await keyboard.press('ArrowDown');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await expect.poll(() => highlighted(mounted)).toBe('create');
      },
      PHASE,
    );

    scenario(
      'Enter on it adds the text as typed, not the only option the filter shows; the text leaves and the list stays open',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await typeIn(mounted, keyboard, 'Car');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('create');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['Car']]);
        expect(input(mounted).value).toBe('');
        expect(create(mounted).hidden).toBe(true);
        expect(highlighted(mounted)).toBe(null);
        expect(isOpen(mounted)).toBe(true);
        expect(option(mounted, ANA).hidden).toBe(false);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );

    scenario(
      'a press on it adds the text and keeps focus in the input',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Zed');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.click(create(mounted));
        await expect.poll(() => changes(mounted)).toEqual([['Zed']]);
        expect(input(mounted).value).toBe('');
        expect(active(mounted)).toBe(input(mounted));
        expect(isOpen(mounted)).toBe(true);
        expect(details(mounted, 'focusChange')).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'touch: a tap on it adds the text and keeps focus in the input',
      async ({ mount, keyboard, touch }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Zed');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await touch.tap(create(mounted));
        await expect.poll(() => changes(mounted)).toEqual([['Zed']]);
        expect(active(mounted)).toBe(input(mounted));
      },
      TOUCH,
    );

    scenario(
      'the pointer highlights it as it does an option, but takes no highlight the keys moved',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
        });
        await typeIn(mounted, keyboard, 'an');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await pointer.move(create(mounted));
        await expect.poll(() => highlighted(mounted)).toBe('create');
        expect(create(mounted).hasAttribute('data-hovered')).toBe(true);
        expect(create(mounted).hasAttribute('data-focus-visible')).toBe(false);
        await pointer.move(option(mounted, ANA));
        await expect.poll(() => highlighted(mounted)).toBe(ANA);
        expect(create(mounted).hasAttribute('data-focused')).toBe(false);
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('create');
        await pointer.move(option(mounted, DAN));
        await pause(100);
        expect(highlighted(mounted)).toBe('create');
      },
      PHASE,
    );

    scenario(
      'it shows a focus ring only while the keys highlight it, however the field was focused',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(active(mounted)).toBe(input(mounted));
        await typeIn(mounted, keyboard, 'b');
        expect(create(mounted).hidden).toBe(false);
        expect(rings(mounted)).toEqual([]);
        await keyboard.press('ArrowDown');
        expect(rings(mounted)).toEqual([BO]);
        await keyboard.press('ArrowDown');
        expect(rings(mounted)).toEqual(['create']);

        byId(mounted, 'before').focus();
        await pointer.click(input(mounted));
        input(mounted).select();
        await typeIn(mounted, keyboard, 'b');
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('create');
        expect(rings(mounted)).toEqual(['create']);
      },
      PHASE,
    );

    scenario(
      'text that an input method composes leaves the input as a press adds it, or picks an option',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
        });
        compose(input(mounted), 'an');
        await expect.poll(() => create(mounted).hidden).toBe(false);
        // A screen reader's click, which ends no composition.
        create(mounted).click();
        await expect.poll(() => mounted.state().value).toEqual(['an']);
        await expect.poll(() => input(mounted).value).toBe('');

        compose(input(mounted), 'da');
        await expect.poll(() => option(mounted, ANA).hidden).toBe(true);
        option(mounted, DAN).click();
        await expect.poll(() => mounted.state().value).toEqual(['an', DAN]);
        await expect.poll(() => input(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'text it adds goes through the checks: a refusal shows and the text stays',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: {
            ...CREATING,
            validateTag: (value) => value.includes('@') || 'Enter an address',
          },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'zed');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('create');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('zed');
        expect(mounted.part('errorText').textContent).toBe('Enter an address');
        expect(create(mounted).hidden).toBe(false);
      },
      PHASE,
    );

    scenario(
      'the option count includes it, and it keeps a list with no empty part open when nothing matches',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: recipients({ hasList: true, hasEmpty: false }),
          props: CREATING,
        });
        input(mounted).focus();
        const heard = await listen();
        await keyboard.press('a');
        // Ana, Cara and Dan, and the create option.
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual(['polite: 4 options available']);
        await keyboard.press('q');
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual([
            'polite: 4 options available',
            'polite: 1 option available',
          ]);
        expect(isOpen(mounted)).toBe(true);
        expect(mounted.state().isEmpty).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a list open from the start says no count as the create option, or options, arrive while nobody is in the field',
      async ({ mount, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: {
            ...CREATING,
            items: PEOPLE.slice(0, 2),
            defaultOpen: true,
            defaultInputValue: 'Zed',
          },
        });
        await expect.poll(() => isOpen(mounted)).toBe(true);
        expect(create(mounted).hidden).toBe(false);
        await pause(200);
        expect(await heardOf(heard, 'available')).toEqual([]);
        await mounted.setProps({ items: PEOPLE });
        await pause(200);
        expect(await heardOf(heard, 'available')).toEqual([]);
        // In the field, the next change is said.
        input(mounted).focus();
        await mounted.setProps({ items: PEOPLE.slice(0, 3) });
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual(['polite: 4 options available']);
      },
      UNATTENDED,
    );

    scenario(
      'focus moving from the input to the clear button says no count again',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA], hasList: true }),
          props: { ...CREATING, defaultValue: [ANA] },
        });
        input(mounted).focus();
        const heard = await listen();
        await keyboard.press('ArrowDown');
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual(['polite: 4 options available']);
        clear(mounted).focus();
        await pause(200);
        expect(isOpen(mounted)).toBe(true);
        input(mounted).focus();
        await pause(200);
        expect(await heardOf(heard, 'available')).toHaveLength(1);
      },
      UNATTENDED,
    );

    scenario(
      'focus moving from a tag to the input says the count once, as the list opens',
      async ({ mount, keyboard, pointer, listen }) => {
        const mounted = await mount({
          template: recipients({ tags: [ANA], hasList: true }),
          props: { ...CREATING, defaultValue: [ANA] },
        });
        input(mounted).focus();
        await keyboard.press('Backspace');
        expect(active(mounted)).not.toBe(input(mounted));
        const heard = await listen();
        await pointer.click(mounted.part('button'));
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual(['polite: 4 options available']);
        await pause(200);
        expect(await heardOf(heard, 'available')).toHaveLength(1);
      },
      UNATTENDED,
    );

    scenario(
      'without a create part the count and the arrows stop at the options',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: recipients({ hasList: true, hasCreate: false }),
          props: CREATING,
        });
        input(mounted).focus();
        const heard = await listen();
        await keyboard.press('b');
        await expect
          .poll(() => heardOf(heard, 'available'))
          .toEqual(['polite: 1 option available']);
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(mounted.state().focusedKey).toBe(BO);
      },
      PHASE,
    );

    scenario(
      'virtualized, it goes after the last row, and counts in the size of the set',
      async ({ mount, keyboard }) => {
        const items = Array.from({ length: 200 }, (_, index) => ({
          key: `p${index}`,
          textValue: `Person ${index}`,
        }));
        const mounted = await mount({
          template: recipients({ hasList: true, isVirtualized: true }),
          props: {
            ...CREATING,
            items,
            virtualizer: VIRTUALIZER,
            itemSize: 24,
          },
        });
        await typeIn(mounted, keyboard, 'Person');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('create');
        const row = create(mounted);
        expect(row.getAttribute('aria-posinset')).toBe('201');
        expect(row.getAttribute('aria-setsize')).toBe('201');
        await expect
          .poll(() => mounted.state().renderedKeys.includes('p199'))
          .toBe(true);
        const last = option(mounted, 'p199');
        await expect
          .poll(() =>
            Math.round(
              row.getBoundingClientRect().top -
                last.getBoundingClientRect().bottom,
            ),
          )
          .toBe(0);
        expect(last.getAttribute('aria-setsize')).toBe('201');
        // In view: the scroller shows it whole.
        const view = mounted.part('scroller').getBoundingClientRect();
        expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(
          Math.ceil(view.bottom),
        );
      },
      PHASE,
    );

    scenario(
      'virtualized with an empty part, a list where nothing matches is as high as it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({
            hasList: true,
            hasEmpty: true,
            isVirtualized: true,
            doesScrollerGrow: true,
          }),
          props: {
            ...CREATING,
            items: CROWD,
            virtualizer: VIRTUALIZER,
            itemSize: 24,
          },
        });
        await typeIn(mounted, keyboard, 'zed');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await expect
          .poll(() =>
            Math.round(mounted.part('scroller').getBoundingClientRect().height),
          )
          .toBe(24);
        expect(isInView(mounted, create(mounted))).toBe(true);
      },
      PHASE,
    );

    scenario(
      'virtualized without an empty part, a list where nothing matches is as high as it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({
            hasList: true,
            hasEmpty: false,
            isVirtualized: true,
            doesScrollerGrow: true,
          }),
          props: {
            ...CREATING,
            items: CROWD,
            virtualizer: VIRTUALIZER,
            itemSize: 24,
          },
        });
        await typeIn(mounted, keyboard, 'zed');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await expect
          .poll(() =>
            Math.round(mounted.part('scroller').getBoundingClientRect().height),
          )
          .toBe(24);
        expect(isInView(mounted, create(mounted))).toBe(true);
      },
      PHASE,
    );

    scenario(
      'virtualized, the first option is in view again after it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({
            hasList: true,
            isVirtualized: true,
            doesScrollerGrow: true,
          }),
          props: {
            ...CREATING,
            items: CROWD,
            virtualizer: VIRTUALIZER,
            itemSize: 24,
          },
        });
        await typeIn(mounted, keyboard, 'Person');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowUp');
        expect(highlighted(mounted)).toBe('create');
        await expect.poll(() => isInView(mounted, create(mounted))).toBe(true);
        // The scroller scrolls, never the list inside it.
        expect(mounted.part('list').scrollTop).toBe(0);
        await keyboard.press('Home');
        await keyboard.press('ArrowDown');
        await expect.poll(() => highlighted(mounted)).toBe('p0');
        await expect
          .poll(() => isInView(mounted, option(mounted, 'p0')))
          .toBe(true);
      },
      PHASE,
    );
  });

  group('clearing and creating: spoken output', () => {
    scenario(
      'reads the clear button by its own label and the field',
      async ({ mount, spoken }) => {
        await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
        });
        expect(await spoken()).toContain('button, Clear all Recipients');
      },
      PHASE,
    );

    scenario(
      'reads the create option as the last of the options',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
        });
        await typeIn(mounted, keyboard, 'an');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await keyboard.press('ArrowUp');
        const phrases = await spoken();
        expect(phrases).toContain(
          'option, Add "an", not selected, position 3, set size 3',
        );
        expect(
          phrases.some((phrase) =>
            phrase.includes('active descendant Add "an"'),
          ),
        ).toBe(true);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'ArrowUp reads the create option by its name and its place in the list',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: recipients({ hasList: true }),
          props: CREATING,
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.type('an');
        await expect.poll(() => isOpen(mounted)).toBe(true);
        await screenReader.spoken();
        await screenReader.press('ArrowUp');
        expect(highlighted(mounted)).toBe('create');
        let phrases = '';
        await expect
          .poll(async () => (phrases += await screenReader.spoken()), {
            timeout: 10_000,
          })
          .toMatch(/Add .?an.?.*3 of 3/s);
      },
      READER,
    );

    scenario(
      'clearing tells which values it removed',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        expect(active(mounted)).toBe(input(mounted));
        await screenReader.spoken();
        // A key through the reader, which VoiceOver is heard after: its user
        // reaches the button with the reader's cursor, not with Tab.
        clear(mounted).focus();
        await screenReader.press('Space');
        let phrases = '';
        await expect
          .poll(async () => (phrases += await screenReader.spoken()), {
            timeout: 10_000,
          })
          .toMatch(/Removed Ana, Bo/);
        expect(mounted.state().value).toEqual([]);
      },
      READER,
    );
  });
});
