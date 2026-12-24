/**
 * CommandList conformance, from the CommandPalette spec approved by @tenphi
 * on 2026-12-24 (`packages/core/src/components/command-palette/spec.md`),
 * the first of its Build steps: a search field over a menu that is always
 * shown and never takes focus. Its parts and names; the filter; running a
 * command from Enter, a press, a tap or a screen reader; links; pending
 * actions; loading and the announced count; the states; the text in a form;
 * public state, render counts, spoken output, virtualization and the agent
 * bridge. The highlight has a suite of its own
 * (`./highlight.conformance.ts`).
 *
 * Phase 48. Every scenario passes `items`; reading them from markup is the
 * element's own test.
 */

import { createAgent } from '@uniaria/core/agent';
import { VIRTUALIZER, defineConformance, h, rows } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  IDLE_ITEM,
  PENDING_ITEM,
  activeElement,
  byId,
  chord,
  deferred,
  details,
  heardOf,
  pause,
  pendingAttributes,
  referencedText,
  typeText,
  watchKeys,
  watchLinkClicks,
} from '../menu/fixtures';
import {
  COMMANDS,
  EVENTS,
  GROUPED,
  KEYS,
  LINKS,
  PAGES_PHASE,
  PHASE,
  highlighted,
  input,
  item,
  list,
  part,
  retype,
  sendKey,
  shownKeys,
  told,
} from './fixtures';
import type { MountedList } from './fixtures';
import type { CommandItem, CommandListProps, CommandListState } from './types';

const TOUCH = { ...PHASE, needs: ['touch'] } as const;
const READER = { ...PHASE, needs: ['screenReader'] } as const;

/**
 * `page` and `pageName` in the public state (spec, Pages; the third build
 * step): the exact public-state scenario lists them, so it waits for the
 * phase the pages' scenarios run at (`./pages.conformance.ts`).
 */
const PAGES_STATE = PAGES_PHASE;

/** The parts that carry the state attributes. */
const PARTS = ['root', 'label', 'input', 'list', 'empty'];

const actions = (mounted: MountedList) => details(mounted, 'action');
const texts = (mounted: MountedList) => details(mounted, 'inputChange');

/** A state attribute is on every named part, or on none. */
function expectOnEveryPart(
  mounted: MountedList,
  attribute: string,
  isPresent: boolean,
): void {
  for (const name of PARTS) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(isPresent);
  }
}

/** A thousand commands, for a virtualized list. */
const THOUSAND: readonly CommandItem[] = Array.from(
  { length: 1000 },
  (_, index) => ({ key: `item-${index}`, textValue: `Item ${index}` }),
);

const VIRTUAL = {
  items: THOUSAND,
  virtualizer: VIRTUALIZER,
  itemSize: 24,
} as const;

/** Rows from `renderedKeys`, as a virtualized list's consumer renders them. */
const virtualList = () =>
  list({
    hasScroller: true,
    rows: [
      rows(({ keys }) =>
        keys.map((key) =>
          h(
            'div',
            { part: 'item', 'data-key': key, class: 'mc-item' },
            key.replace('item-', 'Item '),
          ),
        ),
      ),
    ],
  });

export const commandListConformance = defineConformance<
  CommandListProps,
  CommandListState
>('command-list', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'the field controls the list and is no combo box; the label names both',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        const field = input(mounted);
        const menu = mounted.part('list');
        const label = mounted.part('label') as HTMLLabelElement;
        for (const name of ['role', 'aria-expanded', 'aria-haspopup']) {
          expect(field.hasAttribute(name), name).toBe(false);
        }
        expect(field.getAttribute('aria-autocomplete')).toBe('list');
        expect(field.getAttribute('aria-controls')).toBe(menu.id);
        expect(field.hasAttribute('aria-activedescendant')).toBe(false);
        expect(field.getAttribute('enterkeyhint')).toBe('go');
        expect(field.getAttribute('autocomplete')).toBe('off');
        expect(field.getAttribute('autocorrect')).toBe('off');
        expect(field.getAttribute('spellcheck')).toBe('false');
        expect(menu.getAttribute('role')).toBe('menu');
        expect(menu.getAttribute('tabindex')).toBe('-1');
        expect(menu.hasAttribute('aria-busy')).toBe(false);
        expect(label.htmlFor).toBe(field.id);
        expect(referencedText(menu, 'aria-labelledby')).toBe('Search commands');
        expect(field.labels).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'every command is a menu item with an id of its own, out of the tab order and never selected',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        const items = mounted.parts('item');
        expect(items.map((each) => each.dataset.key)).toEqual(KEYS);
        for (const each of items) {
          expect(each.getAttribute('role')).toBe('menuitem');
          expect(each.hasAttribute('aria-selected')).toBe(false);
          expect(each.hasAttribute('aria-checked')).toBe(false);
          expect(each.tabIndex).toBe(-1);
        }
        expect(new Set(items.map((each) => each.id)).size).toBe(6);
        const print = item(mounted, 'print');
        expect(print.getAttribute('aria-disabled')).toBe('true');
        expect(print.hasAttribute('data-disabled')).toBe(true);
        expect(item(mounted, 'rename').hasAttribute('aria-disabled')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'labelledBy names the field and the list without a label; inputId and listId name the parts',
      async ({ mount }) => {
        const mounted = await mount({
          template: [
            h('h2', { id: 'commands-title' }, 'Commands'),
            ...list({ hasLabel: false }),
          ],
          props: {
            items: COMMANDS,
            labelledBy: 'commands-title',
            inputId: 'command-field',
            listId: 'command-menu',
          },
        });
        const field = input(mounted);
        const menu = mounted.part('list');
        expect(referencedText(field, 'aria-labelledby')).toBe('Commands');
        expect(referencedText(menu, 'aria-labelledby')).toBe('Commands');
        expect(field.id).toBe('command-field');
        expect(menu.id).toBe('command-menu');
        expect(field.getAttribute('aria-controls')).toBe('command-menu');
        for (const each of mounted.parts('item')) {
          expect(each.id.startsWith('command-menu')).toBe(true);
        }
      },
      PHASE,
    );

    scenario(
      "a command's label names it, its description and its shortcut's spoken form describe it, as a menu item's do",
      async ({ mount }) => {
        const items: CommandItem[] = [
          { key: 'rename', textValue: 'Rename', shortcut: 'shift+r' },
          { key: 'move', textValue: 'Move' },
        ];
        const mounted = await mount({
          template: list({
            items,
            detailed: ['rename'],
            descriptions: { rename: 'The file only' },
            shortcuts: { rename: '⇧R' },
          }),
          props: { items },
        });
        const rename = item(mounted, 'rename');
        expect(referencedText(rename, 'aria-labelledby')).toBe('Rename');
        expect(referencedText(rename, 'aria-describedby')).toBe(
          'The file only | Shift R',
        );
        expect(rename.getAttribute('aria-keyshortcuts')).toBe('Shift+R');
        expect(
          part(mounted, 'itemShortcut', 'rename').getAttribute('aria-hidden'),
        ).toBe('true');
        const move = item(mounted, 'move');
        for (const name of [
          'aria-labelledby',
          'aria-describedby',
          'aria-keyshortcuts',
        ]) {
          expect(move.hasAttribute(name), name).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'the extras of a command describe it',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({
            rows: [
              h(
                'div',
                { part: 'item', 'data-key': 'inbox', class: 'mc-item' },
                h('span', { part: 'itemLabel', 'data-key': 'inbox' }, 'Inbox'),
                h('span', { part: 'itemExtras', 'data-key': 'inbox' }, '4 new'),
              ),
            ],
          }),
          props: { items: [{ key: 'inbox', textValue: 'Inbox' }] },
        });
        const inbox = item(mounted, 'inbox');
        expect(referencedText(inbox, 'aria-labelledby')).toBe('Inbox');
        expect(referencedText(inbox, 'aria-describedby')).toBe('4 new');
      },
      PHASE,
    );

    scenario(
      'a group is named by its label, and hidden with it once none of its commands match',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: GROUPED }),
          props: { items: GROUPED },
        });
        const file = part(mounted, 'group', 'file');
        expect(file.getAttribute('role')).toBe('group');
        expect(referencedText(file, 'aria-labelledby')).toBe('File');
        expect(part(mounted, 'groupLabel', 'file').getAttribute('role')).toBe(
          'presentation',
        );
        input(mounted).focus();
        await typeText(keyboard, 'zoom');
        expect(file.hidden).toBe(true);
        expect(part(mounted, 'group', 'view').hidden).toBe(false);
        expect(shownKeys(mounted).filter((key) => key === 'zoom')).toEqual([
          'zoom',
        ]);
        expect(mounted.state()).toMatchObject({
          renderedKeys: ['zoom'],
          renderedSections: ['view'],
        });
        await retype(mounted, keyboard, '');
        expect(file.hidden).toBe(false);
      },
      PHASE,
    );

    scenario(
      'the root is optional, and so is the wrapper: a press on the wrapper brings focus to the field',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list({ hasRoot: false, hasWrapper: true }),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'prefix'));
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(details(mounted, 'focusChange')).toEqual([true]);
        for (const name of ['wrapper', 'input', 'list']) {
          expect(mounted.part(name).hasAttribute('data-focus-within')).toBe(
            true,
          );
        }
      },
      PHASE,
    );

    scenario(
      'the empty part shows while nothing matches, and describes the list',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        const empty = mounted.part('empty');
        const menu = mounted.part('list');
        expect(empty.hidden).toBe(true);
        expect(menu.hasAttribute('aria-describedby')).toBe(false);
        expectOnEveryPart(mounted, 'data-empty', false);
        input(mounted).focus();
        await typeText(keyboard, 'zz');
        expect(empty.hidden).toBe(false);
        expect(menu.getAttribute('aria-describedby')).toBe(empty.id);
        expectOnEveryPart(mounted, 'data-empty', true);
        expect(mounted.state().isEmpty).toBe(true);
      },
      PHASE,
    );

    scenario(
      'items of any shape are read through the accessors',
      async ({ mount, keyboard }) => {
        interface Entry {
          id: string;
          title: string;
          off?: boolean;
          url?: string;
          keys?: string;
          words?: string[];
          list?: Entry[];
        }
        const entries: Entry[] = [
          {
            id: 'app',
            title: 'App',
            list: [
              { id: 'quit', title: 'Quit', off: true },
              { id: 'site', title: 'Site', url: '#site' },
              { id: 'dark', title: 'Dark', keys: 'shift+d', words: ['theme'] },
            ],
          },
        ];
        const read =
          <T>(get: (entry: Entry) => T) =>
          (entry: never) =>
            get(entry);
        const mounted = await mount({
          template: list({
            items: [
              {
                key: 'app',
                textValue: 'App',
                items: [
                  { key: 'quit', textValue: 'Quit' },
                  { key: 'site', textValue: 'Site', href: '#site' },
                  { key: 'dark', textValue: 'Dark' },
                ],
              },
            ],
          }),
          props: {
            items: entries,
            getKey: read((entry) => entry.id),
            getTextValue: read((entry) => entry.title),
            isItemDisabled: read((entry) => entry.off === true),
            getChildren: read((entry) => entry.list),
            getHref: read((entry) => entry.url),
            getShortcut: read((entry) => entry.keys),
            getKeywords: read((entry) => entry.words ?? []),
          },
        });
        expect(item(mounted, 'quit').getAttribute('aria-disabled')).toBe(
          'true',
        );
        expect(item(mounted, 'site').getAttribute('href')).toBe('#site');
        expect(item(mounted, 'dark').getAttribute('aria-keyshortcuts')).toBe(
          'Shift+D',
        );
        input(mounted).focus();
        expect(highlighted(mounted)).toBe('site');
        await typeText(keyboard, 'theme');
        expect(shownKeys(mounted)).toEqual(['dark']);
      },
      PHASE,
    );
  });

  group('filtering', () => {
    scenario(
      'typing keeps the commands that contain the text, and marks where it matched',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({
            rows: COMMANDS.map(({ key, textValue }) =>
              h(
                'div',
                { part: 'item', 'data-key': key, class: 'mc-item' },
                h('span', { part: 'itemText', 'data-key': key }, textValue!),
              ),
            ),
          }),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        input(mounted).focus();
        await typeText(keyboard, 'NEW');
        expect(shownKeys(mounted)).toEqual(['new-file', 'new-folder']);
        const isMarked = (key: string) =>
          part(mounted, 'itemText', key).hasAttribute('data-matched');
        expect(isMarked('new-file')).toBe(true);
        expect(isMarked('rename')).toBe(false);
        expect(texts(mounted)).toEqual(['N', 'NE', 'NEW']);
        expect(mounted.state()).toMatchObject({
          inputValue: 'NEW',
          query: 'NEW',
          isFiltered: true,
          renderedKeys: ['new-file', 'new-folder'],
        });
      },
      PHASE,
    );

    scenario(
      'filter takes a mode, a function or false; fuzzy puts the best match first',
      async ({ mount, keyboard }) => {
        const items: CommandItem[] = [
          { key: 'annual', textValue: 'Annual profit' },
          { key: 'new-file', textValue: 'New file' },
        ];
        const mounted = await mount({
          template: list({
            rows: [
              rows(({ keys }) =>
                keys.map((key) =>
                  h(
                    'div',
                    { part: 'item', 'data-key': key, class: 'mc-item' },
                    items.find((each) => each.key === key)!.textValue!,
                  ),
                ),
              ),
            ],
          }),
          props: { items, filter: 'fuzzy' },
        });
        input(mounted).focus();
        await typeText(keyboard, 'nf');
        await expect
          .poll(() => mounted.state().renderedKeys)
          .toEqual(['new-file', 'annual']);
        expect(mounted.state().focusedKey).toBe('new-file');

        await mounted.setProps({ filter: 'startsWith' });
        await retype(mounted, keyboard, 'an');
        expect(mounted.state().renderedKeys).toEqual(['annual']);
        await mounted.setProps({
          filter: (text, typed) => text.length > typed.length + 9,
        });
        expect(mounted.state().renderedKeys).toEqual(['annual']);
        await mounted.setProps({ filter: false });
        expect(mounted.state()).toMatchObject({
          renderedKeys: ['annual', 'new-file'],
          isFiltered: false,
          query: '',
        });
      },
      PHASE,
    );

    scenario(
      'locale decides which letters are the same',
      async ({ mount, keyboard }) => {
        const items = [{ key: 'open', textValue: 'Öppna' }];
        const mounted = await mount({
          template: list({ items }),
          props: { items, locale: 'en' },
        });
        input(mounted).focus();
        await typeText(keyboard, 'o');
        expect(shownKeys(mounted)).toEqual(['open']);
        await mounted.setProps({ locale: 'sv' });
        expect(shownKeys(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'defaultInputValue filters from the start; an owner’s inputValue does as it changes',
      async ({ mount }) => {
        const seeded = await mount({
          template: list(),
          props: { items: COMMANDS, defaultInputValue: 'new' },
          events: EVENTS,
        });
        expect(input(seeded).value).toBe('new');
        expect(shownKeys(seeded)).toEqual(['new-file', 'new-folder']);
        expect(texts(seeded)).toEqual([]);

        const owned = await mount({
          template: list(),
          props: { items: COMMANDS, inputValue: 'bil' },
        });
        expect(shownKeys(owned)).toEqual(['billing']);
        await owned.setProps({ inputValue: 'theme' });
        expect(input(owned).value).toBe('theme');
        expect(shownKeys(owned)).toEqual(['theme']);
      },
      PHASE,
    );
  });

  group('running a command', () => {
    scenario(
      'Enter runs the highlighted command, once while held, and the text and the highlight stay',
      async ({ mount, keyboard, pointer }) => {
        const sources: string[] = [];
        const mounted = await mount({
          template: list(),
          props: {
            items: COMMANDS,
            onAction: (_key, details) => void sources.push(details.source),
          },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await typeText(keyboard, 'new');
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        expect(actions(mounted)).toEqual(['new-folder']);
        expect(sources).toEqual(['keyboard']);
        const repeat = sendKey(mounted, 'Enter', { repeat: true });
        expect(repeat.defaultPrevented).toBe(true);
        expect(actions(mounted)).toEqual(['new-folder']);
        expect(input(mounted).value).toBe('new');
        expect(highlighted(mounted)).toBe('new-folder');
        await keyboard.press('Enter');
        expect(actions(mounted)).toEqual(['new-folder', 'new-folder']);
      },
      PHASE,
    );

    scenario(
      'Enter never submits a form around the list, with nothing to run either',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ inForm: true }),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        let submits = 0;
        byId(mounted, 'form').addEventListener('submit', (event) => {
          event.preventDefault();
          submits++;
        });
        input(mounted).focus();
        await keyboard.press('Enter');
        await typeText(keyboard, 'print');
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await retype(mounted, keyboard, 'zz');
        await keyboard.press('Enter');
        await pause(50);
        expect(actions(mounted)).toEqual(['new-file']);
        expect(submits).toBe(0);
      },
      PHASE,
    );

    scenario(
      'Enter with a modifier on an action, a key an input method owns, and one a handler took are left alone',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        input(mounted).focus();
        for (const modifier of ['Shift', 'Control', 'Alt', 'Meta']) {
          const keys = watchKeys(mounted);
          await chord(keyboard, [modifier], 'Enter');
          keys.stop();
          expect(keys.prevented.Enter, modifier).toBe(false);
        }
        for (const key of ['Enter', 'ArrowDown', 'Escape']) {
          const sent = sendKey(mounted, key, { isComposing: true });
          expect(sent.defaultPrevented, key).toBe(false);
        }
        expect(mounted.state().focusedKey).toBe('new-file');
        mounted.container.addEventListener(
          'keydown',
          (event) => event.preventDefault(),
          { capture: true },
        );
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        expect(mounted.state().focusedKey).toBe('new-file');
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Space types a space and runs nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        input(mounted).focus();
        await keyboard.press('ArrowDown');
        await keyboard.press('Space');
        expect(input(mounted).value).toBe(' ');
        expect(shownKeys(mounted)).toEqual(KEYS);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a press runs a command and highlights it; focus stays in the field, or comes to it from elsewhere',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        byId(mounted, 'before').focus();
        await pointer.click(item(mounted, 'rename'));
        await expect.poll(() => actions(mounted)).toEqual(['rename']);
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(highlighted(mounted)).toBe('rename');
        await pointer.down(item(mounted, 'billing'));
        expect(item(mounted, 'billing').hasAttribute('data-pressed')).toBe(
          true,
        );
        expect(activeElement(mounted)).toBe(input(mounted));
        await pointer.up();
        await expect
          .poll(() => actions(mounted))
          .toEqual(['rename', 'billing']);
        expect(details(mounted, 'focusChange')).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'a disabled command runs nothing, from a press or Enter, and a press on it keeps focus in the field',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        input(mounted).focus();
        await pointer.click(item(mounted, 'print'));
        await pointer.moveOutside(mounted.part('root'));
        await typeText(keyboard, 'print');
        await keyboard.press('ArrowDown');
        expect(highlighted(mounted)).toBe('print');
        await keyboard.press('Enter');
        await pause(100);
        expect(actions(mounted)).toEqual([]);
        expect(activeElement(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      "a screen reader's click runs a command, without focus in the field",
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        item(mounted, 'billing').click();
        await expect.poll(() => actions(mounted)).toEqual(['billing']);
        expect(activeElement(mounted)).not.toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'touch: a tap runs a command and never brings focus to the field, so no keyboard opens',
      async ({ mount, touch }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        await touch.tap(item(mounted, 'rename'));
        await expect.poll(() => actions(mounted)).toEqual(['rename']);
        await pause(100);
        expect(activeElement(mounted)).not.toBe(input(mounted));
      },
      TOUCH,
    );
  });

  group('links', () => {
    scenario(
      'Enter opens the highlighted link through its own click, with the modifiers held; no action',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        const keys = watchKeys(mounted);
        const links = watchLinkClicks(mounted);
        await keyboard.press('Enter');
        await keyboard.press('ArrowDown');
        await chord(keyboard, ['Shift'], 'Enter');
        links.stop();
        keys.stop();
        expect(keys.prevented.Enter).toBe(true);
        expect(links.clicks).toMatchObject([
          { key: 'docs', href: '#docs', shiftKey: false, wasPrevented: false },
          { key: 'blog', href: '#blog', shiftKey: true, wasPrevented: false },
        ]);
        expect(actions(mounted)).toEqual([]);
        expect(activeElement(mounted)).toBe(input(mounted));
      },
      PHASE,
    );

    scenario(
      'a press opens a link natively, and keeps focus in the field',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS },
          events: EVENTS,
        });
        input(mounted).focus();
        const links = watchLinkClicks(mounted);
        await pointer.click(item(mounted, 'blog'));
        await pause(100);
        links.stop();
        expect(links.clicks).toMatchObject([
          { key: 'blog', href: '#blog', wasPrevented: false },
        ]);
        expect(activeElement(mounted)).toBe(input(mounted));
        expect(highlighted(mounted)).toBe('blog');
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      "a link keeps the markup's target, download and rel; a disabled one has no address and opens nothing",
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list({
            rows: LINKS.map(({ key, textValue, href }) =>
              h(
                href ? 'a' : 'div',
                {
                  part: 'item',
                  'data-key': key,
                  class: 'mc-item',
                  ...(href
                    ? { target: '_blank', rel: 'noopener', download: 'file' }
                    : {}),
                },
                textValue!,
              ),
            ),
          }),
          props: { items: LINKS, disabledKeys: ['blog'] },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        const docs = item(mounted, 'docs');
        expect(docs.hasAttribute('data-link')).toBe(true);
        expect(docs.getAttribute('target')).toBe('_blank');
        expect(docs.getAttribute('rel')).toBe('noopener');
        expect(docs.getAttribute('download')).toBe('file');
        expect(item(mounted, 'help').hasAttribute('data-link')).toBe(false);
        const blog = item(mounted, 'blog');
        expect(blog.hasAttribute('href')).toBe(false);
        expect(blog.getAttribute('aria-disabled')).toBe('true');
        input(mounted).focus();
        const links = watchLinkClicks(mounted);
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await pause(50);
        links.stop();
        expect(links.clicks).toEqual([]);
        await mounted.setProps({ disabledKeys: [] });
        expect(blog.getAttribute('href')).toBe('#blog');
      },
      PHASE,
    );
  });

  group('pending actions', () => {
    scenario(
      'a command whose action waits is pending until it settles: it keeps the highlight, runs nothing again, and others run',
      async ({ mount, keyboard, pointer }) => {
        const works = { rename: deferred(), billing: deferred() };
        const mounted = await mount({
          template: list(),
          props: {
            items: COMMANDS,
            onAction: (key) => works[key as keyof typeof works]?.promise,
          },
          events: EVENTS,
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await typeText(keyboard, 'rename');
        await keyboard.press('Enter');
        const rename = item(mounted, 'rename');
        expect(pendingAttributes(rename)).toEqual(PENDING_ITEM);
        expect(rename.hasAttribute('data-disabled')).toBe(false);
        expect(input(mounted).value).toBe('rename');
        expect(highlighted(mounted)).toBe('rename');
        await keyboard.press('Enter');
        await pointer.click(rename);
        expect(actions(mounted)).toEqual(['rename']);

        await retype(mounted, keyboard, 'bil');
        await keyboard.press('Enter');
        expect(mounted.state().pendingKeys).toEqual(['rename', 'billing']);
        works.billing.resolve();
        await expect
          .poll(() => mounted.state().pendingKeys)
          .toEqual(['rename']);
        works.rename.reject(new Error('Offline'));
        await expect.poll(() => mounted.state().pendingKeys).toEqual([]);
        expect(pendingAttributes(rename)).toEqual(IDLE_ITEM);
        expect(actions(mounted)).toEqual(['rename', 'billing']);
      },
      PHASE,
    );

    scenario(
      'the first command, run and pending, keeps the highlight as the list changes around it',
      async ({ mount, keyboard, pointer }) => {
        const work = deferred();
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, onAction: () => work.promise },
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await keyboard.press('Enter');
        await mounted.setProps({ items: [...COMMANDS].reverse() });
        expect(highlighted(mounted)).toBe('new-file');
        expect(mounted.state().pendingKeys).toEqual(['new-file']);
        work.resolve();
        await expect.poll(() => mounted.state().pendingKeys).toEqual([]);
        expect(highlighted(mounted)).toBe('new-file');
      },
      PHASE,
    );

    scenario(
      'after a second pendingAnnouncement is said, once; an empty one says nothing',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const work = deferred();
        const mounted = await mount({
          template: list(),
          props: {
            items: COMMANDS,
            pendingAnnouncement: 'Working',
            onAction: () => work.promise,
          },
        });
        input(mounted).focus();
        await keyboard.press('Enter');
        await expect
          .poll(() => heardOf(heard, 'Working'), { timeout: 2500 })
          .toEqual(['polite: Working']);
        work.resolve();
        await expect.poll(() => mounted.state().pendingKeys).toEqual([]);
        await mounted.setProps({
          pendingAnnouncement: '',
          onAction: () => deferred().promise,
        });
        await keyboard.press('Enter');
        await pause(1300);
        expect(await heardOf(heard, 'Working')).toHaveLength(1);
      },
      PHASE,
    );
  });

  group('loading and the count', () => {
    scenario(
      'the list is busy at once; data-loading waits for loadingDelay, and ends with the load',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, loadingDelay: 300 },
        });
        const menu = mounted.part('list');
        await mounted.setProps({ isLoading: true });
        expect(menu.getAttribute('aria-busy')).toBe('true');
        expectOnEveryPart(mounted, 'data-loading', false);
        await expect.poll(() => menu.hasAttribute('data-loading')).toBe(true);
        expectOnEveryPart(mounted, 'data-loading', true);
        await mounted.setProps({ isLoading: false });
        expect(menu.hasAttribute('aria-busy')).toBe(false);
        expectOnEveryPart(mounted, 'data-loading', false);
      },
      PHASE,
    );

    scenario(
      'how many commands match is said as it changes, once they have loaded, and never on focus',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        const heard = await listen();
        input(mounted).focus();
        await pause(100);
        expect(await heard()).toEqual([]);
        await typeText(keyboard, 'bil');
        await expect
          .poll(async () => (await heard()).at(-1))
          .toBe('polite: 1 option available');
        await mounted.setProps({
          optionCountAnnouncement: (count) => `${count} Befehle`,
          isLoading: true,
        });
        const before = (await heard()).length;
        await retype(mounted, keyboard, 'new');
        await pause(100);
        expect(await heard()).toHaveLength(before);
        await mounted.setProps({ isLoading: false });
        await expect
          .poll(async () => (await heard()).at(-1))
          .toBe('polite: 2 Befehle');
      },
      PHASE,
    );
  });

  group('states', () => {
    scenario(
      'isDisabled disables the field and every command: nothing is highlighted, and nothing runs',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
          events: EVENTS,
        });
        input(mounted).focus();
        expect(highlighted(mounted)).toBe('new-file');
        await mounted.setProps({ isDisabled: true });
        expect(input(mounted).disabled).toBe(true);
        expect(mounted.part('list').getAttribute('aria-disabled')).toBe('true');
        expectOnEveryPart(mounted, 'data-disabled', true);
        for (const each of mounted.parts('item')) {
          expect(each.getAttribute('aria-disabled')).toBe('true');
          expect(each.hasAttribute('data-disabled')).toBe(true);
        }
        expect(highlighted(mounted)).toBe(null);
        expect(told(mounted)).toBe(null);
        await pointer.click(item(mounted, 'rename'));
        await pause(100);
        expect(actions(mounted)).toEqual([]);
        expect(mounted.state()).toMatchObject({
          isDisabled: true,
          isFocusWithin: false,
        });
      },
      PHASE,
    );

    scenario(
      'keyboard focus shows on every part; the field carries no focus or hover attributes of its own',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.move(input(mounted));
        byId(mounted, 'before').focus();
        await keyboard.tab();
        expectOnEveryPart(mounted, 'data-focus-within', true);
        expectOnEveryPart(mounted, 'data-focus-visible', true);
        expect(input(mounted).hasAttribute('data-hovered')).toBe(false);
        expect(input(mounted).hasAttribute('data-focused')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a form reset puts the default text back, or asks its owner for it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ inForm: true }),
          props: { items: COMMANDS, defaultInputValue: 'new' },
          events: EVENTS,
        });
        input(mounted).focus();
        await retype(mounted, keyboard, 'b');
        (byId(mounted, 'form') as HTMLFormElement).reset();
        await expect.poll(() => input(mounted).value).toBe('new');
        expect(shownKeys(mounted)).toEqual(['new-file', 'new-folder']);
        expect(texts(mounted)).toEqual(['b', 'new']);

        const owned = await mount({
          template: list({ inForm: true }),
          props: { items: COMMANDS, inputValue: 'bil' },
          events: EVENTS,
        });
        await owned.setProps({ inputValue: 'theme' });
        (byId(owned, 'form') as HTMLFormElement).reset();
        await expect.poll(() => texts(owned)).toEqual(['bil']);
        await pause(50);
        expect(input(owned).value).toBe('theme');
      },
      PHASE,
    );
  });

  group('state', () => {
    scenario(
      'public state follows the text and the highlight',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await pointer.moveOutside(mounted.part('root'));
        expect(mounted.state()).toEqual({
          inputValue: '',
          query: '',
          isFiltered: false,
          focusedKey: null,
          isEmpty: false,
          isDisabled: false,
          isFocusWithin: false,
          isFocusVisible: false,
          isVirtualized: false,
          renderedKeys: KEYS,
          renderedSections: [],
          pendingKeys: [],
          page: null,
          pageName: null,
        });
        input(mounted).focus();
        await typeText(keyboard, 'bil');
        expect(mounted.state()).toMatchObject({
          inputValue: 'bil',
          query: 'bil',
          isFiltered: true,
          focusedKey: 'billing',
          isFocusWithin: true,
          renderedKeys: ['billing'],
        });
      },
      PAGES_STATE,
    );

    scenario(
      'typing, moving the highlight, hovering, running and clearing never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const work = deferred();
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, onAction: () => work.promise },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        input(mounted).focus();
        await typeText(keyboard, 'n');
        await keyboard.press('ArrowDown');
        await keyboard.press('Enter');
        await keyboard.press('Escape');
        await pointer.move(item(mounted, 'billing'));
        await pointer.click(item(mounted, 'billing'));
        await expect
          .poll(() => actions(mounted))
          .toEqual(['new-folder', 'billing']);
        // The waits before a screen reader is told end too.
        await pause(1100);
        work.resolve();
        await expect.poll(() => mounted.state().pendingKeys).toEqual([]);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads a search field and a menu of commands',
      async ({ mount, keyboard, spoken }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        let phrases = await spoken();
        expect(
          phrases.some((phrase) =>
            phrase.startsWith('searchbox, Search commands'),
          ),
        ).toBe(true);
        expect(phrases.some((phrase) => phrase.startsWith('combobox'))).toBe(
          false,
        );
        expect(phrases).toContain(
          'menu, Search commands, orientated vertically',
        );
        expect(phrases).toContain('menuitem, New file, position 1, set size 6');
        expect(phrases).toContain(
          'menuitem, Print, disabled, position 5, set size 6',
        );
        input(mounted).focus();
        await typeText(keyboard, 'new');
        await keyboard.press('ArrowDown');
        phrases = await spoken();
        expect(
          phrases.filter((phrase) => phrase.startsWith('menuitem, ')),
        ).toEqual([
          'menuitem, New file, position 1, set size 2',
          'menuitem, New folder, position 2, set size 2',
        ]);
        expect(
          phrases.some(
            (phrase) =>
              phrase.startsWith('searchbox, Search commands, new') &&
              phrase.includes('active descendant New folder'),
          ),
        ).toBe(true);
      },
      PHASE,
    );

    scenario(
      'reads a pending command as busy and disabled',
      async ({ mount, keyboard, spoken }) => {
        const work = deferred();
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, onAction: () => work.promise },
        });
        input(mounted).focus();
        await keyboard.press('Enter');
        expect(mounted.state().pendingKeys).toEqual(['new-file']);
        const phrases = await spoken();
        expect(
          phrases.some((phrase) =>
            phrase.startsWith('menuitem, New file, busy, disabled'),
          ),
        ).toBe(true);
        work.resolve();
      },
      PHASE,
    );
  });

  group('virtualization', () => {
    scenario(
      'only some commands are rendered; the arrows reach the last one, which is told, numbered and in view',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: virtualList(),
          props: { ...VIRTUAL, overscan: 2 },
        });
        await pointer.moveOutside(mounted.part('root'));
        expect(mounted.part('scroller').getAttribute('tabindex')).toBe('-1');
        await expect.poll(() => mounted.parts('item').length).toBeLessThan(20);
        expect(mounted.state().isVirtualized).toBe(true);
        input(mounted).focus();
        await keyboard.press('ArrowUp');
        await expect.poll(() => told(mounted)).toBe('item-999');
        const last = item(mounted, 'item-999');
        expect(last.getAttribute('aria-posinset')).toBe('1000');
        expect(last.getAttribute('aria-setsize')).toBe('1000');
        await expect
          .poll(() => {
            const view = mounted.part('scroller').getBoundingClientRect();
            const box = last.getBoundingClientRect();
            return box.top >= view.top - 0.5 && box.bottom <= view.bottom + 0.5;
          })
          .toBe(true);
      },
      PHASE,
    );

    scenario(
      'commands that match are rendered and numbered among the matches, and the first is highlighted',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: virtualList(),
          props: VIRTUAL,
          events: [...EVENTS, 'renderedKeysChange'],
        });
        await pointer.moveOutside(mounted.part('root'));
        input(mounted).focus();
        await typeText(keyboard, 'Item 99');
        const matches = [
          'item-99',
          ...Array.from({ length: 10 }, (_, index) => `item-99${index}`),
        ];
        await expect
          .poll(() => mounted.parts('item').map((each) => each.dataset.key))
          .toEqual(matches);
        expect(highlighted(mounted)).toBe('item-99');
        const last = item(mounted, 'item-999');
        expect(last.getAttribute('aria-posinset')).toBe('11');
        expect(last.getAttribute('aria-setsize')).toBe('11');
        expect(details(mounted, 'renderedKeysChange').at(-1)).toEqual({
          keys: matches,
          sections: [],
        });
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    const listed = () =>
      createAgent()
        .snapshot()
        .filter(
          (entry) => entry.component === 'command-list' && !entry.offPage,
        );

    scenario(
      'lists every command, matching or not, and activate runs one as a press does',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS, defaultInputValue: 'new' },
          events: EVENTS,
        });
        const [entry, ...others] = listed();
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'command-list',
          label: 'Search commands',
          actions: ['activate'],
        });
        expect(entry!.items!.map((each) => each.value)).toEqual(KEYS);
        const renders = mounted.renderCount();
        const activate = (name: string) =>
          createAgent().act({
            steps: [
              { ref: 'Search commands', action: 'activate', args: [name] },
            ],
          });
        const result = await activate('Billing');
        expect(result.error).toBeUndefined();
        expect(actions(mounted)).toEqual(['billing']);
        expect(mounted.renderCount()).toBe(renders);
        expect((await activate('Print')).ok).toBe(false);
        expect(actions(mounted)).toEqual(['billing']);
      },
      PHASE,
    );

    scenario(
      'activate opens a link through its own click',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS },
          events: EVENTS,
        });
        const links = watchLinkClicks(mounted);
        await createAgent().act({
          steps: [
            { ref: 'Search commands', action: 'activate', args: ['Docs'] },
          ],
        });
        links.stop();
        expect(links.clicks).toMatchObject([{ key: 'docs', href: '#docs' }]);
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );
  });

  // The spec's Expected spoken output, on the real component.
  group('real screen readers', () => {
    scenario(
      'Tab reads the search field, then the highlighted command and its place',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            field: /Search commands search text field/,
            first: /New file menu item \(1 of 6\)/,
          },
          nvda: {
            field: /Search commands.*edit/,
            first: /New file, 1 of 6/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await expect
          .poll(() => told(mounted), { timeout: 5000 })
          .toBe('new-file');
        // What is told may be said later still: collected until it was.
        let phrases = '';
        await expect
          .poll(async () => (phrases += await screenReader.spoken()), {
            timeout: 10_000,
          })
          .toMatch(heard.first);
        expect(phrases).toMatch(heard.field);
      },
      READER,
    );

    scenario(
      'the arrows read each command, and that one is unavailable',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            next: /New folder menu item \(2 of 6\)/,
            disabled: /Print dimmed menu item \(5 of 6\)/,
          },
          nvda: {
            next: /New folder, 2 of 6/,
            disabled: /Print, unavailable, 5 of 6/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.spoken();
        await screenReader.press('ArrowDown');
        expect.soft(await screenReader.spoken()).toMatch(heard.next);
        for (let step = 0; step < 3; step++) {
          await screenReader.press('ArrowDown');
        }
        expect(told(mounted)).toBe('print');
        expect.soft(await screenReader.spoken()).toMatch(heard.disabled);
      },
      READER,
    );

    scenario(
      'typing reads the best match after the letters',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: /Billing menu item \(1 of 1\)/,
          nvda: /Billing, 1 of 1/,
        }[screenReader.name];
        const mounted = await mount({
          template: list(),
          props: { items: COMMANDS },
        });
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.spoken();
        await screenReader.type('bil');
        await expect
          .poll(() => told(mounted), { timeout: 5000 })
          .toBe('billing');
        expect.soft(await screenReader.spoken()).toMatch(heard);
      },
      READER,
    );
  });
});
