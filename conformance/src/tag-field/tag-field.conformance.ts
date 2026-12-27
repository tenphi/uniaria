/**
 * TagField conformance, step 1 (free-form tags), from the spec approved by
 * @tenphi on 2026-12-08, #362
 * (`packages/core/src/components/tag-field/spec.md`): a text input whose
 * values show as TagGroup's tags in a `role="grid"` list, hidden while
 * empty; adding by Enter, a delimiter, text arriving with delimiters, a
 * paste, Tab into the tags and blur; the checks (trim, `normalizeTag`,
 * locked values, duplicates, `maxTags`, `validateTag`) and the refusals,
 * shown as the field's error and announced; values already there that
 * `validateTag` refuses; removal with TagGroup's keys and focus falling
 * back to the input; Backspace and the arrows between the input and the
 * tags, below the input and inside its box, right to left too; Escape and
 * typing on a tag; the states; the input's description; the announcements;
 * `clear()`; native forms and UniAria's Form; public state, render counts,
 * spoken output and the agent bridge.
 *
 * Phase 26, and 82 for an owner that writes tags its own way, or that a tag is
 * removed for while another waits for its answer. Every scenario here is
 * skipped until the implementation raises the adapters to it.
 *
 * The mount contract renders a fixed template, so a scenario renders a tag
 * for each value it starts with: a value added later has no tag element,
 * and a removed value's element stays in the template, as in TagGroup's
 * suite. Rendering the tags from `tagsChange` is each adapter's own test.
 * Every scenario passes the values it starts with as `defaultValue` (or
 * `value`), which React needs and the element then takes as set.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateComponent,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect, vi } from 'vitest';

import type { FormProps, FormState, FormValues } from '../form/types';
import type { TagFieldProps, TagFieldState, TagFieldTag } from './types';

type MountedField = Mounted<TagFieldProps, TagFieldState>;

type MountedForm = Mounted<FormProps, FormState>;

const PHASE = { phase: 26 } as const;
/** What an answer says about the tags asked for (#735, #731). */
const ANSWERED = { phase: 82 } as const;

const COMPONENT = 'tag-field';

/** The named parts every state attribute goes on. */
const PARTS = ['root', 'label', 'wrapper', 'tagList', 'input', 'error'];

const EVENTS = ['valueChange', 'inputChange', 'focusChange', 'tagsChange'];

const BACKSPACE_HINT = 'Press Backspace to go to the selected values.';

const REMOVE_HINT = 'Press Delete to remove tag.';

interface RecipientsOptions {
  /** The values whose tags the template renders, in order. */
  readonly tags?: readonly string[];
  /** The tag list inside the wrapper, before the input, not below it. */
  readonly isInside?: boolean;
  /** Whether each tag renders a remove part. */
  readonly hasRemove?: boolean;
  readonly hasDescription?: boolean;
  readonly hasError?: boolean;
  readonly hasHiddenSelect?: boolean;
  /** Attributes on the root part, such as `dir`. */
  readonly root?: Readonly<Record<string, string>>;
}

/**
 * A tag field "Recipients": a root around the label, the wrapper with the
 * input, the tag list below the wrapper (or inside it, before the input),
 * then the description, the error with its text, and the hidden select.
 * Each tag is a row around one cell holding its text and a remove part,
 * which TagGroup hides while the tag can't be removed.
 */
function recipients({
  tags = [],
  isInside = false,
  hasRemove = true,
  hasDescription = false,
  hasError = true,
  hasHiddenSelect = false,
  root = {},
}: RecipientsOptions = {}): TemplateElement[] {
  const tag = (key: string): TemplateElement =>
    h(
      'div',
      { part: 'tag', 'data-key': key },
      h(
        'div',
        { part: 'tagCell', 'data-key': key },
        key,
        ...(hasRemove
          ? [h('button', { part: 'tagRemove', 'data-key': key }, '×')]
          : []),
      ),
    );
  const tagList = h('div', { part: 'tagList' }, ...tags.map(tag));
  const input = h('input', { part: 'input' });
  return [
    h(
      'div',
      { part: 'root', ...root },
      h('label', { part: 'label' }, 'Recipients'),
      h('div', { part: 'wrapper' }, ...(isInside ? [tagList, input] : [input])),
      ...(isInside ? [] : [tagList]),
      ...(hasDescription
        ? [h('p', { part: 'description' }, 'One address per person')]
        : []),
      ...(hasError
        ? [h('p', { part: 'error' }, h('span', { part: 'errorText' }))]
        : []),
      ...(hasHiddenSelect
        ? [h('select', { part: 'hiddenSelect', name: 'recipients' })]
        : []),
    ),
  ];
}

/** Text fields around the field, for Tab (WebKit's Tab skips buttons). */
function between(nodes: readonly TemplateNode[]): TemplateNode[] {
  return [
    h('input', { id: 'before', 'aria-label': 'Before' }),
    ...nodes,
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
}

/** A native form around the field, with a submit and a reset button. */
function inForm(nodes: readonly TemplateNode[]): TemplateElement[] {
  return [
    h(
      'form',
      { id: 'native-form' },
      ...nodes,
      h('button', { type: 'submit', id: 'submit' }, 'Send'),
      h('button', { type: 'reset', id: 'reset' }, 'Reset'),
    ),
  ];
}

function byId(mounted: { container: HTMLElement }, id: string): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(`#${id}`);
  if (!element) throw new Error(`No #${id} in the page`);
  return element;
}

const input = (mounted: MountedField) =>
  mounted.part('input') as HTMLInputElement;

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

const tag = (mounted: MountedField, key: string) =>
  itemPart(mounted, 'tag', key);
const removePart = (mounted: MountedField, key: string) =>
  itemPart(mounted, 'tagRemove', key);

function activeElement(mounted: { container: HTMLElement }): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

function details(mounted: MountedField, name: string): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

const changes = (mounted: MountedField) => details(mounted, 'valueChange');
const inputChanges = (mounted: MountedField) => details(mounted, 'inputChange');
const focusChanges = (mounted: MountedField) => details(mounted, 'focusChange');
const tagChanges = (mounted: MountedField) => details(mounted, 'tagsChange');

/** The ids an attribute lists; empty when it is missing. */
function idList(element: Element, attribute: string): string[] {
  return element.getAttribute(attribute)?.split(' ').filter(Boolean) ?? [];
}

/** The text of the elements an attribute references, joined with a space. */
function referencedText(element: Element, attribute: string): string {
  const doc = element.ownerDocument;
  return idList(element, attribute)
    .map((id) => doc.getElementById(id)?.textContent?.trim() ?? `#${id}?`)
    .join(' ');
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
  const isShown = message !== null;
  const field = input(mounted);
  const error = mounted.part('error');
  expect(error.hidden, 'error hidden').toBe(!isShown);
  expect(field.getAttribute('aria-invalid'), 'aria-invalid').toBe(
    isShown ? 'true' : null,
  );
  expect(idList(field, 'aria-describedby').includes(error.id)).toBe(isShown);
  expectOnEveryPart(mounted, 'data-invalid', isShown);
  if (isShown) {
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

/** Focuses the input, types `text` and presses Enter. */
async function add(
  mounted: MountedField,
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  await typeIn(mounted, keyboard, text);
  await keyboard.press('Enter');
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
 * Pastes `text` at the input's caret. Not every engine lets a test write
 * the real clipboard, so the event is synthetic, and the browser inserts
 * nothing for it: what is added comes from the field. Firefox empties the
 * data a synthetic `ClipboardEvent` is constructed with, so it goes on the
 * event itself.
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

/**
 * Puts `text` in the input in one `input` event, as autocorrect, an IME
 * commit or a drop does.
 */
function replaceText(mounted: MountedField, text: string): void {
  const field = input(mounted);
  field.focus();
  field.value = text;
  field.setSelectionRange(text.length, text.length);
  field.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      inputType: 'insertReplacementText',
      data: text,
    }),
  );
}

/** A tag in the public state, as TagField lists it. */
function tagOf(
  key: string,
  {
    textValue = key,
    isDisabled = false,
    error = null,
  }: Partial<TagFieldTag> = {},
): TagFieldTag {
  return { key, textValue, isDisabled, error };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Long enough for an announcement to reach its live region and be heard. */
const settle = () => pause(500);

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

export const tagFieldConformance = defineConformance<
  TagFieldProps,
  TagFieldState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'the input is a text field named by the label, with no combo box attributes and no name, and the tag list is hidden while there are no values',
      async ({ mount }) => {
        const mounted = await mount({ template: recipients() });
        const field = input(mounted);
        const label = mounted.part('label');
        expect(field.getAttribute('aria-labelledby')).toBe(label.id);
        expect(label.getAttribute('for')).toBe(field.id);
        for (const name of [
          'role',
          'aria-autocomplete',
          'aria-expanded',
          'aria-controls',
          'aria-activedescendant',
          'aria-invalid',
          'aria-required',
          'required',
          'name',
        ]) {
          expect(field.hasAttribute(name), name).toBe(false);
        }
        expect(mounted.part('tagList').hidden).toBe(true);
        expect(mounted.part('error').hidden).toBe(true);
        expect(mounted.state()).toMatchObject({
          value: [],
          inputValue: '',
          tags: [],
          isOpen: false,
          rejection: null,
          isFull: false,
          isInvalid: false,
        });
      },
      PHASE,
    );

    scenario(
      'the tag list is a grid named "Selected values" and the label, out of the tab order while a tag is the tab stop',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        const list = mounted.part('tagList');
        expect(list.hidden).toBe(false);
        expect(list.getAttribute('role')).toBe('grid');
        expect(list.getAttribute('aria-label')).toBe('Selected values');
        expect(idList(list, 'aria-labelledby')).toEqual([
          list.id,
          mounted.part('label').id,
        ]);
        expect(list.getAttribute('tabindex')).toBe('-1');
        expect(mounted.state()).toMatchObject({
          value: ['Ana', 'Bo'],
          tags: [tagOf('Ana'), tagOf('Bo')],
        });
      },
      PHASE,
    );

    scenario(
      "writes every tag as TagGroup's: a row named by its text with an id from the tag list, one tab stop, a gridcell and a remove part",
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        const list = mounted.part('tagList');
        expect(
          mounted.parts('tag').map((element) => element.dataset.key),
        ).toEqual(['Ana', 'Bo']);
        for (const key of ['Ana', 'Bo']) {
          const element = tag(mounted, key);
          expect(element.getAttribute('role')).toBe('row');
          expect(element.id).toBe(`${list.id}-tag-${key}`);
          expect(element.getAttribute('aria-label')).toBe(key);
          expect(itemPart(mounted, 'tagCell', key).getAttribute('role')).toBe(
            'gridcell',
          );
          const remove = removePart(mounted, key);
          expect(remove.getAttribute('type')).toBe('button');
          expect(remove.getAttribute('tabindex')).toBe('-1');
          expect(remove.getAttribute('aria-label')).toBe('Remove');
          expect(idList(remove, 'aria-labelledby')).toEqual([
            remove.id,
            element.id,
          ]);
          expect(remove.hidden).toBe(false);
        }
        expect(
          mounted
            .parts('tag')
            .map((element) => element.getAttribute('tabindex')),
        ).toEqual(['0', '-1']);
      },
      PHASE,
    );

    scenario(
      'tagListLabel names the tag list and tagListId gives it its id, which the tags follow',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: {
            defaultValue: ['Ana'],
            tagListLabel: 'Empfänger',
            tagListId: 'chosen',
          },
        });
        const list = mounted.part('tagList');
        expect(list.id).toBe('chosen');
        expect(list.getAttribute('aria-label')).toBe('Empfänger');
        expect(tag(mounted, 'Ana').id).toBe('chosen-tag-Ana');
      },
      PHASE,
    );

    scenario(
      "carries no state attribute while idle, and leaves TagGroup's data-empty off",
      async ({ mount }) => {
        const mounted = await mount({ template: recipients() });
        for (const attribute of [
          'data-disabled',
          'data-readonly',
          'data-required',
          'data-invalid',
          'data-full',
          'data-focus-within',
          'data-focus-visible',
          'data-empty',
          'data-open',
        ]) {
          expectOnEveryPart(mounted, attribute, false);
        }
      },
      PHASE,
    );

    scenario(
      'getTagTextValue gives a tag its text, and an unnamed value keeps its key',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({
            tags: ['ana@acme.com', 'bo@acme.com'],
            hasHiddenSelect: true,
          }),
          props: {
            defaultValue: ['ana@acme.com', 'bo@acme.com'],
            getTagTextValue: (key) =>
              key === 'ana@acme.com' ? 'Ana' : undefined,
          },
        });
        expect(tag(mounted, 'ana@acme.com').getAttribute('aria-label')).toBe(
          'Ana',
        );
        expect(tag(mounted, 'bo@acme.com').getAttribute('aria-label')).toBe(
          'bo@acme.com',
        );
        expect(mounted.state().tags).toEqual([
          tagOf('ana@acme.com', { textValue: 'Ana' }),
          tagOf('bo@acme.com'),
        ]);
        const select = mounted.part('hiddenSelect') as HTMLSelectElement;
        expect(
          Array.from(select.options).map((option) => option.textContent),
        ).toEqual(['Ana', 'bo@acme.com']);
      },
      PHASE,
    );

    scenario(
      'the hidden select holds one selected option per value, multiple and out of reach, and is disabled with the field',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'], hasHiddenSelect: true }),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        const select = mounted.part('hiddenSelect') as HTMLSelectElement;
        expect(select.multiple).toBe(true);
        expect(select.getAttribute('aria-hidden')).toBe('true');
        expect(select.getAttribute('tabindex')).toBe('-1');
        expect(select.disabled).toBe(false);
        const options = () =>
          Array.from(select.options).map((option) => [
            option.value,
            option.textContent,
            option.selected,
          ]);
        expect(options()).toEqual([
          ['Ana', 'Ana', true],
          ['Bo', 'Bo', true],
        ]);
        await add(mounted, keyboard, 'Cara');
        expect(options()).toEqual([
          ['Ana', 'Ana', true],
          ['Bo', 'Bo', true],
          ['Cara', 'Cara', true],
        ]);
        await mounted.setProps({ isDisabled: true });
        expect(select.disabled).toBe(true);
      },
      PHASE,
    );
  });

  group('adding', () => {
    scenario(
      'Enter adds the trimmed text as a value, empties the input and is prevented',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, ' Ana ');
        const keys = watchKeys(mounted);
        await keyboard.press('Enter');
        keys.stop();
        expect(keys.prevented).toEqual([['Enter', true]]);
        expect(changes(mounted)).toEqual([['Ana']]);
        expect(input(mounted).value).toBe('');
        expect(inputChanges(mounted).at(-1)).toBe('');
        expect(mounted.part('tagList').hidden).toBe(false);
        expect(mounted.state()).toMatchObject({
          value: ['Ana'],
          inputValue: '',
          tags: [tagOf('Ana')],
          rejection: null,
        });
        await add(mounted, keyboard, 'Bo');
        expect(changes(mounted)).toEqual([['Ana'], ['Ana', 'Bo']]);
      },
      PHASE,
    );

    scenario(
      'Enter in an empty input is prevented, adds nothing, and never submits a surrounding form; nor does Enter with text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(recipients()),
          events: EVENTS,
        });
        const form = byId(mounted, 'native-form') as HTMLFormElement;
        let submits = 0;
        const onSubmit = (event: Event) => {
          submits += 1;
          event.preventDefault();
        };
        form.addEventListener('submit', onSubmit);
        try {
          input(mounted).focus();
          const keys = watchKeys(mounted);
          await keyboard.press('Enter');
          keys.stop();
          expect(keys.prevented).toEqual([['Enter', true]]);
          await add(mounted, keyboard, 'Ana');
          await pause(50);
          expect(submits).toBe(0);
          expect(changes(mounted)).toEqual([['Ana']]);
        } finally {
          form.removeEventListener('submit', onSubmit);
        }
      },
      PHASE,
    );

    scenario(
      'a typed comma adds the text before the caret, keeps the text after it, and is never typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'AnaBo');
        await keyboard.press('ArrowLeft');
        await keyboard.press('ArrowLeft');
        const keys = watchKeys(mounted);
        await keyboard.press(',');
        keys.stop();
        expect(keys.prevented).toEqual([[',', true]]);
        expect(changes(mounted)).toEqual([['Ana']]);
        expect(input(mounted).value).toBe('Bo');
        await keyboard.press('End');
        await keyboard.press(',');
        expect(changes(mounted)).toEqual([['Ana'], ['Ana', 'Bo']]);
        expect(input(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'delimiters picks the characters that add; with none, a comma is typed and only Enter adds',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: { delimiters: [';'] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Ana,Bo;');
        expect(changes(mounted)).toEqual([['Ana,Bo']]);
        expect(input(mounted).value).toBe('');
        await mounted.setProps({ delimiters: [] });
        await typeIn(mounted, keyboard, 'Cara;Dee');
        expect(changes(mounted)).toEqual([['Ana,Bo']]);
        expect(input(mounted).value).toBe('Cara;Dee');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['Ana,Bo'], ['Ana,Bo', 'Cara;Dee']]);
      },
      PHASE,
    );

    scenario(
      'text arriving with delimiters in one input event adds every part before the last delimiter, leaving the rest',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          events: EVENTS,
        });
        replaceText(mounted, 'Ana, Bo,Ca');
        await expect.poll(() => changes(mounted)).toEqual([['Ana', 'Bo']]);
        expect(input(mounted).value).toBe('Ca');
        expect(mounted.state().inputValue).toBe('Ca');
      },
      PHASE,
    );

    scenario(
      'a paste of several lines or delimited parts adds every part, with the text before the caret, in one change, and is prevented',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Da');
        const event = paste(mounted, 'na, Eve\nFay\n');
        expect(event.defaultPrevented).toBe(true);
        await expect
          .poll(() => changes(mounted))
          .toEqual([['Dana', 'Eve', 'Fay']]);
        expect(input(mounted).value).toBe('');
      },
      PHASE,
    );

    scenario(
      'a paste of one part is left to the browser',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          events: EVENTS,
        });
        const event = paste(mounted, ' Ana ');
        expect(event.defaultPrevented).toBe(false);
        await pause(50);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'focus leaving the field adds the text before reporting focusChange; shouldCommitOnBlur false keeps it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients()),
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Ana');
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        expect(
          mounted
            .eventNames()
            .filter((name) => name === 'valueChange' || name === 'focusChange'),
        ).toEqual(['focusChange', 'valueChange', 'focusChange']);
        expect(changes(mounted)).toEqual([['Ana']]);
        expect(focusChanges(mounted)).toEqual([true, false]);
        expect(input(mounted).value).toBe('');

        await mounted.setProps({ shouldCommitOnBlur: false });
        await typeIn(mounted, keyboard, 'Bo');
        await keyboard.tab({ isBackward: true });
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
        expect(changes(mounted)).toEqual([['Ana']]);
        expect(input(mounted).value).toBe('Bo');
      },
      PHASE,
    );

    scenario(
      'Tab from the input to the tags below it adds the text, and focus stays in the field',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana'] })),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Bo');
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        expect(changes(mounted)).toEqual([['Ana', 'Bo']]);
        expect(input(mounted).value).toBe('');
        expect(focusChanges(mounted)).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'Shift+Tab from the input to the tags inside its box adds the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana'], isInside: true })),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Bo');
        await keyboard.tab({ isBackward: true });
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        expect(changes(mounted)).toEqual([['Ana', 'Bo']]);
        expect(focusChanges(mounted)).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'a press on a tag keeps the typed text',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Bo');
        await pointer.click(tag(mounted, 'Ana'));
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('Bo');
      },
      PHASE,
    );

    scenario(
      'a controlled value takes the text out only once the value arrives',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: { value: [] },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        expect(changes(mounted)).toEqual([['Ana']]);
        expect(input(mounted).value).toBe('Ana');
        expect(mounted.state().value).toEqual([]);
        await mounted.setProps({ value: ['Ana'] });
        expect(input(mounted).value).toBe('');
        expect(mounted.state()).toMatchObject({
          value: ['Ana'],
          inputValue: '',
        });
      },
      PHASE,
    );

    scenario(
      'an owner that writes the tag its own way took it: the text leaves, and the next tag stays',
      async ({ mount, keyboard }) => {
        for (const answer of [
          ['ANA', 'RED FIG'],
          ['ana', 'red-fig'],
          ['t1', 't2'],
          ['RED FIG', 'ANA'],
        ]) {
          await inTime(async () => {
            const mounted = await mount({
              template: recipients(),
              props: { value: ['Ana'] },
              events: EVENTS,
            });
            await add(mounted, keyboard, 'Red Fig');
            await typeIn(mounted, keyboard, 'a');
            await mounted.setProps({ value: answer });
            expect(input(mounted).value).toBe('a');
            await add(mounted, keyboard, 'b');
            expect(changes(mounted)).toEqual([
              ['Ana', 'Red Fig'],
              [...answer, 'ab'],
            ]);
          });
        }
      },
      ANSWERED,
    );

    scenario(
      'an answer with no more tags than before refuses: the text stays',
      async ({ mount, keyboard }) => {
        for (const answer of [
          ['Bo', 'Kiwi'],
          ['Kiwi', 'Bo'],
          ['KIWI', 'BO'],
        ]) {
          await inTime(async () => {
            const mounted = await mount({
              template: recipients(),
              props: { value: ['Kiwi', 'Bo'] },
              events: EVENTS,
            });
            await add(mounted, keyboard, 'kiwi');
            await mounted.setProps({ value: answer });
            expect(input(mounted).value).toBe('kiwi');
            await add(mounted, keyboard, 's');
            expect(changes(mounted).at(-1)).toEqual([...answer, 'kiwis']);
          });
        }
      },
      ANSWERED,
    );

    scenario(
      'of several tags, those that the owner left out stay in the input',
      async ({ mount, keyboard }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: recipients(),
            props: { value: [] },
            events: EVENTS,
          });
          await typeIn(mounted, keyboard, 'x');
          paste(mounted, 'a,b,c');
          const [asked] = changes(mounted) as string[][];
          expect(asked).toHaveLength(3);
          await mounted.setProps({ value: [asked![0]!, asked![2]!] });
          expect(input(mounted).value).toBe('b');
        });
      },
      ANSWERED,
    );

    scenario(
      'a tag removed before the answer to an added one takes nothing with it',
      async ({ mount, keyboard }) => {
        await inTime(async () => {
          const mounted = await mount({
            template: recipients({ tags: ['Ana', 'Cy'] }),
            props: { value: ['Ana', 'Cy'] },
            events: EVENTS,
          });
          await add(mounted, keyboard, 'Bo');
          removePart(mounted, 'Ana').click();
          removePart(mounted, 'Cy').click();
          expect(changes(mounted)).toEqual([
            ['Ana', 'Cy', 'Bo'],
            ['Cy', 'Bo'],
            ['Bo'],
          ]);
          await mounted.setProps({ value: ['Bo'] });
          expect(input(mounted).value).toBe('');
          expect(mounted.state().value).toEqual(['Bo']);
        });
      },
      ANSWERED,
    );
  });

  group('checks and refusals', () => {
    scenario(
      'normalizeTag rewrites a custom value before the checks; an empty result adds nothing and refuses nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: {
            normalizeTag: (text) => (text === 'skip' ? '' : text.toLowerCase()),
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana@Acme.com');
        expect(changes(mounted)).toEqual([['ana@acme.com']]);
        await add(mounted, keyboard, 'skip');
        expect(changes(mounted)).toEqual([['ana@acme.com']]);
        expectRefusal(mounted, null);
        // The duplicate check sees the rewritten value.
        await add(mounted, keyboard, 'ANA@ACME.COM');
        expect(changes(mounted)).toEqual([['ana@acme.com']]);
        expect(mounted.state().rejection).toMatchObject({
          reason: 'duplicate',
          text: 'ANA@ACME.COM',
        });
      },
      PHASE,
    );

    scenario(
      'a duplicate is refused with its message as the field’s error, and its text leaves the input',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('');
        expectRefusal(mounted, '"Ana" is already added');
        expect(mounted.state()).toMatchObject({
          rejection: {
            reason: 'duplicate',
            text: 'Ana',
            message: '"Ana" is already added',
          },
          isInvalid: true,
          isErrorShown: true,
        });
      },
      PHASE,
    );

    scenario(
      'validateTag refuses a custom value with its own message or the default one, and the text stays as typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: {
            validateTag: (value) =>
              value === 'nobody'
                ? false
                : value.includes('@') || 'Enter an email address',
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'ana');
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('ana');
        expectRefusal(mounted, 'Enter an email address');
        expect(mounted.state().rejection).toMatchObject({
          reason: 'invalid',
          text: 'ana',
        });
        input(mounted).select();
        await typeText(keyboard, 'nobody');
        await keyboard.press('Enter');
        expect(input(mounted).value).toBe('nobody');
        expectRefusal(mounted, '"nobody" is not a valid value');
        input(mounted).select();
        await typeText(keyboard, 'ana@acme.com');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['ana@acme.com']]);
        expectRefusal(mounted, null);
      },
      PHASE,
    );

    scenario(
      'a locked value in disabledKeys is refused as not available',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: { disabledKeys: ['root'] },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'root');
        expect(changes(mounted)).toEqual([]);
        expect(input(mounted).value).toBe('root');
        expectRefusal(mounted, '"root" is not available');
        expect(mounted.state().rejection).toMatchObject({ reason: 'disabled' });
      },
      PHASE,
    );

    scenario(
      'maxTags refuses the values past it, adds those before it, and marks the field full',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'], maxTags: 2 },
          events: EVENTS,
        });
        expectOnEveryPart(mounted, 'data-full', false);
        paste(mounted, 'Bo, Cara');
        await expect.poll(() => changes(mounted)).toEqual([['Ana', 'Bo']]);
        expect(input(mounted).value).toBe('Cara');
        expectRefusal(mounted, 'You can add up to 2');
        expect(mounted.state()).toMatchObject({
          isFull: true,
          rejection: { reason: 'limit', text: 'Cara', maxTags: 2 },
        });
        expectOnEveryPart(mounted, 'data-full', true);
      },
      PHASE,
    );

    scenario(
      'refused parts of a paste go back joined by the first delimiter and a space, the message the first one’s; a duplicate in it leaves',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['a@x'] }),
          props: {
            defaultValue: ['a@x'],
            validateTag: (value) => value.includes('@'),
          },
          events: EVENTS,
        });
        paste(mounted, 'b, c@y\nd, a@x, c@y');
        await expect.poll(() => changes(mounted)).toEqual([['a@x', 'c@y']]);
        expect(input(mounted).value).toBe('b, d');
        expectRefusal(mounted, '"b" is not a valid value');
      },
      PHASE,
    );

    scenario(
      'with no delimiters, only the first refused line of a paste stays',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          props: { delimiters: [], validateTag: () => false },
          events: EVENTS,
        });
        paste(mounted, 'one, two\nthree');
        await expect.poll(() => input(mounted).value).toBe('one, two');
        expect(changes(mounted)).toEqual([]);
        expectRefusal(mounted, '"one, two" is not a valid value');
      },
      PHASE,
    );

    scenario(
      'rejectionMessage words every refusal',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: {
            defaultValue: ['Ana'],
            rejectionMessage: ({ reason, text }) => `${reason}: ${text}`,
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        expectRefusal(mounted, 'duplicate: Ana');
      },
      PHASE,
    );

    scenario(
      'a refusal clears when the text is edited, and when a later addition refuses nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: {
            defaultValue: ['Ana'],
            validateTag: (value) => value !== 'x',
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'x');
        expectRefusal(mounted, '"x" is not a valid value');
        await keyboard.press('y');
        expectRefusal(mounted, null);
        expect(input(mounted).value).toBe('xy');

        input(mounted).select();
        await keyboard.press('Backspace');
        await add(mounted, keyboard, 'Ana');
        expectRefusal(mounted, '"Ana" is already added');
        paste(mounted, 'Bo, Cara');
        await expect
          .poll(() => changes(mounted))
          .toEqual([['Ana', 'Bo', 'Cara']]);
        expectRefusal(mounted, null);
      },
      PHASE,
    );

    scenario(
      'Escape clears the text and a refusal, prevented; with nothing to clear it is left alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: {
            defaultValue: ['Ana'],
            validateTag: (value) => value !== 'x',
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'x');
        let keys = watchKeys(mounted);
        await keyboard.press('Escape');
        keys.stop();
        expect(keys.prevented).toEqual([['Escape', true]]);
        expect(input(mounted).value).toBe('');
        expect(inputChanges(mounted).at(-1)).toBe('');
        expectRefusal(mounted, null);

        // A duplicate leaves the input empty with its refusal showing.
        await add(mounted, keyboard, 'Ana');
        expectRefusal(mounted, '"Ana" is already added');
        keys = watchKeys(mounted);
        await keyboard.press('Escape');
        await keyboard.press('Escape');
        keys.stop();
        expect(keys.prevented).toEqual([
          ['Escape', true],
          ['Escape', false],
        ]);
        expectRefusal(mounted, null);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'focus leaving with nothing in the input clears the refusal; refused text left there is refused again',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana'] })),
          props: {
            defaultValue: ['Ana'],
            validateTag: (value) => value !== 'x',
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        expectRefusal(mounted, '"Ana" is already added');
        await keyboard.tab({ isBackward: true });
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
        expectRefusal(mounted, null);

        await add(mounted, keyboard, 'x');
        await keyboard.tab({ isBackward: true });
        expect(input(mounted).value).toBe('x');
        expectRefusal(mounted, '"x" is not a valid value');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a refusal is announced assertively as the field’s error, again for each attempt',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients(),
          props: {
            validateTag: (value) =>
              value.includes('@') || 'Type an address with @',
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'ana');
        await expect
          .poll(() => heardOf(heard, 'with @'))
          .toEqual(['assertive: Type an address with @']);
        await keyboard.press('Enter');
        await expect
          .poll(() => heardOf(heard, 'with @'))
          .toEqual([
            'assertive: Type an address with @',
            'assertive: Type an address with @',
          ]);
      },
      PHASE,
    );

    scenario(
      'without an error part a refusal is still announced assertively',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients({ hasError: false }),
          props: { validateTag: () => 'Not a recipient' },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'ana');
        await expect
          .poll(() => heardOf(heard, 'Not a recipient'))
          .toEqual(['assertive: Not a recipient']);
        expect(input(mounted).getAttribute('aria-invalid')).toBe('true');
        expect(mounted.state().rejection).toMatchObject({
          reason: 'invalid',
          message: 'Not a recipient',
        });
      },
      PHASE,
    );

    scenario(
      'a value already there that validateTag refuses is marked on its tag and described by the message; the field stays valid',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['ana@acme.com', 'bo'] })),
          props: {
            defaultValue: ['ana@acme.com', 'bo'],
            validateTag: (value) =>
              value.includes('@') || 'Enter an email address',
          },
        });
        expect(tag(mounted, 'bo').hasAttribute('data-invalid')).toBe(true);
        expect(tag(mounted, 'ana@acme.com').hasAttribute('data-invalid')).toBe(
          false,
        );
        expect(mounted.state().tags).toEqual([
          tagOf('ana@acme.com'),
          tagOf('bo', { error: 'Enter an email address' }),
        ]);
        byId(mounted, 'before').focus();
        await keyboard.tab();
        await keyboard.tab();
        await keyboard.press('ArrowRight');
        expect(activeElement(mounted)).toBe(tag(mounted, 'bo'));
        expect(referencedText(tag(mounted, 'bo'), 'aria-describedby')).toBe(
          `Enter an email address ${REMOVE_HINT}`,
        );
        expect(input(mounted).hasAttribute('aria-invalid')).toBe(false);
        expect(mounted.state()).toMatchObject({
          isInvalid: false,
          rejection: null,
        });
      },
      PHASE,
    );
  });

  group('removing', () => {
    scenario(
      'Delete on a tag removes its value and focus moves to the next tag',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana', 'Bo', 'Cara'] })),
          props: { defaultValue: ['Ana', 'Bo', 'Cara'] },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('Delete');
        expect(changes(mounted)).toEqual([['Bo', 'Cara']]);
        await expect
          .poll(() => activeElement(mounted))
          .toBe(tag(mounted, 'Bo'));
        expect(mounted.state().tags).toEqual([tagOf('Bo'), tagOf('Cara')]);
      },
      PHASE,
    );

    scenario(
      'the remove part removes its tag and moves no focus',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: { defaultValue: ['Ana', 'Bo'] },
          events: EVENTS,
        });
        input(mounted).focus();
        await pointer.click(removePart(mounted, 'Bo'));
        expect(changes(mounted)).toEqual([['Ana']]);
        expect(activeElement(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'removing the last tag that can be removed moves focus to the input, not to a locked tag',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana', 'Root'] })),
          props: { defaultValue: ['Ana', 'Root'], disabledKeys: ['Root'] },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('Delete');
        expect(changes(mounted)).toEqual([['Root']]);
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        expect(mounted.state().isFocusWithin).toBe(true);
      },
      PHASE,
    );

    scenario(
      'removing the only tag moves focus to the input and hides the tag list',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        input(mounted).focus();
        await keyboard.press('Backspace');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('Backspace');
        expect(changes(mounted)).toEqual([[]]);
        await expect.poll(() => activeElement(mounted)).toBe(input(mounted));
        expect(mounted.part('tagList').hidden).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a locked tag is focusable and read as disabled, with its remove part hidden, and is never removed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Root', 'Ana'] })),
          props: { defaultValue: ['Root', 'Ana'], disabledKeys: ['Root'] },
          events: EVENTS,
        });
        const locked = tag(mounted, 'Root');
        expect(locked.getAttribute('aria-disabled')).toBe('true');
        expect(locked.hasAttribute('data-disabled')).toBe(true);
        expect(removePart(mounted, 'Root').hidden).toBe(true);
        expect(mounted.state().tags).toEqual([
          tagOf('Root', { isDisabled: true }),
          tagOf('Ana'),
        ]);
        byId(mounted, 'before').focus();
        await keyboard.tab();
        await keyboard.tab();
        // An enabled tag takes the tab stop first.
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(locked);
        await keyboard.press('Delete');
        await keyboard.press('Backspace');
        expect(changes(mounted)).toEqual([]);
        expect(activeElement(mounted)).toBe(locked);
      },
      PHASE,
    );

    scenario(
      'a removal is announced politely once it took, and removeAnnouncement words it',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana', 'Bo'] })),
          props: { defaultValue: ['Ana', 'Bo'] },
          events: EVENTS,
        });
        input(mounted).focus();
        await keyboard.press('Backspace');
        await keyboard.press('Delete');
        await expect
          .poll(() => heardOf(heard, 'Removed'))
          .toEqual(['polite: Removed Bo']);
        await mounted.setProps({
          removeAnnouncement: (labels) => `${labels.join(', ')} entfernt`,
        });
        await keyboard.press('Delete');
        await expect
          .poll(() => heardOf(heard, 'entfernt'))
          .toEqual(['polite: Ana entfernt']);
      },
      PHASE,
    );

    scenario(
      'clear() clears the text and every value but the locked ones, and announces nothing',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Root', 'Bo'] }),
          props: {
            defaultValue: ['Ana', 'Root', 'Bo'],
            disabledKeys: ['Root'],
          },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Ca');
        mounted.clearEvents();
        await mounted.call('clear');
        expect(changes(mounted)).toEqual([['Root']]);
        expect(inputChanges(mounted)).toEqual(['']);
        expect(input(mounted).value).toBe('');
        expect(mounted.state().value).toEqual(['Root']);
        await settle();
        expect(await heardOf(heard, 'Removed')).toEqual([]);
      },
      PHASE,
    );
  });

  group('Backspace and the arrows', () => {
    scenario(
      'Backspace in the empty input focuses the last tag that can be removed, without removing it, prevented; the next removes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo', 'Root'] }),
          props: {
            defaultValue: ['Ana', 'Bo', 'Root'],
            disabledKeys: ['Root'],
          },
          events: EVENTS,
        });
        input(mounted).focus();
        const keys = watchKeys(mounted);
        await keyboard.press('Backspace');
        keys.stop();
        expect(keys.prevented).toEqual([['Backspace', true]]);
        expect(activeElement(mounted)).toBe(tag(mounted, 'Bo'));
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('Backspace');
        expect(changes(mounted)).toEqual([['Ana', 'Root']]);
        // TagGroup's recovery: the enabled tag before it, not the locked one after.
        await expect
          .poll(() => activeElement(mounted))
          .toBe(tag(mounted, 'Ana'));
      },
      PHASE,
    );

    scenario(
      'a held Backspace stops at the empty input',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'ab');
        await keyboard.down('Backspace');
        await keyboard.down('Backspace');
        expect(input(mounted).value).toBe('');
        await keyboard.down('Backspace');
        await keyboard.down('Backspace');
        await keyboard.up('Backspace');
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(changes(mounted)).toEqual([]);
        await keyboard.press('Backspace');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
      },
      PHASE,
    );

    scenario(
      'Backspace in the empty input is left to the browser when no tag can be removed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Root'] }),
          props: { defaultValue: ['Root'], disabledKeys: ['Root'] },
          events: EVENTS,
        });
        input(mounted).focus();
        const keys = watchKeys(mounted);
        await keyboard.press('Backspace');
        keys.stop();
        expect(keys.prevented).toEqual([['Backspace', false]]);
        expect(activeElement(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'below the input, the arrows only move the caret',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
        });
        await typeIn(mounted, keyboard, 'x');
        await keyboard.press('ArrowLeft');
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(input(mounted).selectionStart).toBe(0);
      },
      PHASE,
    );

    scenario(
      'inside the box, ArrowLeft at the start of the text goes to the last tag, ArrowLeft on the first stays, and ArrowRight on the last comes back to the start of the text',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'], isInside: true }),
          props: { defaultValue: ['Ana', 'Bo'] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'xy');
        await keyboard.press('ArrowLeft');
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(input(mounted));
        // Shift with an arrow stays text editing.
        await chord(keyboard, ['Shift'], 'ArrowLeft');
        expect(activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Bo'));
        expect(input(mounted).value).toBe('xy');
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('ArrowRight');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Bo'));
        await keyboard.press('ArrowRight');
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(input(mounted).selectionStart).toBe(0);
        expect(input(mounted).selectionEnd).toBe(0);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'inside the box, right to left, the two arrows swap',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({
            tags: ['Ana', 'Bo'],
            isInside: true,
            root: { dir: 'rtl' },
          }),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        input(mounted).focus();
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(input(mounted));
        await keyboard.press('ArrowRight');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Bo'));
        await keyboard.press('ArrowRight');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Bo'));
        await keyboard.press('ArrowLeft');
        expect(activeElement(mounted)).toBe(input(mounted));
      },
      PHASE,
    );
  });

  group('keys on a tag', () => {
    scenario(
      'Escape on a tag focuses the input, prevented',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
        });
        input(mounted).focus();
        await keyboard.press('Backspace');
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        const keys = watchKeys(mounted);
        await keyboard.press('Escape');
        keys.stop();
        expect(keys.prevented).toEqual([['Escape', true]]);
        expect(activeElement(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'a printable key on a tag types at the end of the input’s text, with no typeahead among the tags',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: { defaultValue: ['Ana', 'Bo'] },
          events: EVENTS,
        });
        await typeIn(mounted, keyboard, 'Ca');
        await pointer.click(tag(mounted, 'Ana'));
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('b');
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(input(mounted).value).toBe('Cab');
        expect(input(mounted).selectionStart).toBe(3);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Enter and Space on a tag change nothing and never submit a surrounding form',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(recipients({ tags: ['Ana'] })),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        const form = byId(mounted, 'native-form') as HTMLFormElement;
        let submits = 0;
        const onSubmit = (event: Event) => {
          submits += 1;
          event.preventDefault();
        };
        form.addEventListener('submit', onSubmit);
        try {
          input(mounted).focus();
          await keyboard.press('Backspace');
          await keyboard.press('Enter');
          await keyboard.press('Space');
          await pause(50);
          expect(submits).toBe(0);
          expect(changes(mounted)).toEqual([]);
          expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        } finally {
          form.removeEventListener('submit', onSubmit);
        }
      },
      PHASE,
    );
  });

  group('states', () => {
    scenario(
      'disabled: the input is disabled, the tags have no tab stop, and clear() changes nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'], isDisabled: true },
          events: EVENTS,
        });
        expect(input(mounted).disabled).toBe(true);
        expect(tag(mounted, 'Ana').hasAttribute('tabindex')).toBe(false);
        expect(mounted.part('tagList').getAttribute('aria-disabled')).toBe(
          'true',
        );
        expectOnEveryPart(mounted, 'data-disabled', true);
        expect(mounted.state().isDisabled).toBe(true);
        await mounted.call('clear');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'read-only: the input is readonly, the tag list aria-readonly with every remove part hidden, and nothing is added or removed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana'] })),
          props: {
            defaultValue: ['Ana'],
            defaultInputValue: 'Bo',
            isReadOnly: true,
          },
          events: EVENTS,
        });
        expect(input(mounted).readOnly).toBe(true);
        expect(mounted.part('tagList').getAttribute('aria-readonly')).toBe(
          'true',
        );
        expect(removePart(mounted, 'Ana').hidden).toBe(true);
        expectOnEveryPart(mounted, 'data-readonly', true);
        input(mounted).focus();
        await keyboard.press('Enter');
        expect(input(mounted).value).toBe('Bo');
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        await keyboard.press('Delete');
        await keyboard.tab();
        expect(changes(mounted)).toEqual([]);
        expect(mounted.state()).toMatchObject({
          value: ['Ana'],
          isReadOnly: true,
        });
      },
      PHASE,
    );

    scenario(
      'required: aria-required always, the native required only while there are no values',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients(),
          props: { isRequired: true },
        });
        const field = input(mounted);
        expect(field.getAttribute('aria-required')).toBe('true');
        expect(field.required).toBe(true);
        expectOnEveryPart(mounted, 'data-required', true);
        await add(mounted, keyboard, 'Ana');
        expect(field.getAttribute('aria-required')).toBe('true');
        expect(field.required).toBe(false);
      },
      PHASE,
    );

    scenario(
      'focus in the input and on the tags counts as one: data-focus-within and data-focus-visible on every part, focusChange once each way',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana'] })),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(input(mounted));
        expectOnEveryPart(mounted, 'data-focus-within', true);
        expectOnEveryPart(mounted, 'data-focus-visible', true);
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(tag(mounted, 'Ana'));
        expectOnEveryPart(mounted, 'data-focus-within', true);
        expect(focusChanges(mounted)).toEqual([true]);
        expect(mounted.state()).toMatchObject({
          isFocusWithin: true,
          isFocusVisible: true,
        });
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        expectOnEveryPart(mounted, 'data-focus-within', false);
        expect(focusChanges(mounted)).toEqual([true, false]);
      },
      PHASE,
    );
  });

  group('descriptions and announcements', () => {
    scenario(
      'the input is described by the description, then the values, then the Backspace hint after a key',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'], hasDescription: true }),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        await pointer.click(input(mounted));
        expect(referencedText(input(mounted), 'aria-describedby')).toBe(
          'One address per person Selected: Ana, Bo.',
        );
        await keyboard.press('ArrowLeft');
        expect(referencedText(input(mounted), 'aria-describedby')).toBe(
          `One address per person Selected: Ana, Bo. ${BACKSPACE_HINT}`,
        );
      },
      PHASE,
    );

    scenario(
      'without values the input has no value description or hint; with only locked ones, no hint',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ hasDescription: true }),
        });
        input(mounted).focus();
        await keyboard.press('ArrowLeft');
        expect(referencedText(input(mounted), 'aria-describedby')).toBe(
          'One address per person',
        );
        await mounted.setProps({
          defaultValue: ['Root'],
          disabledKeys: ['Root'],
        });
        expect(referencedText(input(mounted), 'aria-describedby')).toBe(
          'One address per person Selected: Root.',
        );
      },
      PHASE,
    );

    scenario(
      'valueDescription and backspaceDescription word the descriptions; empty ones are left out',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: {
            defaultValue: ['Ana', 'Bo'],
            valueDescription: (labels) => `${labels.length} ausgewählt`,
            backspaceDescription: 'Rücktaste für die Auswahl.',
          },
        });
        input(mounted).focus();
        await keyboard.press('ArrowLeft');
        expect(referencedText(input(mounted), 'aria-describedby')).toBe(
          '2 ausgewählt Rücktaste für die Auswahl.',
        );
        await mounted.setProps({
          valueDescription: () => '',
          backspaceDescription: '',
        });
        expect(input(mounted).hasAttribute('aria-describedby')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'values added are announced politely once they took, several in one announcement',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients(),
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        await expect
          .poll(() => heardOf(heard, 'Added'))
          .toEqual(['polite: Added Ana']);
        paste(mounted, 'Bo, Cara');
        await expect
          .poll(() => heardOf(heard, 'Added'))
          .toEqual(['polite: Added Ana', 'polite: Added Bo, Cara']);
      },
      PHASE,
    );

    scenario(
      'addAnnouncement words the announcement, and an empty one says nothing',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients(),
          props: {
            addAnnouncement: (labels) => `${labels.join(', ')} hinzugefügt`,
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        await expect
          .poll(() => heardOf(heard, 'hinzugefügt'))
          .toEqual(['polite: Ana hinzugefügt']);
        await mounted.setProps({ addAnnouncement: () => '' });
        await add(mounted, keyboard, 'Bo');
        await settle();
        expect(await heardOf(heard, 'Bo')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a controlled addition is announced only once its value arrives; the consumer’s own changes say nothing',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: recipients(),
          props: { value: [] },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Ana');
        await settle();
        expect(await heardOf(heard, 'Ana')).toEqual([]);
        await mounted.setProps({ value: ['Ana'] });
        await expect
          .poll(() => heardOf(heard, 'Ana'))
          .toEqual(['polite: Added Ana']);
        await mounted.setProps({ value: ['Ana', 'Bo'] });
        await mounted.setProps({ value: ['Bo'] });
        await settle();
        expect(await heardOf(heard, 'Bo')).toEqual([]);
        expect(await heardOf(heard, 'Removed')).toEqual([]);
      },
      PHASE,
    );
  });

  group('forms', () => {
    scenario(
      'the hidden select submits the values under its name in a native post',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: inForm(
            recipients({ tags: ['Ana', 'Bo'], hasHiddenSelect: true }),
          ),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        const form = byId(mounted, 'native-form') as HTMLFormElement;
        expect(new FormData(form).getAll('recipients')).toEqual(['Ana', 'Bo']);
        await add(mounted, keyboard, 'Cara');
        expect(new FormData(form).getAll('recipients')).toEqual([
          'Ana',
          'Bo',
          'Cara',
        ]);
        // The input holds only the text being typed: it submits nothing.
        await typeIn(mounted, keyboard, 'Dee');
        expect([...new FormData(form).keys()]).toEqual([
          'recipients',
          'recipients',
          'recipients',
        ]);
      },
      PHASE,
    );

    scenario(
      'a form reset returns the value to its default and the text to defaultInputValue, clearing a refusal',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: inForm(recipients({ tags: ['Ana'] })),
          props: {
            defaultValue: ['Ana'],
            validateTag: (value) => value !== 'x',
          },
          events: EVENTS,
        });
        await add(mounted, keyboard, 'Bo');
        await add(mounted, keyboard, 'x');
        expectRefusal(mounted, '"x" is not a valid value');
        await pointer.click(byId(mounted, 'reset'));
        await expect.poll(() => mounted.state().value).toEqual(['Ana']);
        expect(changes(mounted).at(-1)).toEqual(['Ana']);
        expect(input(mounted).value).toBe('');
        expectRefusal(mounted, null);
      },
      PHASE,
    );
  });

  group('public state and render counts', () => {
    scenario(
      'typing, adding and removing render nothing; tagsChange reports the tags when they change, not as the user types',
      async ({ mount, keyboard }) => {
        // Bo's tag is in the template before Bo is a value, so Backspace
        // reaches it once it is one.
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        mounted.clearEvents();
        await typeIn(mounted, keyboard, 'Bo');
        expect(tagChanges(mounted)).toEqual([]);
        await keyboard.press('Enter');
        expect(tagChanges(mounted)).toEqual([[tagOf('Ana'), tagOf('Bo')]]);
        input(mounted).focus();
        await keyboard.press('Backspace');
        await keyboard.press('Backspace');
        expect(changes(mounted)).toEqual([['Ana', 'Bo'], ['Ana']]);
        expect(tagChanges(mounted)).toEqual([
          [tagOf('Ana'), tagOf('Bo')],
          [tagOf('Ana')],
        ]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the input as a textbox named by the label, required while required',
      async ({ mount, spoken }) => {
        const mounted = await mount({ template: recipients() });
        expect(await spoken()).toContain('textbox, Recipients');
        await mounted.setProps({ isRequired: true });
        expect(await spoken()).toContain('textbox, Recipients, required');
      },
      PHASE,
    );

    scenario(
      'reads the tag list as a grid with its own name and the label, each tag as a row and its remove part with the tag',
      async ({ mount, spoken }) => {
        await mount({
          template: recipients({
            tags: ['Ana', 'Root'],
            hasHiddenSelect: true,
          }),
          props: { defaultValue: ['Ana', 'Root'], disabledKeys: ['Root'] },
        });
        const phrases = await spoken();
        expect(phrases).toContain('grid, Selected values Recipients');
        expect(phrases).toContain('button, Remove Ana');
        expect(phrases).toContain('row, Root, disabled');
        expect(phrases.some((phrase) => /^row, Ana\b/.test(phrase))).toBe(true);
        // The hidden select reads nothing.
        expect(phrases.some((phrase) => phrase.startsWith('listbox'))).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'after a key, reads the values and the Backspace hint on the input, and the removal hint on a tag',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana', 'Bo'] })),
          props: { defaultValue: ['Ana', 'Bo'] },
        });
        byId(mounted, 'before').focus();
        await keyboard.tab();
        const phrases = await spoken();
        expect(phrases).toContain(
          `textbox, Recipients, Selected: Ana, Bo. ${BACKSPACE_HINT}`,
        );
        expect(phrases).toContain(`row, Ana, ${REMOVE_HINT}`);
      },
      PHASE,
    );

    scenario(
      'reads a refusal on the input, and a value validateTag refuses on its tag',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: recipients({ tags: ['bo', 'cy@acme.com'] }),
          props: {
            defaultValue: ['bo', 'cy@acme.com'],
            validateTag: (value) =>
              value === 'ana@'
                ? false
                : value.includes('@') || 'Enter an email address',
          },
        });
        await add(mounted, keyboard, 'ana@');
        const phrases = await spoken();
        expect(phrases).toContain(
          `textbox, Recipients, ana@, "ana@" is not a valid value Selected: bo, cy@acme.com. ${BACKSPACE_HINT}, invalid`,
        );
        expect(phrases).toContain(
          `row, bo, Enter an email address ${REMOVE_HINT}`,
        );
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the input with its tags, and Enter adds one and says so',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            input: /Recipients Selected: Ana\..*edit text/,
            added: /Added Bo/,
          },
          nvda: {
            input: /Recipients, edit, .*Selected: Ana/,
            added: /Added Bo\. Selected: Ana, Bo/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: between(recipients({ tags: ['Ana', 'Bo'] })),
          props: { defaultValue: ['Ana'] },
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.input);
        await screenReader.type('Bo');
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(heard.added);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });

  group('agent bridge', () => {
    scenario(
      'lists the field as a tag field with its value, query, its values as items and its actions; none while read-only',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Bo'] }),
          props: {
            defaultValue: ['Ana', 'Bo'],
            getTagTextValue: (key) => (key === 'Bo' ? 'Bo Li' : undefined),
          },
        });
        await typeIn(mounted, keyboard, 'Ca');
        const [entry, ...others] = listed('Recipients');
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'tag-field',
          label: 'Recipients',
          value: ['Ana', 'Bo'],
          query: 'Ca',
          items: [
            { value: 'Ana', label: 'Ana' },
            { value: 'Bo', label: 'Bo Li' },
          ],
          actions: ['add', 'remove', 'setValue', 'clear', 'setQuery'],
        });
        expect(entry).not.toHaveProperty('open');
        await mounted.setProps({ isReadOnly: true });
        expect(listed('Recipients')[0]).toMatchObject({
          disabled: true,
          actions: [],
        });
      },
      PHASE,
    );

    scenario(
      "takes an agent's add through Enter's path and checks, rendering nothing; a refused text changes nothing",
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana'] }),
          props: { defaultValue: ['Ana'] },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        const result = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'add', args: ['Cara'] }],
        });
        expect(result.error).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(changes(mounted)).toEqual([['Ana', 'Cara']]);
        expect(mounted.renderCount()).toBe(renders);
        const refused = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'add', args: ['Ana'] }],
        });
        expect(refused.ok).toBe(false);
        expect(changes(mounted)).toEqual([['Ana', 'Cara']]);
      },
      PHASE,
    );

    scenario(
      "takes an agent's remove, setValue and clear, which leave locked values",
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients({ tags: ['Ana', 'Root', 'Bo'] }),
          props: {
            defaultValue: ['Ana', 'Root', 'Bo'],
            disabledKeys: ['Root'],
          },
          events: EVENTS,
        });
        const removed = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'remove', args: ['Ana'] }],
        });
        expect(removed.ok).toBe(true);
        expect(changes(mounted)).toEqual([['Root', 'Bo']]);
        const locked = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'remove', args: ['Root'] }],
        });
        expect(locked.ok).toBe(false);
        const set = await createAgent().act({
          steps: [
            { ref: 'Recipients', action: 'setValue', args: [['Bo', 'Cara']] },
          ],
        });
        expect(set.ok).toBe(true);
        expect(mounted.state().value).toEqual(['Root', 'Bo', 'Cara']);
        const cleared = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'clear' }],
        });
        expect(cleared.ok).toBe(true);
        expect(mounted.state().value).toEqual(['Root']);
        expect(changes(mounted)).toEqual([
          ['Root', 'Bo'],
          ['Root', 'Bo', 'Cara'],
          ['Root'],
        ]);
      },
      PHASE,
    );

    scenario(
      "takes an agent's setQuery as typed text",
      async ({ mount }) => {
        const mounted = await mount({
          template: recipients(),
          events: EVENTS,
        });
        const result = await createAgent().act({
          steps: [{ ref: 'Recipients', action: 'setQuery', args: ['Da'] }],
        });
        expect(result.ok).toBe(true);
        expect(inputChanges(mounted)).toEqual(['Da']);
        expect(input(mounted).value).toBe('Da');
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });
});

/** A TagField "Recipients" in a Form, under `name`. */
function recipientsField(
  name: string,
  props: Readonly<Record<string, unknown>> = {},
): TemplateComponent {
  return nested(
    COMPONENT,
    { name, ...props },
    h(
      'div',
      { part: 'root' },
      h('label', { part: 'label' }, 'Recipients'),
      h('div', { part: 'wrapper' }, h('input', { part: 'input' })),
      h('div', { part: 'tagList' }),
      h('p', { part: 'error' }, h('span', { part: 'errorText' })),
    ),
  );
}

/** A form around the fields, with Submit; `#before` before it. */
function message(fields: readonly TemplateNode[]): TemplateNode[] {
  return [
    h('input', { id: 'before', 'aria-label': 'Before' }),
    h(
      'form',
      { part: 'root', 'aria-label': 'Message' },
      ...fields,
      h('button', { type: 'submit', id: 'submit' }, 'Send'),
    ),
  ];
}

function fieldInput(mounted: MountedForm): HTMLInputElement {
  const element = mounted.container.querySelector<HTMLInputElement>(
    partSelector(COMPONENT, 'input'),
  );
  if (!element) throw new Error('No tag field input');
  return element;
}

function fieldErrorText(mounted: MountedForm): string {
  return (
    mounted.container.querySelector(partSelector(COMPONENT, 'errorText'))
      ?.textContent ?? ''
  );
}

/** A `handleSubmit` that records the values it was called with. */
function submissions(): {
  readonly calls: FormValues[];
  handleSubmit(values: FormValues): void;
} {
  const calls: FormValues[] = [];
  return { calls, handleSubmit: (values) => void calls.push(values) };
}

/**
 * TagField in UniAria's Form (spec, Forms): the form holds a list under
 * the field's name, `required` means one value, and a refusal still
 * showing fails the submit. Phase 26, as the suite above.
 */
export const tagFieldFormConformance = defineConformance<FormProps, FormState>(
  'form',
  ({ scenario, group }) => {
    group('tag field', () => {
      scenario(
        'the form holds the values as a list under the name, changed by each addition and removal',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: message([recipientsField('to')]),
            props: { defaultValues: { to: ['Ana'] } },
          });
          expect(mounted.state().values).toEqual({ to: ['Ana'] });
          const field = fieldInput(mounted);
          field.focus();
          await typeText(keyboard, 'Bo');
          expect(mounted.state().values).toEqual({ to: ['Ana'] });
          await keyboard.press('Enter');
          expect(mounted.state().values).toEqual({ to: ['Ana', 'Bo'] });
          expect(field.value).toBe('');
        },
        PHASE,
      );

      scenario(
        'required means at least one value',
        async ({ mount, keyboard, pointer }) => {
          const { calls, handleSubmit } = submissions();
          const mounted = await mount({
            template: message([recipientsField('to', { isRequired: true })]),
            props: {
              handleSubmit,
              validationMessages: { valueMissing: 'Add a recipient' },
            },
            events: ['submitted', 'submitFailed'],
          });
          await pointer.click(byId(mounted, 'submit'));
          await expect
            .poll(() => mounted.eventNames())
            .toEqual(['submitFailed']);
          expect(fieldErrorText(mounted)).toBe('Add a recipient');
          await expect
            .poll(() => activeElement(mounted))
            .toBe(fieldInput(mounted));
          await typeText(keyboard, 'Ana');
          await keyboard.press('Enter');
          await pointer.click(byId(mounted, 'submit'));
          await expect.poll(() => calls).toEqual([{ to: ['Ana'] }]);
        },
        PHASE,
      );

      scenario(
        'a refusal still showing fails the submit and focuses the input',
        async ({ mount, keyboard, pointer }) => {
          const { calls, handleSubmit } = submissions();
          const mounted = await mount({
            template: message([
              recipientsField('to', {
                validateTag: (value: string) => value.includes('@'),
              }),
            ]),
            props: { handleSubmit, defaultValues: { to: ['ana@acme.com'] } },
            events: ['submitted', 'submitFailed'],
          });
          const field = fieldInput(mounted);
          field.focus();
          await typeText(keyboard, 'bo');
          await keyboard.press('Enter');
          expect(fieldErrorText(mounted)).toBe('"bo" is not a valid value');
          await pointer.click(byId(mounted, 'submit'));
          await expect
            .poll(() => mounted.eventNames())
            .toEqual(['submitFailed']);
          expect(calls).toEqual([]);
          await expect.poll(() => activeElement(mounted)).toBe(field);
          expect(field.value).toBe('bo');
          expect(fieldErrorText(mounted)).toBe('"bo" is not a valid value');
        },
        PHASE,
      );
    });
  },
);
