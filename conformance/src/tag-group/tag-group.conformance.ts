/**
 * TagGroup conformance, from the spec approved by @tenphi on 2026-12-07
 * (`packages/core/src/components/tag-group/spec.md`): Field composed on a
 * `role="grid"` list whose tags are `row` item parts keyed by `data-key`,
 * each with one `gridcell` that may hold a remove button; selection in the
 * none, single and multiple modes with `allowsEmptySelection`; removal by
 * Delete, Backspace and the remove part, which only asks (`remove`), with
 * focus moved and the removal announced once the consumer takes the item
 * out; the keyboard map, wrapping and typeahead; presses, hover and touch;
 * the states; the empty list as a `group`; public state, render counts,
 * spoken output and the agent bridge.
 *
 * Phase 21. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * Every scenario passes `items`, which React needs and the element then
 * takes as set; reading items from markup is the element's own test. The
 * consumer's removal is `setProps({ items })` without the removed tag, as
 * a consumer's `onRemove` would do; its element stays in the template.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, partName, partSelector } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { TagGroupItem, TagGroupProps, TagGroupState } from './types';

type MountedGroup = Mounted<TagGroupProps, TagGroupState>;

const PHASE = { phase: 21 } as const;
const TOUCH = { phase: 21, needs: ['touch'] } as const;

const COMPONENT = 'tag-group';

/** The named parts every state attribute goes on. */
const PARTS = ['root', 'label', 'list', 'error', 'empty'];

const EVENTS = ['valueChange', 'remove', 'action', 'focusChange'];

const FRUIT: readonly TagGroupItem[] = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
  { key: 'cherry', textValue: 'Cherry' },
  { key: 'date', textValue: 'Date' },
];

const HINT = 'Press Delete to remove tag.';

interface FruitOptions {
  readonly items?: readonly TagGroupItem[];
  readonly hasDescription?: boolean;
  /** Whether each tag renders a remove part. */
  readonly hasRemove?: boolean;
  /** Attributes on the root part, such as `dir`. */
  readonly root?: Readonly<Record<string, string>>;
  /** Nodes inside each cell before the remove part. */
  readonly content?: (item: TagGroupItem) => TemplateNode[];
}

/**
 * A tag group "Fruit": a root around the label, the list and, after the
 * list, the description, the error and the empty part. Each tag is a row
 * around one cell holding its text and, by default, a remove part, which
 * TagGroup hides while the tag can't be removed.
 */
function fruit({
  items = FRUIT,
  hasDescription = false,
  hasRemove = true,
  root = {},
  content = (item) => [item.textValue ?? item.key],
}: FruitOptions = {}): TemplateElement[] {
  const tag = (item: TagGroupItem): TemplateElement =>
    h(
      'div',
      { part: 'tag', 'data-key': item.key },
      h(
        'div',
        { part: 'tagCell', 'data-key': item.key },
        ...content(item),
        ...(hasRemove
          ? [h('button', { part: 'tagRemove', 'data-key': item.key }, '×')]
          : []),
      ),
    );
  return [
    h(
      'div',
      { part: 'root', ...root },
      h('span', { part: 'label' }, 'Fruit'),
      h('div', { part: 'list' }, ...items.map(tag)),
      ...(hasDescription ? [h('p', { part: 'description' }, 'Pick some')] : []),
      h('p', { part: 'error' }, 'Pick at most two'),
      h('p', { part: 'empty' }, 'No fruit'),
    ),
  ];
}

/** Text fields around the group, for Tab (WebKit's Tab skips buttons). */
function between(nodes: TemplateElement[]): TemplateElement[] {
  return [
    h('input', { id: 'before', 'aria-label': 'Before' }),
    ...nodes,
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
}

function byId(mounted: MountedGroup, id: string): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#${id}`)!;
}

/** An item part for a key. */
function itemPart(
  mounted: MountedGroup,
  part: string,
  key: string,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

const tag = (mounted: MountedGroup, key: string) =>
  itemPart(mounted, 'tag', key);
const removePart = (mounted: MountedGroup, key: string) =>
  itemPart(mounted, 'tagRemove', key);

/** The keys whose tags read `aria-selected="true"`, in document order. */
function selectedKeys(mounted: MountedGroup): string[] {
  return mounted
    .parts('tag')
    .filter((element) => element.getAttribute('aria-selected') === 'true')
    .map((element) => element.dataset.key!);
}

/** Each tag's `tabindex`, in document order. */
function tabStops(mounted: MountedGroup): (string | null)[] {
  return mounted
    .parts('tag')
    .map((element) => element.getAttribute('tabindex'));
}

function activeElement(mounted: MountedGroup): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** The key of the tag with focus, or `null`. */
function focusedKey(mounted: MountedGroup): string | null {
  const active = activeElement(mounted) as HTMLElement | null;
  return active && partName(active, COMPONENT) === 'tag'
    ? (active.dataset.key ?? null)
    : null;
}

function details(mounted: MountedGroup, name: string): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

const changes = (mounted: MountedGroup) => details(mounted, 'valueChange');
const removals = (mounted: MountedGroup) => details(mounted, 'remove');
const actions = (mounted: MountedGroup) => details(mounted, 'action');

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
  mounted: MountedGroup,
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

/** Focuses the first field, then Tabs into the group. */
async function tabIn(
  mounted: MountedGroup,
  keyboard: KeyboardInput,
): Promise<void> {
  byId(mounted, 'before').focus();
  await keyboard.tab();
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

/** Cmd on Apple platforms, Ctrl elsewhere. */
function mod(): string {
  return /^Mac/i.test(navigator.platform) ? 'Meta' : 'Control';
}

/**
 * Records whether each keydown was prevented once the page has seen it,
 * until `stop()`.
 */
function watchKeys(mounted: MountedGroup): {
  readonly prevented: Record<string, boolean>;
  stop(): void;
} {
  const prevented: Record<string, boolean> = {};
  const document = mounted.container.ownerDocument;
  const onKeyDown = (event: KeyboardEvent) => {
    prevented[event.key] = event.defaultPrevented;
  };
  document.addEventListener('keydown', onKeyDown);
  return {
    prevented,
    stop: () => document.removeEventListener('keydown', onKeyDown),
  };
}

/** The items without `keys`, as a consumer's `onRemove` leaves them. */
function without(
  items: readonly TagGroupItem[],
  ...keys: string[]
): TagGroupItem[] {
  return items.filter((item) => !keys.includes(item.key));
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

export const tagGroupConformance = defineConformance<
  TagGroupProps,
  TagGroupState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'composes Field on a grid list, named by the label and described by the description',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({ hasDescription: true }),
          props: { items: FRUIT },
        });
        const list = mounted.part('list');
        const label = mounted.part('label');
        expect(list.getAttribute('role')).toBe('grid');
        expect(list.getAttribute('aria-labelledby')).toBe(label.id);
        expect(list.getAttribute('aria-describedby')).toBe(
          mounted.part('description').id,
        );
        expect(label.hasAttribute('for')).toBe(false);
        expect(mounted.part('error').hidden).toBe(true);
        expect(mounted.part('empty').hidden).toBe(true);
        for (const name of [
          'aria-multiselectable',
          'aria-disabled',
          'aria-readonly',
          'aria-invalid',
          'aria-required',
          'aria-activedescendant',
          'aria-orientation',
        ]) {
          expect(list.hasAttribute(name), name).toBe(false);
        }
        // Out of the tab order while a tag is the tab stop.
        expect(list.getAttribute('tabindex')).toBe('-1');
        for (const attribute of [
          'data-disabled',
          'data-readonly',
          'data-invalid',
          'data-multiple',
          'data-empty',
          'data-focus-within',
          'data-focus-visible',
        ]) {
          expectOnEveryPart(mounted, attribute, false);
        }
      },
      PHASE,
    );

    scenario(
      'writes every tag: a row named by its text value, an id from the list and the key, one tab stop, one gridcell',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({ hasRemove: false }),
          props: { items: FRUIT },
        });
        const list = mounted.part('list');
        expect(
          mounted.parts('tag').map((element) => element.dataset.key),
        ).toEqual(['apple', 'banana', 'cherry', 'date']);
        for (const item of FRUIT) {
          const element = tag(mounted, item.key);
          expect(element.getAttribute('role')).toBe('row');
          expect(element.id).toBe(`${list.id}-tag-${item.key}`);
          expect(element.getAttribute('aria-label')).toBe(item.textValue);
          expect(element.hasAttribute('aria-labelledby')).toBe(false);
          // Tags aren't selectable by default, so nothing says "not selected".
          expect(element.hasAttribute('aria-selected')).toBe(false);
          expect(element.hasAttribute('aria-disabled')).toBe(false);
          expect(element.hasAttribute('data-removable')).toBe(false);
          expect(
            itemPart(mounted, 'tagCell', item.key).getAttribute('role'),
          ).toBe('gridcell');
        }
        expect(tabStops(mounted)).toEqual(['0', '-1', '-1', '-1']);
      },
      PHASE,
    );

    scenario(
      'a tagLabel names its tag instead of the text value; a tagDescription describes it',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({
            hasRemove: false,
            content: (item) => [
              h(
                'span',
                { part: 'tagLabel', 'data-key': item.key },
                item.textValue!,
              ),
              h(
                'span',
                { part: 'tagDescription', 'data-key': item.key },
                'Picked today',
              ),
            ],
          }),
          props: { items: FRUIT },
        });
        const apple = tag(mounted, 'apple');
        const label = itemPart(mounted, 'tagLabel', 'apple');
        const description = itemPart(mounted, 'tagDescription', 'apple');
        expect(label.id).not.toBe('');
        expect(description.id).not.toBe('');
        expect(apple.hasAttribute('aria-label')).toBe(false);
        expect(apple.getAttribute('aria-labelledby')).toBe(label.id);
        expect(idList(apple, 'aria-describedby')).toEqual([description.id]);
      },
      PHASE,
    );

    scenario(
      'the remove part is a button out of the Tab order, named "Remove" with its tag, hidden until tags can be removed',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT },
        });
        const remove = removePart(mounted, 'apple');
        expect(remove.hidden).toBe(true);
        await mounted.setProps({ allowsRemoving: true });
        expect(remove.hidden).toBe(false);
        expect(remove.getAttribute('type')).toBe('button');
        expect(remove.getAttribute('tabindex')).toBe('-1');
        expect(remove.id).not.toBe('');
        expect(remove.getAttribute('aria-label')).toBe('Remove');
        expect(idList(remove, 'aria-labelledby')).toEqual([
          remove.id,
          tag(mounted, 'apple').id,
        ]);
        for (const item of FRUIT) {
          expect(
            tag(mounted, item.key).hasAttribute('data-removable'),
            item.key,
          ).toBe(true);
        }
      },
      PHASE,
    );

    scenario(
      'the remove part is labelled by the tagLabel when there is one, and removeLabel replaces "Remove"',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({
            content: (item) => [
              h(
                'span',
                { part: 'tagLabel', 'data-key': item.key },
                item.textValue!,
              ),
            ],
          }),
          props: {
            items: FRUIT,
            allowsRemoving: true,
            removeLabel: 'Entfernen',
          },
        });
        const remove = removePart(mounted, 'banana');
        expect(remove.getAttribute('aria-label')).toBe('Entfernen');
        expect(idList(remove, 'aria-labelledby')).toEqual([
          remove.id,
          itemPart(mounted, 'tagLabel', 'banana').id,
        ]);
      },
      PHASE,
    );

    scenario(
      'item ids follow listId, with the key encoded',
      async ({ mount }) => {
        const items = [
          ...FRUIT,
          { key: 'star fruit', textValue: 'Star fruit' },
        ];
        const mounted = await mount({
          template: fruit({ items }),
          props: { items, listId: 'fruit-list' },
        });
        expect(mounted.part('list').id).toBe('fruit-list');
        expect(tag(mounted, 'apple').id).toBe('fruit-list-tag-apple');
        expect(
          mounted.container.querySelector(
            `${partSelector(COMPONENT, 'tag')}[data-key="star fruit"]`,
          )!.id,
        ).toBe('fruit-list-tag-star%20fruit');
      },
      PHASE,
    );
  });

  group('selection', () => {
    scenario(
      'tags are not selectable by default: a press, Enter and Space report action only',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await pointer.click(tag(mounted, 'banana'));
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        await keyboard.press('ArrowRight');
        await keyboard.press('Space');
        expect(actions(mounted)).toEqual(['banana', 'cherry', 'date']);
        expect(changes(mounted)).toEqual([]);
        expect(selectedKeys(mounted)).toEqual([]);
        for (const element of mounted.parts('tag')) {
          expect(element.hasAttribute('aria-selected')).toBe(false);
        }
        expect(mounted.state().value).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'single mode: a press, Enter or Space selects the tag, replacing the selection, then reports action',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, selectionMode: 'single' },
          events: EVENTS,
        });
        for (const element of mounted.parts('tag')) {
          expect(element.getAttribute('aria-selected')).toBe('false');
        }
        expect(mounted.part('list').hasAttribute('aria-multiselectable')).toBe(
          false,
        );
        await pointer.click(tag(mounted, 'banana'));
        expect(selectedKeys(mounted)).toEqual(['banana']);
        expect(tag(mounted, 'banana').hasAttribute('data-selected')).toBe(true);
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        expect(selectedKeys(mounted)).toEqual(['cherry']);
        expect(tag(mounted, 'banana').hasAttribute('data-selected')).toBe(
          false,
        );
        await keyboard.press('ArrowRight');
        await keyboard.press('Space');
        expect(selectedKeys(mounted)).toEqual(['date']);
        expect(changes(mounted)).toEqual([['banana'], ['cherry'], ['date']]);
        expect(
          mounted
            .eventNames()
            .filter((name) => name === 'valueChange' || name === 'action'),
        ).toEqual([
          'valueChange',
          'action',
          'valueChange',
          'action',
          'valueChange',
          'action',
        ]);
        expect(mounted.state().value).toEqual(['date']);
      },
      PHASE,
    );

    scenario(
      'single mode: the selected tag again deselects it, unless allowsEmptySelection is off',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, selectionMode: 'single' },
          events: EVENTS,
        });
        await pointer.click(tag(mounted, 'banana'));
        await keyboard.press('Space');
        expect(selectedKeys(mounted)).toEqual([]);
        expect(changes(mounted)).toEqual([['banana'], []]);
        expect(actions(mounted)).toEqual(['banana', 'banana']);

        await mounted.setProps({ allowsEmptySelection: false });
        mounted.clearEvents();
        await keyboard.press('Space');
        await keyboard.press('Enter');
        await pointer.click(tag(mounted, 'banana'));
        expect(selectedKeys(mounted)).toEqual(['banana']);
        expect(changes(mounted)).toEqual([['banana']]);
        expect(actions(mounted)).toEqual(['banana', 'banana', 'banana']);
      },
      PHASE,
    );

    scenario(
      'multiple mode: a press, Enter or Space toggles the tag',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, selectionMode: 'multiple' },
          events: EVENTS,
        });
        expect(mounted.part('list').getAttribute('aria-multiselectable')).toBe(
          'true',
        );
        expectOnEveryPart(mounted, 'data-multiple', true);
        await pointer.click(tag(mounted, 'apple'));
        await keyboard.press('ArrowRight');
        await keyboard.press('Space');
        await keyboard.press('ArrowRight');
        await keyboard.press('Enter');
        expect(selectedKeys(mounted)).toEqual(['apple', 'banana', 'cherry']);
        await keyboard.press('Enter');
        expect(selectedKeys(mounted)).toEqual(['apple', 'banana']);
        expect(changes(mounted)).toEqual([
          ['apple'],
          ['apple', 'banana'],
          ['apple', 'banana', 'cherry'],
          ['apple', 'banana'],
        ]);
      },
      PHASE,
    );

    scenario(
      'multiple mode: with allowsEmptySelection off, the last selected tag stays selected',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            selectionMode: 'multiple',
            allowsEmptySelection: false,
            defaultValue: ['apple', 'banana'],
          },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('Space');
        expect(selectedKeys(mounted)).toEqual(['banana']);
        await keyboard.press('ArrowRight');
        await keyboard.press('Space');
        expect(selectedKeys(mounted)).toEqual(['banana']);
        expect(changes(mounted)).toEqual([['banana']]);
        expect(actions(mounted)).toEqual(['apple', 'banana']);
      },
      PHASE,
    );

    scenario(
      'controlled: the change is asked for, and the tags show the value from props',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, selectionMode: 'multiple', value: [] },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([['apple']]);
        expect(selectedKeys(mounted)).toEqual([]);
        await mounted.setProps({ value: ['apple', 'date'] });
        expect(selectedKeys(mounted)).toEqual(['apple', 'date']);
        expect(mounted.state().value).toEqual(['apple', 'date']);
      },
      PHASE,
    );

    scenario(
      'selection does not follow focus, and Shift with an arrow selects nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            selectionMode: 'multiple',
            defaultValue: ['apple'],
          },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await chord(keyboard, ['Shift'], 'ArrowRight');
        expect(focusedKey(mounted)).toBe('cherry');
        await keyboard.press('End');
        expect(selectedKeys(mounted)).toEqual(['apple']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Ctrl+A (Cmd+A) selects nothing and passes',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, selectionMode: 'multiple' },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        const keys = watchKeys(mounted);
        await chord(keyboard, [mod()], 'a');
        keys.stop();
        expect(keys.prevented.a).toBe(false);
        expect(selectedKeys(mounted)).toEqual([]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a disabled tag is never selected and reports no action',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            selectionMode: 'multiple',
            disabledKeys: ['banana'],
          },
          events: EVENTS,
        });
        await pointer.click(tag(mounted, 'banana'));
        tag(mounted, 'banana').click();
        expect(focusedKey(mounted)).toBe('banana');
        await keyboard.press('Space');
        await keyboard.press('Enter');
        expect(selectedKeys(mounted)).toEqual([]);
        expect(changes(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('removal', () => {
    scenario(
      'Delete and Backspace ask to remove the focused tag; nothing goes until the consumer removes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowRight');
        const keys = watchKeys(mounted);
        await keyboard.press('Delete');
        await keyboard.press('ArrowRight');
        await keyboard.press('Backspace');
        keys.stop();
        expect(keys.prevented.Delete).toBe(true);
        expect(keys.prevented.Backspace).toBe(true);
        expect(removals(mounted)).toEqual([['banana'], ['cherry']]);
        expect(changes(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
        // TagGroup removed nothing itself.
        expect(focusedKey(mounted)).toBe('cherry');
        expect(mounted.parts('tag')).toHaveLength(4);
      },
      PHASE,
    );

    scenario(
      'without allowsRemoving, Delete and Backspace do nothing and pass',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        const keys = watchKeys(mounted);
        await keyboard.press('Delete');
        await keyboard.press('Backspace');
        keys.stop();
        expect(keys.prevented.Delete).toBe(false);
        expect(keys.prevented.Backspace).toBe(false);
        expect(removals(mounted)).toEqual([]);
        expect(tag(mounted, 'apple').hasAttribute('data-removable')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'a held key removes one tag: repeats remove nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.down('Backspace');
        await keyboard.down('Backspace');
        await keyboard.down('Backspace');
        await keyboard.up('Backspace');
        expect(removals(mounted)).toEqual([['apple']]);
      },
      PHASE,
    );

    scenario(
      'Delete and Backspace with Ctrl, Alt or Meta pass',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        const keys = watchKeys(mounted);
        for (const modifier of ['Control', 'Alt', 'Meta']) {
          await chord(keyboard, [modifier], 'Backspace');
          expect(keys.prevented.Backspace, modifier).toBe(false);
          await chord(keyboard, [modifier], 'Delete');
          expect(keys.prevented.Delete, modifier).toBe(false);
        }
        keys.stop();
        expect(removals(mounted)).toEqual([]);
        expect(focusedKey(mounted)).toBe('apple');
      },
      PHASE,
    );

    scenario(
      'removes only the focused tag, even when other tags are selected',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            allowsRemoving: true,
            selectionMode: 'multiple',
            defaultValue: ['apple', 'cherry'],
          },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('Delete');
        expect(removals(mounted)).toEqual([['apple']]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a disabled tag, a read-only group and a disabled group remove nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            allowsRemoving: true,
            disabledKeys: ['apple'],
          },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        // The tab stop is the first enabled tag.
        expect(focusedKey(mounted)).toBe('banana');
        await keyboard.press('ArrowLeft');
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('Delete');
        expect(removePart(mounted, 'apple').hidden).toBe(true);
        expect(tag(mounted, 'apple').hasAttribute('data-removable')).toBe(
          false,
        );
        expect(removePart(mounted, 'banana').hidden).toBe(false);

        await mounted.setProps({ disabledKeys: [], isReadOnly: true });
        await keyboard.press('Delete');
        await keyboard.press('Backspace');
        for (const element of mounted.parts('tagRemove')) {
          expect(element.hidden).toBe(true);
        }
        removePart(mounted, 'banana').click();

        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        for (const element of mounted.parts('tagRemove')) {
          expect(element.hidden).toBe(true);
        }
        removePart(mounted, 'cherry').click();
        expect(removals(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press on the remove part asks to remove its tag, without pressing, selecting or focusing the tag',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            allowsRemoving: true,
            selectionMode: 'single',
          },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        const remove = removePart(mounted, 'banana');
        await pointer.down(remove);
        expect(remove.hasAttribute('data-pressed')).toBe(true);
        expect(tag(mounted, 'banana').hasAttribute('data-pressed')).toBe(false);
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
        await pointer.up();
        await expect.poll(() => removals(mounted)).toEqual([['banana']]);
        expect(remove.hasAttribute('data-pressed')).toBe(false);
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
        expect(changes(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
        expect(mounted.eventNames()).not.toContain('focusChange');
        // The consumer removes it; focus was elsewhere, so it stays there.
        await mounted.setProps({ items: without(FRUIT, 'banana') });
        await pause(100);
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
      },
      PHASE,
    );

    scenario(
      'a press on the remove part released elsewhere removes nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        await pointer.down(removePart(mounted, 'banana'));
        await pointer.move(tag(mounted, 'date'));
        await pointer.up();
        await pause(100);
        expect(removals(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a screen reader click on the remove part asks to remove its tag',
      async ({ mount }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        removePart(mounted, 'cherry').click();
        expect(removals(mounted)).toEqual([['cherry']]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'once the consumer removes the focused tag, focus moves to the next tag, else the previous',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Delete');
        // Focus stays until the item leaves `items`.
        await pause(100);
        expect(focusedKey(mounted)).toBe('banana');
        let items = without(FRUIT, 'banana');
        await mounted.setProps({ items });
        await expect.poll(() => focusedKey(mounted)).toBe('cherry');
        expect(mounted.state().focusedKey).toBe('cherry');

        await keyboard.press('End');
        await keyboard.press('Backspace');
        items = without(items, 'date');
        await mounted.setProps({ items });
        await expect.poll(() => focusedKey(mounted)).toBe('cherry');
        expect(removals(mounted)).toEqual([['banana'], ['date']]);
      },
      PHASE,
    );

    scenario(
      'focus on the remove part when its tag goes moves to the next tag',
      async ({ mount }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        // A screen reader can move focus to the button and click it.
        const remove = removePart(mounted, 'banana');
        remove.focus();
        remove.click();
        expect(removals(mounted)).toEqual([['banana']]);
        await mounted.setProps({ items: without(FRUIT, 'banana') });
        await expect.poll(() => focusedKey(mounted)).toBe('cherry');
      },
      PHASE,
    );

    scenario(
      'an enabled tag takes focus before a disabled one',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            allowsRemoving: true,
            disabledKeys: ['cherry'],
          },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Delete');
        await mounted.setProps({ items: without(FRUIT, 'banana') });
        await expect.poll(() => focusedKey(mounted)).toBe('date');
      },
      PHASE,
    );

    scenario(
      'the last tag removed leaves focus on the list, now an empty group',
      async ({ mount, keyboard }) => {
        const items = FRUIT.slice(0, 1);
        const mounted = await mount({
          template: between(fruit({ items })),
          props: { items, allowsRemoving: true },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('Delete');
        expect(removals(mounted)).toEqual([['apple']]);
        await mounted.setProps({ items: [] });
        const list = mounted.part('list');
        await expect.poll(() => activeElement(mounted)).toBe(list);
        expect(list.getAttribute('role')).toBe('group');
        expect(list.getAttribute('tabindex')).toBe('0');
        expect(mounted.state()).toMatchObject({
          isEmpty: true,
          focusedKey: null,
          isFocusWithin: true,
        });
      },
      PHASE,
    );

    scenario(
      'a removal is announced politely once the tag has left items',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Delete');
        await settle();
        expect(await heardOf(heard, 'Banana')).toEqual([]);
        await mounted.setProps({ items: without(FRUIT, 'banana') });
        await expect
          .poll(() => heardOf(heard, 'Removed'))
          .toEqual(['polite: Removed Banana']);
        await settle();
        expect(await heardOf(heard, 'Removed')).toEqual([
          'polite: Removed Banana',
        ]);
      },
      PHASE,
    );

    scenario(
      'removeAnnouncement words the announcement',
      async ({ mount, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            allowsRemoving: true,
            removeAnnouncement: (labels) => `${labels.join(', ')} entfernt`,
          },
          events: EVENTS,
        });
        removePart(mounted, 'cherry').click();
        await mounted.setProps({ items: without(FRUIT, 'cherry') });
        await expect
          .poll(() => heardOf(heard, 'entfernt'))
          .toEqual(['polite: Cherry entfernt']);
      },
      PHASE,
    );

    scenario(
      'nothing is announced for a request the consumer refused, or a removal the consumer made on its own',
      async ({ mount, listen }) => {
        const heard = await listen();
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
          events: EVENTS,
        });
        removePart(mounted, 'banana').click();
        expect(removals(mounted)).toEqual([['banana']]);
        // The next change of items keeps Banana: the request is forgotten.
        const grown = [
          ...FRUIT,
          { key: 'elderberry', textValue: 'Elderberry' },
        ];
        await mounted.setProps({ items: grown });
        await mounted.setProps({ items: without(grown, 'banana') });
        await mounted.setProps({ items: without(grown, 'banana', 'date') });
        await settle();
        expect(await heardOf(heard, 'Removed')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a removable tag is described by the hint after keyboard input, not after a pointer',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
        });
        await tabIn(mounted, keyboard);
        expect(referencedText(tag(mounted, 'apple'), 'aria-describedby')).toBe(
          HINT,
        );
        await pointer.click(tag(mounted, 'banana'));
        expect(
          referencedText(tag(mounted, 'banana'), 'aria-describedby'),
        ).not.toContain(HINT);
        await keyboard.press('ArrowRight');
        expect(referencedText(tag(mounted, 'cherry'), 'aria-describedby')).toBe(
          HINT,
        );
      },
      PHASE,
    );

    scenario(
      'the hint goes after the tagDescription, follows removeDescription, and is left out for tags that cannot be removed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(
            fruit({
              content: (item) => [
                item.textValue!,
                h(
                  'span',
                  { part: 'tagDescription', 'data-key': item.key },
                  'Picked today',
                ),
              ],
            }),
          ),
          props: { items: FRUIT, allowsRemoving: true, disabledKeys: ['date'] },
        });
        await tabIn(mounted, keyboard);
        expect(referencedText(tag(mounted, 'apple'), 'aria-describedby')).toBe(
          `Picked today ${HINT}`,
        );
        expect(referencedText(tag(mounted, 'date'), 'aria-describedby')).toBe(
          'Picked today',
        );
        await mounted.setProps({ removeDescription: 'Entf drücken' });
        expect(referencedText(tag(mounted, 'apple'), 'aria-describedby')).toBe(
          'Picked today Entf drücken',
        );
        await mounted.setProps({ removeDescription: '' });
        expect(referencedText(tag(mounted, 'apple'), 'aria-describedby')).toBe(
          'Picked today',
        );
        await mounted.setProps({ removeDescription: HINT, isReadOnly: true });
        expect(referencedText(tag(mounted, 'apple'), 'aria-describedby')).toBe(
          'Picked today',
        );
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'Tab enters at the first tag, returns to the tag focused last, and leaves the group in one step',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
        });
        await tabIn(mounted, keyboard);
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('ArrowRight');
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        await keyboard.tab({ isBackward: true });
        expect(focusedKey(mounted)).toBe('banana');
        await keyboard.tab({ isBackward: true });
        expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
      },
      PHASE,
    );

    scenario(
      'before any focus, Tab enters at the first selected tag',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            selectionMode: 'multiple',
            defaultValue: ['date', 'cherry'],
          },
        });
        expect(mounted.state().focusedKey).toBe('cherry');
        await tabIn(mounted, keyboard);
        expect(focusedKey(mounted)).toBe('cherry');
      },
      PHASE,
    );

    scenario(
      'ArrowRight and ArrowDown focus the next tag, ArrowLeft and ArrowUp the previous, wrapping at the ends',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT },
        });
        await tabIn(mounted, keyboard);
        const keys = watchKeys(mounted);
        await keyboard.press('ArrowRight');
        expect(focusedKey(mounted)).toBe('banana');
        await keyboard.press('ArrowDown');
        expect(focusedKey(mounted)).toBe('cherry');
        await keyboard.press('ArrowLeft');
        expect(focusedKey(mounted)).toBe('banana');
        await keyboard.press('ArrowUp');
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('ArrowLeft');
        expect(focusedKey(mounted)).toBe('date');
        await keyboard.press('ArrowDown');
        expect(focusedKey(mounted)).toBe('apple');
        keys.stop();
        for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
          expect(keys.prevented[key], key).toBe(true);
        }
        expect(tabStops(mounted)).toEqual(['0', '-1', '-1', '-1']);
      },
      PHASE,
    );

    scenario(
      'with shouldFocusWrap off, the arrows stop at the ends',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, shouldFocusWrap: false },
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowLeft');
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('End');
        await keyboard.press('ArrowRight');
        expect(focusedKey(mounted)).toBe('date');
      },
      PHASE,
    );

    scenario(
      'right to left, ArrowLeft focuses the next tag and ArrowRight the previous',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit({ root: { dir: 'rtl' } })),
          props: { items: FRUIT },
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowLeft');
        expect(focusedKey(mounted)).toBe('banana');
        await keyboard.press('ArrowRight');
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('ArrowDown');
        expect(focusedKey(mounted)).toBe('banana');
      },
      PHASE,
    );

    scenario(
      'Home and End focus the first and last tag; the arrows reach disabled tags',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, disabledKeys: ['date', 'banana'] },
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('End');
        expect(focusedKey(mounted)).toBe('date');
        expect(tag(mounted, 'date').getAttribute('aria-disabled')).toBe('true');
        await keyboard.press('Home');
        expect(focusedKey(mounted)).toBe('apple');
        await keyboard.press('ArrowRight');
        expect(focusedKey(mounted)).toBe('banana');
      },
      PHASE,
    );

    scenario(
      'typing focuses the next tag whose text starts with it and selects nothing; Space within a second joins the query',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, selectionMode: 'multiple' },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        await keyboard.press('c');
        expect(focusedKey(mounted)).toBe('cherry');
        await keyboard.press('Space');
        expect(selectedKeys(mounted)).toEqual([]);
        expect(changes(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Escape, Page Up and Page Down pass and move nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            selectionMode: 'multiple',
            defaultValue: ['apple'],
          },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        const keys = watchKeys(mounted);
        await keyboard.press('Escape');
        await keyboard.press('PageDown');
        await keyboard.press('PageUp');
        keys.stop();
        for (const key of ['Escape', 'PageDown', 'PageUp']) {
          expect(keys.prevented[key], key).toBe(false);
        }
        expect(focusedKey(mounted)).toBe('apple');
        expect(selectedKeys(mounted)).toEqual(['apple']);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('pointer and touch', () => {
    scenario(
      'a press focuses the tag on pointer down and selects on release over it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, selectionMode: 'single' },
          events: EVENTS,
        });
        const banana = tag(mounted, 'banana');
        await pointer.down(banana);
        expect(focusedKey(mounted)).toBe('banana');
        expect(banana.hasAttribute('data-pressed')).toBe(true);
        expect(banana.hasAttribute('data-focus-visible')).toBe(false);
        expect(selectedKeys(mounted)).toEqual([]);
        await pointer.up();
        await expect.poll(() => selectedKeys(mounted)).toEqual(['banana']);
        expect(banana.hasAttribute('data-pressed')).toBe(false);
        expect(actions(mounted)).toEqual(['banana']);
        expect(tabStops(mounted)).toEqual(['-1', '0', '-1', '-1']);
      },
      PHASE,
    );

    scenario(
      'a press released over another tag selects nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, selectionMode: 'single' },
          events: EVENTS,
        });
        await pointer.down(tag(mounted, 'apple'));
        await pointer.move(tag(mounted, 'cherry'));
        await pointer.up();
        await pause(100);
        expect(selectedKeys(mounted)).toEqual([]);
        expect(changes(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a screen reader click selects and reports action',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, selectionMode: 'multiple' },
          events: EVENTS,
        });
        tag(mounted, 'cherry').click();
        expect(selectedKeys(mounted)).toEqual(['cherry']);
        expect(actions(mounted)).toEqual(['cherry']);
      },
      PHASE,
    );

    scenario(
      'hover marks the tag and the remove part under the pointer, never a disabled tag',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, allowsRemoving: true, disabledKeys: ['date'] },
        });
        const banana = tag(mounted, 'banana');
        await pointer.move(banana);
        expect(banana.hasAttribute('data-hovered')).toBe(true);
        await pointer.move(removePart(mounted, 'banana'));
        expect(removePart(mounted, 'banana').hasAttribute('data-hovered')).toBe(
          true,
        );
        await pointer.move(tag(mounted, 'date'));
        expect(banana.hasAttribute('data-hovered')).toBe(false);
        expect(tag(mounted, 'date').hasAttribute('data-hovered')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a tap focuses the tag on release and selects it',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, selectionMode: 'single' },
          events: EVENTS,
        });
        const banana = tag(mounted, 'banana');
        await touch.down(banana);
        expect(focusedKey(mounted)).toBe(null);
        await touch.up();
        await expect.poll(() => focusedKey(mounted)).toBe('banana');
        await expect.poll(() => selectedKeys(mounted)).toEqual(['banana']);
        expect(banana.hasAttribute('data-hovered')).toBe(false);
      },
      TOUCH,
    );

    scenario(
      'a tap on the remove part asks to remove its tag',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: fruit(),
          props: {
            items: FRUIT,
            allowsRemoving: true,
            selectionMode: 'single',
          },
          events: EVENTS,
        });
        await touch.tap(removePart(mounted, 'apple'));
        await expect.poll(() => removals(mounted)).toEqual([['apple']]);
        expect(selectedKeys(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
      },
      TOUCH,
    );
  });

  group('states', () => {
    scenario(
      'a disabled tag: aria-disabled and data-disabled, still focusable',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, disabledKeys: ['banana'] },
        });
        const banana = tag(mounted, 'banana');
        expect(banana.getAttribute('aria-disabled')).toBe('true');
        expect(banana.hasAttribute('data-disabled')).toBe(true);
        expect(banana.getAttribute('tabindex')).toBe('-1');
        expect(tag(mounted, 'apple').hasAttribute('aria-disabled')).toBe(false);
        expectOnEveryPart(mounted, 'data-disabled', false);
      },
      PHASE,
    );

    scenario(
      'a disabled group: aria-disabled on the list and every tag, no tab stop, data-disabled on every part',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, isDisabled: true, isInvalid: true },
          events: EVENTS,
        });
        const list = mounted.part('list');
        expect(list.getAttribute('aria-disabled')).toBe('true');
        expect(list.getAttribute('tabindex')).not.toBe('0');
        for (const element of mounted.parts('tag')) {
          expect(element.getAttribute('aria-disabled')).toBe('true');
          expect(element.hasAttribute('tabindex')).toBe(false);
        }
        expectOnEveryPart(mounted, 'data-disabled', true);
        expect(mounted.part('error').hidden).toBe(true);
        await tabIn(mounted, keyboard);
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
        expect(mounted.state().isDisabled).toBe(true);
      },
      PHASE,
    );

    scenario(
      'read-only: aria-readonly on the list; focus moves; nothing is selected and no action is reported',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            isReadOnly: true,
            selectionMode: 'multiple',
            defaultValue: ['banana'],
          },
          events: EVENTS,
        });
        expect(mounted.part('list').getAttribute('aria-readonly')).toBe('true');
        expectOnEveryPart(mounted, 'data-readonly', true);
        await tabIn(mounted, keyboard);
        expect(focusedKey(mounted)).toBe('banana');
        await keyboard.press('ArrowRight');
        expect(focusedKey(mounted)).toBe('cherry');
        await keyboard.press('Space');
        await keyboard.press('Enter');
        await pointer.click(tag(mounted, 'apple'));
        expect(focusedKey(mounted)).toBe('apple');
        expect(selectedKeys(mounted)).toEqual(['banana']);
        expect(changes(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'invalid: the error is shown and describes the list, without aria-invalid',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit({ hasDescription: true }),
          props: { items: FRUIT, isInvalid: true },
        });
        const list = mounted.part('list');
        const error = mounted.part('error');
        expect(error.hidden).toBe(false);
        expect(idList(list, 'aria-describedby')).toEqual([
          mounted.part('description').id,
          error.id,
        ]);
        expect(list.hasAttribute('aria-invalid')).toBe(false);
        expect(list.hasAttribute('aria-required')).toBe(false);
        expectOnEveryPart(mounted, 'data-invalid', true);
        expect(mounted.state()).toMatchObject({
          isInvalid: true,
          isErrorShown: true,
        });
      },
      PHASE,
    );
  });

  group('empty', () => {
    scenario(
      'an empty list is a group, a tab stop, described by the empty part',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit({ items: [] })),
          props: {
            items: [],
            selectionMode: 'multiple',
            isReadOnly: true,
          },
        });
        const list = mounted.part('list');
        const empty = mounted.part('empty');
        expect(list.getAttribute('role')).toBe('group');
        expect(list.getAttribute('tabindex')).toBe('0');
        expect(empty.hidden).toBe(false);
        expect(idList(list, 'aria-describedby')).toContain(empty.id);
        // A group takes neither.
        expect(list.hasAttribute('aria-multiselectable')).toBe(false);
        expect(list.hasAttribute('aria-readonly')).toBe(false);
        expectOnEveryPart(mounted, 'data-empty', true);
        expect(mounted.state().isEmpty).toBe(true);
        await tabIn(mounted, keyboard);
        expect(activeElement(mounted)).toBe(list);

        await mounted.setProps({ items: FRUIT.slice(0, 1) });
        expect(list.getAttribute('role')).toBe('grid');
        expect(empty.hidden).toBe(true);
        expect(idList(list, 'aria-describedby')).not.toContain(empty.id);
        expectOnEveryPart(mounted, 'data-empty', false);
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'focus on the list itself goes on to the tab stop',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: {
            items: FRUIT,
            selectionMode: 'single',
            defaultValue: ['cherry'],
          },
        });
        mounted.part('list').focus();
        await expect.poll(() => focusedKey(mounted)).toBe('cherry');
      },
      PHASE,
    );

    scenario(
      'focus within and focus visible: on the named parts and the focused tag, and focusChange in and out',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT },
          events: EVENTS,
        });
        await tabIn(mounted, keyboard);
        const apple = tag(mounted, 'apple');
        expect(apple.hasAttribute('data-focused')).toBe(true);
        expect(apple.hasAttribute('data-focus-visible')).toBe(true);
        expectOnEveryPart(mounted, 'data-focus-within', true);
        expectOnEveryPart(mounted, 'data-focus-visible', true);
        expect(mounted.state()).toMatchObject({
          isFocusWithin: true,
          isFocusVisible: true,
          focusedKey: 'apple',
        });
        await keyboard.press('ArrowRight');
        expect(apple.hasAttribute('data-focused')).toBe(false);
        expect(tag(mounted, 'banana').hasAttribute('data-focused')).toBe(true);
        await pointer.click(tag(mounted, 'cherry'));
        expect(tag(mounted, 'cherry').hasAttribute('data-focus-visible')).toBe(
          false,
        );
        expectOnEveryPart(mounted, 'data-focus-visible', false);
        await keyboard.tab();
        expectOnEveryPart(mounted, 'data-focus-within', false);
        expect(details(mounted, 'focusChange')).toEqual([true, false]);
        expect(mounted.state().focusedKey).toBe('cherry');
      },
      PHASE,
    );
  });

  group('state', () => {
    scenario(
      'public state follows props, selection and focus',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT },
        });
        expect(mounted.state()).toEqual({
          value: [],
          selectionMode: 'none',
          focusedKey: 'apple',
          isEmpty: false,
          isDisabled: false,
          isReadOnly: false,
          isInvalid: false,
          isErrorShown: false,
          isFocusWithin: false,
          isFocusVisible: false,
        });
        await mounted.setProps({ selectionMode: 'multiple' });
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Space');
        expect(mounted.state()).toMatchObject({
          value: ['banana'],
          selectionMode: 'multiple',
          focusedKey: 'banana',
          isFocusWithin: true,
          isFocusVisible: true,
        });
      },
      PHASE,
    );

    scenario(
      'focus, hover, presses, uncontrolled selection and removal requests never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: {
            items: FRUIT,
            selectionMode: 'multiple',
            allowsRemoving: true,
          },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        await tabIn(mounted, keyboard);
        await keyboard.press('ArrowRight');
        await keyboard.press('Space');
        await keyboard.press('d');
        await keyboard.press('Delete');
        await pointer.move(tag(mounted, 'apple'));
        await pointer.click(tag(mounted, 'apple'));
        await pointer.click(removePart(mounted, 'cherry'));
        await keyboard.tab();
        expect(changes(mounted)).toHaveLength(2);
        expect(removals(mounted)).toEqual([['date'], ['cherry']]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the grid with its label, and each tag as a row',
      async ({ mount, spoken }) => {
        await mount({ template: fruit(), props: { items: FRUIT } });
        const phrases = await spoken();
        expect(phrases).toContain('grid, Fruit');
        expect(phrases).toContain('row, Apple');
        expect(phrases).toContain('row, Date');
      },
      PHASE,
    );

    scenario(
      'reads a multi-selectable grid and each tag selected or not',
      async ({ mount, spoken }) => {
        await mount({
          template: fruit(),
          props: {
            items: FRUIT,
            selectionMode: 'multiple',
            defaultValue: ['banana'],
          },
        });
        const phrases = await spoken();
        expect(phrases).toContain('grid, Fruit, multi-selectable');
        expect(phrases).toContain('row, Banana, selected');
        expect(phrases).toContain('row, Cherry, not selected');
      },
      PHASE,
    );

    scenario(
      'reads the description, or the error while shown',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: fruit({ hasDescription: true }),
          props: { items: FRUIT },
        });
        expect(await spoken()).toContain('grid, Fruit, Pick some');
        await mounted.setProps({ isInvalid: true });
        expect(await spoken()).toContain(
          'grid, Fruit, Pick some Pick at most two',
        );
      },
      PHASE,
    );

    scenario(
      'reads read-only and disabled groups, and disabled tags',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, isReadOnly: true, disabledKeys: ['cherry'] },
        });
        let phrases = await spoken();
        expect(phrases).toContain('grid, Fruit, read only');
        expect(phrases).toContain('row, Cherry, disabled');
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        phrases = await spoken();
        expect(phrases).toContain('grid, Fruit, disabled');
        expect(phrases).toContain('row, Apple, disabled');
      },
      PHASE,
    );

    scenario(
      'reads the remove part with its tag, and the hint on a removable tag after a key',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, allowsRemoving: true },
        });
        await tabIn(mounted, keyboard);
        const phrases = await spoken();
        expect(phrases).toContain(`row, Apple, ${HINT}`);
        expect(phrases).toContain('button, Remove Apple');
        expect(
          phrases.some((phrase) => phrase.startsWith('row, Apple Remove')),
        ).toBe(false);
      },
      PHASE,
    );

    scenario(
      'reads a tag by its tagLabel, described by its tagDescription',
      async ({ mount, spoken }) => {
        await mount({
          template: fruit({
            hasRemove: false,
            content: (item) => [
              h(
                'span',
                { part: 'tagLabel', 'data-key': item.key },
                item.textValue!,
              ),
              ' ',
              h(
                'span',
                { part: 'tagDescription', 'data-key': item.key },
                'Picked today',
              ),
            ],
          }),
          props: { items: FRUIT },
        });
        expect(await spoken()).toContain('row, Apple, Picked today');
      },
      PHASE,
    );

    scenario(
      'reads an empty list as a group, with the empty part',
      async ({ mount, spoken }) => {
        await mount({ template: fruit({ items: [] }), props: { items: [] } });
        expect(await spoken()).toContain('group, Fruit, No fruit');
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    /** The page's tag groups an agent sees under `label`. */
    const listed = (label: string) =>
      createAgent()
        .snapshot()
        .filter(
          (entry) =>
            entry.component === 'tag-group' &&
            entry.label === label &&
            !entry.offPage,
        );

    scenario(
      'lists the group as a tag group with its tags, remove when removable, and its value once selectable',
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, allowsRemoving: true },
        });
        const [entry, ...others] = listed('Fruit');
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'tag-group',
          label: 'Fruit',
          items: [
            { value: 'apple', label: 'Apple' },
            { value: 'banana', label: 'Banana' },
            { value: 'cherry', label: 'Cherry' },
            { value: 'date', label: 'Date' },
          ],
          actions: ['remove'],
        });
        expect(entry).not.toHaveProperty('value');
        await mounted.setProps({
          selectionMode: 'multiple',
          defaultValue: ['banana'],
        });
        expect(listed('Fruit')[0]).toMatchObject({
          value: ['banana'],
          multiple: true,
          actions: ['setValue', 'clear', 'remove'],
        });
      },
      PHASE,
    );

    scenario(
      "takes an agent's remove through Delete's path, rendering nothing; a disabled tag refuses it",
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, allowsRemoving: true, disabledKeys: ['date'] },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        const result = await createAgent().act({
          steps: [{ ref: 'Fruit', action: 'remove', args: ['Banana'] }],
        });
        expect(result.error).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(removals(mounted)).toEqual([['banana']]);
        expect(mounted.renderCount()).toBe(renders);

        const refused = await createAgent().act({
          steps: [{ ref: 'Fruit', action: 'remove', args: ['Date'] }],
        });
        expect(refused.ok).toBe(false);
        await mounted.setProps({ isReadOnly: true });
        expect(listed('Fruit')[0]).toMatchObject({
          disabled: true,
          actions: [],
        });
        const readOnly = await createAgent().act({
          steps: [{ ref: 'Fruit', action: 'remove', args: ['Apple'] }],
        });
        expect(readOnly.ok).toBe(false);
        expect(removals(mounted)).toEqual([['banana']]);
      },
      PHASE,
    );

    scenario(
      "takes an agent's setValue and clear as a person's selection; single mode reports one key, as Listbox",
      async ({ mount }) => {
        const mounted = await mount({
          template: fruit(),
          props: { items: FRUIT, selectionMode: 'single' },
          events: EVENTS,
        });
        const [entry] = listed('Fruit');
        expect(entry).toMatchObject({
          value: null,
          actions: ['setValue', 'clear'],
        });
        // The bridge leaves `multiple` out while it is false.
        expect(entry).not.toHaveProperty('multiple');
        const result = await createAgent().act({
          steps: [{ ref: 'Fruit', action: 'setValue', args: ['Cherry'] }],
        });
        expect(result.error).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(changes(mounted)).toEqual([['cherry']]);
        expect(selectedKeys(mounted)).toEqual(['cherry']);
        expect(listed('Fruit')[0]).toMatchObject({ value: 'cherry' });
        const cleared = await createAgent().act({
          steps: [{ ref: 'Fruit', action: 'clear' }],
        });
        expect(cleared.ok).toBe(true);
        expect(changes(mounted)).toEqual([['cherry'], []]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the group and its first tag, and an arrow the next',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            entered: /Apple row Fruit table/,
            next: /Banana row Fruit table/,
          },
          nvda: {
            entered: /Fruit, table\. Apple, row, not selected/,
            next: /Banana, row, not selected/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: between(fruit()),
          props: { items: FRUIT, selectionMode: 'multiple' },
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.entered);
        await screenReader.press('ArrowRight');
        expect.soft(await screenReader.spoken()).toMatch(heard.next);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
