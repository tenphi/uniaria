/**
 * MenuList conformance, from the Menu spec approved by @tenphi on
 * 2026-12-07 (`packages/core/src/components/menu/spec.md`), step 1 of its
 * Phases: the control on its own, a `role="menu"` list with no popup. Its
 * items and groups; checkbox and radio items, by group, in one flat
 * `value`; links, which Enter opens natively and Space through a click;
 * shortcuts shown on items and hidden from screen readers; the keyboard
 * map (wrapping arrows that reach disabled items, Home, End, the page keys
 * and typeahead); presses and hover; the states; public state, render
 * counts, spoken output and the agent bridge. Menu's suite covers the
 * popup, opening and closing.
 *
 * Phase 17. Every scenario here is skipped until the implementation raises
 * the adapters to it. `pendingKeys` joined the public state on 2026-12-08
 * (owner, #362): the exact public-state scenario is phase 25, with the
 * pending actions.
 *
 * Every scenario passes `items`; reading them from markup is the element's
 * own test. Items are focused by script, since WebKit's Tab skips them.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import { onPlatform } from '../calendar/fixtures';
import {
  ACTION_KEYS,
  ACTIONS,
  ITEM_STYLE,
  LINKS,
  VIEW,
  activeElement,
  byId,
  checkedKeys,
  chord,
  details,
  focusedItem,
  itemMarkup,
  itemPart,
  pause,
  referencedText,
  tabIndexes,
  typeText,
  watchKeys,
  watchLinkClicks,
} from '../menu/fixtures';
import type { ItemMarkupOptions } from '../menu/fixtures';
import type { MenuItem, MenuListProps, MenuListState } from '../menu/types';

type MountedList = Mounted<MenuListProps, MenuListState>;

const PHASE = { phase: 17 } as const;
/**
 * `pendingKeys` in the public state (spec, Pending actions; owner,
 * 2026-12-08, #362): the exact public-state scenario lists it, so it waits
 * for the phase the pending scenarios run at (`./pending.conformance.ts`).
 */
const PENDING_STATE = { phase: 25 } as const;

const EVENTS = ['action', 'valueChange'];

const COMPONENT = 'menu-list';

interface ListOptions extends ItemMarkupOptions {
  readonly items?: readonly MenuItem[];
}

/**
 * A menu list named "Actions" by an element outside it (`labelledBy:
 * 'list-name'`), between two text fields, with its empty part after it.
 */
function list({
  items = ACTIONS,
  ...markup
}: ListOptions = {}): TemplateNode[] {
  return [
    ITEM_STYLE,
    h('input', { id: 'before', 'aria-label': 'Before' }),
    h('span', { id: 'list-name' }, 'Actions'),
    h('div', { part: 'root', class: 'mc-list' }, ...itemMarkup(items, markup)),
    h('p', { part: 'empty' }, 'No actions'),
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
}

const NAMED = { labelledBy: 'list-name' } as const;

const item = (mounted: MountedList, key: string) =>
  itemPart(mounted, COMPONENT, 'item', key);
const focused = (mounted: MountedList) => focusedItem(mounted, COMPONENT);
const actions = (mounted: MountedList) => details(mounted, 'action');
const changes = (mounted: MountedList) => details(mounted, 'valueChange');

/** Focuses an item by script, as a keyboard user who reached it. */
function focusItem(mounted: MountedList, key: string): void {
  item(mounted, key).focus();
}

const sorted = (keys: unknown) => [...(keys as string[])].sort();

export const menuListConformance = defineConformance<
  MenuListProps,
  MenuListState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'the root is a vertical menu named by labelledBy, with tabindex -1',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        const root = mounted.part('root');
        expect(root.getAttribute('role')).toBe('menu');
        expect(root.getAttribute('aria-orientation')).toBe('vertical');
        expect(root.getAttribute('aria-labelledby')).toBe('list-name');
        expect(root.getAttribute('tabindex')).toBe('-1');
        expect(root.id).not.toBe('');
        for (const name of [
          'aria-disabled',
          'aria-describedby',
          'data-disabled',
          'data-empty',
        ]) {
          expect(root.hasAttribute(name), name).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'every item is a menuitem with its own id, and one roving tab stop on the first enabled item',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        const items = mounted.parts('item');
        expect(items.map((each) => each.dataset.key)).toEqual(ACTION_KEYS);
        for (const each of items) {
          expect(each.getAttribute('role')).toBe('menuitem');
          expect(each.hasAttribute('aria-checked')).toBe(false);
          expect(each.id).not.toBe('');
        }
        expect(new Set(items.map((each) => each.id)).size).toBe(5);
        expect(tabIndexes(mounted)).toEqual({
          rename: '0',
          duplicate: '-1',
          move: '-1',
          archive: '-1',
          delete: '-1',
        });
        const disabled = item(mounted, 'delete');
        expect(disabled.getAttribute('aria-disabled')).toBe('true');
        expect(disabled.hasAttribute('data-disabled')).toBe(true);
        expect(item(mounted, 'rename').hasAttribute('aria-disabled')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'a label part alone names an item, and a description part describes it',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({
            detailed: ['duplicate'],
            descriptions: { duplicate: 'Makes a copy' },
          }),
          props: { items: ACTIONS, ...NAMED },
        });
        const duplicate = item(mounted, 'duplicate');
        const label = itemPart(mounted, COMPONENT, 'itemLabel', 'duplicate');
        const description = itemPart(
          mounted,
          COMPONENT,
          'itemDescription',
          'duplicate',
        );
        expect(label.id).not.toBe('');
        expect(description.id).not.toBe('');
        expect(duplicate.getAttribute('aria-labelledby')).toBe(label.id);
        expect(duplicate.getAttribute('aria-describedby')).toBe(description.id);
        expect(item(mounted, 'rename').hasAttribute('aria-labelledby')).toBe(
          false,
        );
        expect(item(mounted, 'rename').hasAttribute('aria-describedby')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      'a shortcut is hidden where it shows, and the item takes aria-keyshortcuts and its spoken form as a description',
      async ({ mount }) => {
        const items: MenuItem[] = [
          { key: 'rename', textValue: 'Rename', shortcut: 'shift+r' },
          { key: 'move', textValue: 'Move' },
        ];
        const mounted = await mount({
          template: list({
            items,
            detailed: ['rename'],
            shortcuts: { rename: '⇧R' },
          }),
          props: { items, ...NAMED },
        });
        const rename = item(mounted, 'rename');
        const shortcut = itemPart(mounted, COMPONENT, 'itemShortcut', 'rename');
        expect(shortcut.getAttribute('aria-hidden')).toBe('true');
        expect(shortcut.id).not.toBe('');
        expect(rename.getAttribute('aria-keyshortcuts')).toBe('Shift+R');
        expect(referencedText(rename, 'aria-describedby')).toContain('Shift R');
        expect(referencedText(rename, 'aria-describedby')).not.toContain('⇧');
        expect(item(mounted, 'move').hasAttribute('aria-keyshortcuts')).toBe(
          false,
        );
      },
      PHASE,
    );

    scenario(
      "on a Mac, a shortcut's keys are said as a Mac's (#517)",
      ({ mount }) =>
        onPlatform('MacIntel', async () => {
          const items: MenuItem[] = [
            { key: 'copy', textValue: 'Copy', shortcut: 'mod+c' },
          ];
          const mounted = await mount({
            template: list({ items }),
            props: { items, ...NAMED },
          });
          const copy = item(mounted, 'copy');
          await expect
            .poll(() => copy.getAttribute('aria-keyshortcuts'))
            .toBe('Meta+C');
          await expect
            .poll(() => referencedText(copy, 'aria-describedby'))
            .toBe('Command C');
        }),
      PHASE,
    );

    scenario(
      'groups are named by their labels, which are presentation, and separators are left alone',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED },
        });
        for (const key of ['sort', 'show']) {
          const group = itemPart(mounted, COMPONENT, 'group', key);
          const label = itemPart(mounted, COMPONENT, 'groupLabel', key);
          expect(group.getAttribute('role')).toBe('group');
          expect(label.getAttribute('role')).toBe('presentation');
          expect(label.id).not.toBe('');
          expect(group.getAttribute('aria-labelledby')).toBe(label.id);
        }
        const separator = mounted.container.querySelector('[role=separator]')!;
        expect(separator.attributes).toHaveLength(1);
        expect(mounted.parts('item').map((each) => each.dataset.key)).toEqual([
          'name',
          'date',
          'hidden',
          'extensions',
        ]);
      },
      PHASE,
    );

    scenario(
      'the empty part is hidden while there are items, and describes the empty list',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        const empty = mounted.part('empty');
        expect(empty.hidden).toBe(true);
        expect(empty.id).not.toBe('');
        await mounted.setProps({ items: [] });
        expect(empty.hidden).toBe(false);
        const root = mounted.part('root');
        expect(root.getAttribute('aria-describedby')).toBe(empty.id);
        expect(root.hasAttribute('data-empty')).toBe(true);
        expect(root.getAttribute('tabindex')).toBe('-1');
      },
      PHASE,
    );
  });

  group('selection', () => {
    scenario(
      "the list's mode makes its items checkboxes or radios, with aria-checked and data-checkable",
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: {
            items: ACTIONS,
            ...NAMED,
            selectionMode: 'multiple',
            defaultValue: ['move'],
          },
        });
        for (const each of mounted.parts('item')) {
          expect(each.getAttribute('role')).toBe('menuitemcheckbox');
          expect(each.getAttribute('data-checkable')).toBe('checkbox');
        }
        expect(checkedKeys(mounted)).toEqual(['move']);
        expect(item(mounted, 'rename').getAttribute('aria-checked')).toBe(
          'false',
        );
        expect(item(mounted, 'move').hasAttribute('data-selected')).toBe(true);
        expect(item(mounted, 'rename').hasAttribute('data-selected')).toBe(
          false,
        );

        await mounted.setProps({ selectionMode: 'single' });
        for (const each of mounted.parts('item')) {
          expect(each.getAttribute('role')).toBe('menuitemradio');
          expect(each.getAttribute('data-checkable')).toBe('radio');
        }
        expect(checkedKeys(mounted)).toEqual(['move']);

        await mounted.setProps({ selectionMode: 'none' });
        for (const each of mounted.parts('item')) {
          expect(each.getAttribute('role')).toBe('menuitem');
          expect(each.hasAttribute('aria-checked')).toBe(false);
          expect(each.hasAttribute('data-checkable')).toBe(false);
        }
      },
      PHASE,
    );

    scenario(
      'each group takes its own mode, and one value holds the checked keys of every group',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED, defaultValue: ['date', 'hidden'] },
        });
        expect(item(mounted, 'name').getAttribute('role')).toBe(
          'menuitemradio',
        );
        expect(item(mounted, 'date').getAttribute('role')).toBe(
          'menuitemradio',
        );
        expect(item(mounted, 'hidden').getAttribute('role')).toBe(
          'menuitemcheckbox',
        );
        expect(checkedKeys(mounted)).toEqual(['date', 'hidden']);
        expect(item(mounted, 'name').getAttribute('aria-checked')).toBe(
          'false',
        );
        expect(item(mounted, 'extensions').getAttribute('aria-checked')).toBe(
          'false',
        );
      },
      PHASE,
    );

    scenario(
      'Space and Enter toggle a checkbox item, reporting valueChange and then action',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'hidden');
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([['hidden']]);
        expect(mounted.eventNames()).toEqual(['valueChange', 'action']);
        expect(actions(mounted)).toEqual(['hidden']);
        expect(item(mounted, 'hidden').getAttribute('aria-checked')).toBe(
          'true',
        );
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([['hidden'], []]);
        expect(item(mounted, 'hidden').getAttribute('aria-checked')).toBe(
          'false',
        );
        expect(focused(mounted)).toBe('hidden');
      },
      PHASE,
    );

    scenario(
      'a radio item checks itself and unchecks the rest of its group only',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED, defaultValue: ['name', 'hidden'] },
          events: EVENTS,
        });
        focusItem(mounted, 'date');
        await keyboard.press('Enter');
        expect(changes(mounted).map(sorted)).toEqual([['date', 'hidden']]);
        expect(checkedKeys(mounted)).toEqual(['date', 'hidden']);
        expect(actions(mounted)).toEqual(['date']);
      },
      PHASE,
    );

    scenario(
      'pressing the checked radio keeps it checked: no valueChange, but action',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED, defaultValue: ['name'] },
          events: EVENTS,
        });
        focusItem(mounted, 'name');
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([]);
        expect(actions(mounted)).toEqual(['name']);
        expect(checkedKeys(mounted)).toEqual(['name']);
      },
      PHASE,
    );

    scenario(
      'a key the menu does not have stays in the value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED, defaultValue: ['gone', 'name'] },
          events: EVENTS,
        });
        focusItem(mounted, 'date');
        await keyboard.press('Enter');
        expect(changes(mounted).map(sorted)).toEqual([['date', 'gone']]);
        focusItem(mounted, 'extensions');
        await keyboard.press('Enter');
        expect(sorted(mounted.state().value)).toEqual([
          'date',
          'extensions',
          'gone',
        ]);
      },
      PHASE,
    );

    scenario(
      'a press toggles a checkbox item and checks a radio item',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED },
          events: EVENTS,
        });
        await pointer.click(item(mounted, 'extensions'));
        await pointer.click(item(mounted, 'date'));
        expect(changes(mounted).map(sorted)).toEqual([
          ['extensions'],
          ['date', 'extensions'],
        ]);
        expect(actions(mounted)).toEqual(['extensions', 'date']);
        await pointer.click(item(mounted, 'extensions'));
        expect(mounted.state().value).toEqual(['date']);
      },
      PHASE,
    );

    scenario(
      'controlled, a press only reports the change',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED, value: [] },
          events: EVENTS,
        });
        focusItem(mounted, 'hidden');
        await keyboard.press('Space');
        expect(changes(mounted)).toEqual([['hidden']]);
        expect(item(mounted, 'hidden').getAttribute('aria-checked')).toBe(
          'false',
        );
        await mounted.setProps({ value: ['hidden'] });
        expect(item(mounted, 'hidden').getAttribute('aria-checked')).toBe(
          'true',
        );
      },
      PHASE,
    );

    scenario(
      'a link in a selectable list stays a menuitem with no aria-checked',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS, ...NAMED, selectionMode: 'multiple' },
        });
        for (const key of ['docs', 'blog']) {
          expect(item(mounted, key).getAttribute('role')).toBe('menuitem');
          expect(item(mounted, key).hasAttribute('aria-checked')).toBe(false);
          expect(item(mounted, key).hasAttribute('data-link')).toBe(true);
        }
        expect(item(mounted, 'help').getAttribute('role')).toBe(
          'menuitemcheckbox',
        );
        expect(item(mounted, 'help').hasAttribute('data-link')).toBe(false);
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'ArrowDown and ArrowUp move through every item, disabled ones included, and wrap',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'rename');
        const keys = watchKeys(mounted);
        await keyboard.press('ArrowDown');
        keys.stop();
        expect(keys.prevented.ArrowDown).toBe(true);
        expect(focused(mounted)).toBe('duplicate');
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowDown');
        expect(focused(mounted)).toBe('delete');
        await keyboard.press('ArrowDown');
        expect(focused(mounted)).toBe('rename');
        await keyboard.press('ArrowUp');
        expect(focused(mounted)).toBe('delete');
        expect(tabIndexes(mounted)).toMatchObject({
          delete: '0',
          rename: '-1',
        });
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'shouldFocusWrap false stops the arrows at the ends',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED, shouldFocusWrap: false },
        });
        focusItem(mounted, 'rename');
        await keyboard.press('ArrowUp');
        expect(focused(mounted)).toBe('rename');
        focusItem(mounted, 'delete');
        await keyboard.press('ArrowDown');
        expect(focused(mounted)).toBe('delete');
      },
      PHASE,
    );

    scenario(
      'Home and End move to the first and last item, and the page keys to the ends of a list that does not scroll',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        focusItem(mounted, 'move');
        await keyboard.press('End');
        expect(focused(mounted)).toBe('delete');
        await keyboard.press('Home');
        expect(focused(mounted)).toBe('rename');
        await keyboard.press('PageDown');
        expect(focused(mounted)).toBe('delete');
        await keyboard.press('PageUp');
        expect(focused(mounted)).toBe('rename');
      },
      PHASE,
    );

    scenario(
      'typing moves focus to the next item whose text starts with it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'rename');
        await keyboard.press('m');
        expect(focused(mounted)).toBe('move');
        await pause(1100);
        await typeText(keyboard, 'ar');
        expect(focused(mounted)).toBe('archive');
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Space while typing joins the query instead of running the item',
      async ({ mount, keyboard }) => {
        const items: MenuItem[] = [
          { key: 'new', textValue: 'New file' },
          { key: 'newer', textValue: 'New folder' },
        ];
        const mounted = await mount({
          template: list({ items }),
          props: { items, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'new');
        await typeText(keyboard, 'new f');
        expect(focused(mounted)).toBe('new');
        await typeText(keyboard, 'o');
        expect(focused(mounted)).toBe('newer');
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'the arrows skip group labels and separators',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED },
        });
        focusItem(mounted, 'date');
        await keyboard.press('ArrowDown');
        expect(focused(mounted)).toBe('hidden');
        await keyboard.press('ArrowUp');
        expect(focused(mounted)).toBe('date');
      },
      PHASE,
    );

    scenario(
      'Enter and Space run an action item: action, no valueChange, the keys prevented',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'move');
        const keys = watchKeys(mounted);
        await keyboard.press('Enter');
        await keyboard.press('Space');
        keys.stop();
        expect(keys.prevented).toEqual({ Enter: true, ' ': true });
        expect(actions(mounted)).toEqual(['move', 'move']);
        expect(changes(mounted)).toEqual([]);
        expect(focused(mounted)).toBe('move');
      },
      PHASE,
    );

    scenario(
      "a held key's repeats run the item once",
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'move');
        await keyboard.down('Enter');
        await keyboard.down('Enter');
        await keyboard.down('Enter');
        await keyboard.up('Enter');
        expect(actions(mounted)).toEqual(['move']);
      },
      PHASE,
    );

    scenario(
      'Enter and Space with Ctrl, Alt or Meta are left to the page',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'move');
        const keys = watchKeys(mounted);
        for (const modifier of ['Control', 'Alt', 'Meta']) {
          await chord(keyboard, [modifier], 'Enter');
          expect(keys.prevented.Enter, modifier).toBe(false);
        }
        keys.stop();
        expect(actions(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a disabled item takes focus but runs nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: {
            items: ACTIONS,
            ...NAMED,
            disabledKeys: ['move'],
            selectionMode: 'multiple',
          },
          events: EVENTS,
        });
        focusItem(mounted, 'duplicate');
        await keyboard.press('ArrowDown');
        expect(focused(mounted)).toBe('move');
        await keyboard.press('Enter');
        await keyboard.press('Space');
        expect(mounted.eventNames()).toEqual([]);
        expect(item(mounted, 'move').getAttribute('aria-disabled')).toBe(
          'true',
        );
      },
      PHASE,
    );
  });

  group('pointer', () => {
    scenario(
      'a press runs an action item on release, and focuses it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        await pointer.down(item(mounted, 'archive'));
        expect(actions(mounted)).toEqual([]);
        expect(item(mounted, 'archive').hasAttribute('data-pressed')).toBe(
          true,
        );
        await pointer.up();
        await expect.poll(() => actions(mounted)).toEqual(['archive']);
        expect(focused(mounted)).toBe('archive');
        expect(item(mounted, 'archive').hasAttribute('data-pressed')).toBe(
          false,
        );
        expect(
          item(mounted, 'archive').hasAttribute('data-focus-visible'),
        ).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a press on a disabled item runs nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        await pointer.click(item(mounted, 'delete'));
        await pause(100);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a hovering mouse marks the item and moves focus to it while focus is in the list and not visible',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
          events: EVENTS,
        });
        // A press that leaves the item focuses it without running it.
        await pointer.down(item(mounted, 'rename'));
        await pointer.moveOutside(mounted.part('root'));
        await pointer.up();
        expect(focused(mounted)).toBe('rename');
        await pointer.move(item(mounted, 'archive'));
        expect(item(mounted, 'archive').hasAttribute('data-hovered')).toBe(
          true,
        );
        expect(focused(mounted)).toBe('archive');
        await pointer.move(item(mounted, 'move'));
        expect(item(mounted, 'archive').hasAttribute('data-hovered')).toBe(
          false,
        );
        expect(focused(mounted)).toBe('move');
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'hover leaves visible focus where it is, and never marks or focuses a disabled item',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        focusItem(mounted, 'rename');
        await keyboard.press('ArrowDown');
        expect(
          item(mounted, 'duplicate').hasAttribute('data-focus-visible'),
        ).toBe(true);
        await pointer.move(item(mounted, 'archive'));
        expect(item(mounted, 'archive').hasAttribute('data-hovered')).toBe(
          true,
        );
        expect(focused(mounted)).toBe('duplicate');
        await pointer.move(item(mounted, 'delete'));
        expect(item(mounted, 'delete').hasAttribute('data-hovered')).toBe(
          false,
        );
        expect(focused(mounted)).toBe('duplicate');
      },
      PHASE,
    );

    scenario(
      'hover moves no focus while focus is outside the list',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        byId(mounted, 'after').focus();
        await pointer.move(item(mounted, 'move'));
        expect(item(mounted, 'move').hasAttribute('data-hovered')).toBe(true);
        expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
      },
      PHASE,
    );
  });

  group('links', () => {
    scenario(
      'a link item is an anchor with its href, which it loses while disabled',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS, ...NAMED, disabledKeys: ['blog'] },
        });
        expect(item(mounted, 'docs').getAttribute('href')).toBe('#docs');
        expect(item(mounted, 'docs').getAttribute('role')).toBe('menuitem');
        expect(item(mounted, 'blog').hasAttribute('href')).toBe(false);
        expect(item(mounted, 'blog').getAttribute('aria-disabled')).toBe(
          'true',
        );
        expect(item(mounted, 'help').hasAttribute('href')).toBe(false);
        await mounted.setProps({ disabledKeys: [] });
        expect(item(mounted, 'blog').getAttribute('href')).toBe('#blog');
      },
      PHASE,
    );

    scenario(
      'a press opens a link through its own click, unprevented, and runs no action',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS, ...NAMED },
          events: EVENTS,
        });
        const links = watchLinkClicks(mounted);
        await pointer.click(item(mounted, 'docs'));
        await pause(100);
        links.stop();
        expect(links.clicks).toMatchObject([
          { key: 'docs', href: '#docs', wasPrevented: false },
        ]);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Enter on a link is left to the browser, which clicks it; no action',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'blog');
        const keys = watchKeys(mounted);
        const links = watchLinkClicks(mounted);
        await keyboard.press('Enter');
        await pause(100);
        keys.stop();
        links.stop();
        expect(keys.prevented.Enter).toBe(false);
        expect(links.clicks).toMatchObject([
          { key: 'blog', href: '#blog', wasPrevented: false },
        ]);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Space on a link clicks it with the modifiers held, and scrolls nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS, ...NAMED },
          events: EVENTS,
        });
        focusItem(mounted, 'docs');
        const keys = watchKeys(mounted);
        const links = watchLinkClicks(mounted);
        await keyboard.press('Space');
        await chord(keyboard, ['Shift'], 'Space');
        await pause(100);
        keys.stop();
        links.stop();
        expect(keys.prevented[' ']).toBe(true);
        expect(links.clicks).toMatchObject([
          { key: 'docs', shiftKey: false, wasPrevented: false },
          { key: 'docs', shiftKey: true, wasPrevented: false },
        ]);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a disabled link opens nothing, from a press, Enter or Space',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list({ items: LINKS }),
          props: { items: LINKS, ...NAMED, disabledKeys: ['docs'] },
          events: EVENTS,
        });
        const links = watchLinkClicks(mounted);
        await pointer.click(item(mounted, 'docs'));
        focusItem(mounted, 'docs');
        await keyboard.press('Enter');
        await keyboard.press('Space');
        await pause(100);
        links.stop();
        // A click on an anchor with no href goes nowhere.
        expect(links.clicks.every((click) => click.href === null)).toBe(true);
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );
  });

  group('states', () => {
    scenario(
      'isDisabled disables the list and every item, which still take focus',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED, isDisabled: true },
          events: EVENTS,
        });
        const root = mounted.part('root');
        expect(root.getAttribute('aria-disabled')).toBe('true');
        expect(root.hasAttribute('data-disabled')).toBe(true);
        for (const each of mounted.parts('item')) {
          expect(each.getAttribute('aria-disabled')).toBe('true');
          expect(each.hasAttribute('data-disabled')).toBe(true);
        }
        focusItem(mounted, 'rename');
        await keyboard.press('ArrowDown');
        expect(focused(mounted)).toBe('duplicate');
        await keyboard.press('Enter');
        await pointer.click(item(mounted, 'move'));
        await pause(100);
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state().isDisabled).toBe(true);
      },
      PHASE,
    );

    scenario(
      'keyboard focus shows focus-visible on the item',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        focusItem(mounted, 'rename');
        await keyboard.press('ArrowDown');
        const duplicate = item(mounted, 'duplicate');
        expect(duplicate.hasAttribute('data-focused')).toBe(true);
        expect(duplicate.hasAttribute('data-focus-visible')).toBe(true);
        expect(item(mounted, 'rename').hasAttribute('data-focused')).toBe(
          false,
        );
      },
      PHASE,
    );
  });

  group('state', () => {
    scenario(
      'public state follows the value and focus',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED, defaultValue: ['name'] },
        });
        expect(mounted.state()).toEqual({
          value: ['name'],
          focusedKey: null,
          isDisabled: false,
          pendingKeys: [],
        });
        focusItem(mounted, 'name');
        await keyboard.press('ArrowDown');
        expect(mounted.state().focusedKey).toBe('date');
        await keyboard.press('Enter');
        expect(mounted.state().value).toEqual(['date']);
        byId(mounted, 'after').focus();
        expect(mounted.state().focusedKey).toBe(null);
      },
      PENDING_STATE,
    );

    scenario(
      'moving, typing, hovering, running and uncontrolled checking never re-render the owner',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        focusItem(mounted, 'name');
        await keyboard.press('ArrowDown');
        await keyboard.press('Space');
        await keyboard.press('s');
        await keyboard.press('Enter');
        await pointer.move(item(mounted, 'extensions'));
        await pointer.click(item(mounted, 'extensions'));
        expect(changes(mounted)).toHaveLength(3);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the menu, its items with their positions, a description and a disabled item',
      async ({ mount, spoken }) => {
        await mount({
          template: list({
            detailed: ['duplicate'],
            descriptions: { duplicate: 'Makes a copy' },
          }),
          props: { items: ACTIONS, ...NAMED },
        });
        const phrases = await spoken();
        expect(phrases).toContain('menu, Actions, orientated vertically');
        expect(phrases).toContain('menuitem, Rename, position 1, set size 5');
        expect(
          phrases.some((phrase) =>
            phrase.startsWith('menuitem, Duplicate, Makes a copy, '),
          ),
        ).toBe(true);
        expect(
          phrases.some((phrase) =>
            phrase.startsWith('menuitem, Delete, disabled, '),
          ),
        ).toBe(true);
      },
      PHASE,
    );

    scenario(
      'reads groups, and radio and checkbox items with their state',
      async ({ mount, spoken }) => {
        await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED, defaultValue: ['name'] },
        });
        const phrases = await spoken();
        expect(phrases).toContain('group, Sort by');
        expect(phrases).toContain(
          'menuitemradio, Name, checked, position 1, set size 2',
        );
        expect(
          phrases.some((phrase) =>
            phrase.startsWith(
              'menuitemcheckbox, Show hidden files, not checked',
            ),
          ),
        ).toBe(true);
      },
      PHASE,
    );

    scenario(
      "a shortcut shown on an item stays out of the item's name",
      async ({ mount, spoken }) => {
        const items: MenuItem[] = [
          { key: 'rename', textValue: 'Rename', shortcut: 'shift+r' },
        ];
        await mount({
          template: list({
            items,
            detailed: ['rename'],
            shortcuts: { rename: '⇧R' },
          }),
          props: { items, ...NAMED },
        });
        const phrases = await spoken();
        expect(
          phrases.some((phrase) => phrase.startsWith('menuitem, Rename, ')),
        ).toBe(true);
        expect(phrases.some((phrase) => phrase.includes('⇧'))).toBe(false);
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    /** The page's menus an agent sees under `label`. */
    const listed = (label: string) =>
      createAgent()
        .snapshot()
        .filter(
          (entry) =>
            entry.component === 'menu' &&
            entry.label === label &&
            !entry.offPage,
        );

    scenario(
      'lists the list as a menu with its items and activate, and its value once it is selectable',
      async ({ mount }) => {
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        const [entry, ...others] = listed('Actions');
        expect(others).toEqual([]);
        expect(entry).toMatchObject({
          component: 'menu',
          label: 'Actions',
          items: [
            { value: 'rename', label: 'Rename' },
            { value: 'duplicate', label: 'Duplicate' },
            { value: 'move', label: 'Move' },
            { value: 'archive', label: 'Archive' },
            { value: 'delete', label: 'Delete' },
          ],
          actions: ['activate'],
        });
        expect(entry).not.toHaveProperty('value');
        await mounted.setProps({
          selectionMode: 'multiple',
          defaultValue: ['move'],
        });
        expect(listed('Actions')[0]).toMatchObject({ value: ['move'] });
      },
      PHASE,
    );

    scenario(
      'activate runs an item by its label as a press does, rendering nothing; a disabled item refuses it',
      async ({ mount }) => {
        const mounted = await mount({
          template: list({ items: VIEW }),
          props: { items: VIEW, ...NAMED },
          events: EVENTS,
        });
        const renders = mounted.renderCount();
        const result = await createAgent().act({
          steps: [
            { ref: 'Actions', action: 'activate', args: ['Show hidden files'] },
          ],
        });
        expect(result.error).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(changes(mounted)).toEqual([['hidden']]);
        expect(actions(mounted)).toEqual(['hidden']);
        expect(mounted.renderCount()).toBe(renders);

        await mounted.setProps({ disabledKeys: ['date'] });
        const refused = await createAgent().act({
          steps: [{ ref: 'Actions', action: 'activate', args: ['Date'] }],
        });
        expect(refused.ok).toBe(false);
        expect(actions(mounted)).toEqual(['hidden']);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'Tab reads the item in focus and its position, and an arrow reads the next',
      async ({ mount, screenReader }) => {
        const heard = {
          voiceover: {
            entered: /Rename menu item \(1 of 5\) menu Actions/,
            focus: /Rename menu item/,
            next: /Duplicate menu item \(2 of 5\)/,
          },
          nvda: {
            entered: /Rename, 1 of 5/,
            focus: /Rename, menu item, focused, 1 of 5/,
            next: /Duplicate, 2 of 5/,
          },
        }[screenReader.name];
        const mounted = await mount({
          template: list(),
          props: { items: ACTIONS, ...NAMED },
        });
        await screenReader.startFrom(
          mounted.container.querySelector<HTMLElement>('#before')!,
        );
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.entered);
        // The focus report has the role, which NVDA leaves out as it moves.
        expect.soft(await screenReader.readFocus()).toMatch(heard.focus);
        await screenReader.press('ArrowDown');
        expect.soft(await screenReader.spoken()).toMatch(heard.next);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
