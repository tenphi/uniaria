/**
 * Tree conformance, from the Tree spec approved by @tenphi on 2026-12-07
 * (`packages/core/src/components/tree/spec.md`), step 1 of its Steps: the
 * tree itself. A `role="tree"` of flat `treeitem` rows that carry their
 * level, the rows under a closed branch `hidden`; expansion by keys,
 * presses, the toggle part and the actions; selection in three modes;
 * checkboxes that cascade under four strategies; links and the current
 * page's row; loading rows; the keyboard map (Right and Left, `*`, Home,
 * End, the page keys and typeahead over the rows on screen); presses and
 * hover; focus; public state, render counts, spoken output and the agent
 * bridge. Virtualization and reordering come in later steps.
 *
 * Phase 20. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * Every scenario passes `items`; reading them from markup is the element's
 * own test. Rows are focused by script, or by Tab from a text field.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance } from '@uniaria/testing';
import type { KeyboardInput, Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  activeElement,
  byId,
  chord,
  details,
  pause,
  typeText,
  watchKeys,
  watchLinkClicks,
} from '../menu/fixtures';
import {
  COMPONENT,
  FILE_KEYS,
  FILES,
  FILTERS,
  NAMED,
  PAGES,
  focusedRow,
  itemPart,
  row,
  rowsWith,
  shownRows,
  tabIndexes,
  treeMarkup,
} from './fixtures';
import type { TreeItem, TreeProps, TreeState } from './types';

type MountedTree = Mounted<TreeProps, TreeState>;

const PHASE = { phase: 20 } as const;

const EVENTS = ['valueChange', 'expandedKeysChange', 'action'];

const focused = (mounted: MountedTree) => focusedRow(mounted);
const changes = (mounted: MountedTree) => details(mounted, 'valueChange');
const expansions = (mounted: MountedTree) =>
  details(mounted, 'expandedKeysChange');
const actions = (mounted: MountedTree) => details(mounted, 'action');

const sorted = (keys: unknown) => [...(keys as string[])].sort();

/** Focuses a row by script, as a keyboard user who reached it. */
function focusRow(mounted: MountedTree, key: string): void {
  row(mounted, key).focus();
}

/** Focuses the field before the tree, then Tabs into it. */
async function tabIn(
  mounted: MountedTree,
  keyboard: KeyboardInput,
): Promise<void> {
  byId(mounted, 'before').focus();
  await keyboard.tab();
}

/** Ctrl on most platforms, ⌘ on Apple's. */
const selectAllModifier = () =>
  /^Mac/i.test(navigator.platform) ? 'Meta' : 'Control';

export const treeConformance = defineConformance<TreeProps, TreeState>(
  COMPONENT,
  ({ scenario, group }) => {
    group('anatomy', () => {
      scenario(
        'the root is a tree named by labelledBy, with an id and tabindex -1',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
          });
          const root = mounted.part('root');
          expect(root.getAttribute('role')).toBe('tree');
          expect(root.getAttribute('aria-labelledby')).toBe('tree-name');
          expect(root.getAttribute('tabindex')).toBe('-1');
          expect(root.id).not.toBe('');
          for (const name of [
            'aria-multiselectable',
            'aria-disabled',
            'aria-describedby',
            'data-multiple',
            'data-disabled',
            'data-empty',
          ]) {
            expect(root.hasAttribute(name), name).toBe(false);
          }
        },
        PHASE,
      );

      scenario(
        'every row is a treeitem with its own id, level, position and set size, and one tab stop on the first row',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
          });
          const rows = mounted.parts('item');
          expect(rows.map((each) => each.dataset.key)).toEqual(FILE_KEYS);
          for (const each of rows) {
            expect(each.getAttribute('role')).toBe('treeitem');
            expect(each.id).not.toBe('');
            expect(each.hasAttribute('aria-selected')).toBe(false);
            expect(each.hasAttribute('aria-checked')).toBe(false);
          }
          expect(new Set(rows.map((each) => each.id)).size).toBe(8);
          const levels = Object.fromEntries(
            rows.map((each) => [
              each.dataset.key,
              [
                each.getAttribute('aria-level'),
                each.getAttribute('aria-posinset'),
                each.getAttribute('aria-setsize'),
              ],
            ]),
          );
          expect(levels).toEqual({
            docs: ['1', '1', '3'],
            guide: ['2', '1', '2'],
            api: ['2', '2', '2'],
            src: ['1', '2', '3'],
            index: ['2', '1', '2'],
            lib: ['2', '2', '2'],
            util: ['3', '1', '1'],
            readme: ['1', '3', '3'],
          });
          expect(
            row(mounted, 'util').style.getPropertyValue('--tree-level'),
          ).toBe('3');
          expect(
            row(mounted, 'docs').style.getPropertyValue('--tree-level'),
          ).toBe('1');
          expect(tabIndexes(mounted)).toEqual({
            docs: '0',
            guide: '-1',
            api: '-1',
            src: '-1',
            index: '-1',
            lib: '-1',
            util: '-1',
            readme: '-1',
          });
        },
        PHASE,
      );

      scenario(
        'branches carry aria-expanded and data-branch, leaves neither, and the rows under a closed branch are hidden',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['src'] },
          });
          expect(rowsWith(mounted, 'aria-expanded', 'true')).toEqual(['src']);
          expect(rowsWith(mounted, 'aria-expanded', 'false')).toEqual([
            'docs',
            'lib',
          ]);
          for (const key of ['guide', 'api', 'index', 'util', 'readme']) {
            expect(row(mounted, key).hasAttribute('aria-expanded'), key).toBe(
              false,
            );
            expect(row(mounted, key).hasAttribute('data-branch'), key).toBe(
              false,
            );
          }
          for (const key of ['docs', 'src', 'lib']) {
            expect(row(mounted, key).hasAttribute('data-branch'), key).toBe(
              true,
            );
          }
          expect(row(mounted, 'src').hasAttribute('data-expanded')).toBe(true);
          expect(row(mounted, 'docs').hasAttribute('data-expanded')).toBe(
            false,
          );
          expect(shownRows(mounted)).toEqual([
            'docs',
            'src',
            'index',
            'lib',
            'readme',
          ]);
          expect(mounted.state().visibleKeys).toEqual([
            'docs',
            'src',
            'index',
            'lib',
            'readme',
          ]);
        },
        PHASE,
      );

      scenario(
        "the toggle part is hidden from screen readers and carries its row's state",
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['docs'] },
          });
          const docs = itemPart(mounted, 'itemToggle', 'docs');
          const src = itemPart(mounted, 'itemToggle', 'src');
          expect(docs.getAttribute('aria-hidden')).toBe('true');
          expect(docs.hasAttribute('data-branch')).toBe(true);
          expect(docs.hasAttribute('data-expanded')).toBe(true);
          expect(src.hasAttribute('data-branch')).toBe(true);
          expect(src.hasAttribute('data-expanded')).toBe(false);
        },
        PHASE,
      );

      scenario(
        'a label part alone names a row, and its description and extras describe it, unless the extras are hidden',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup({
              labelled: ['readme', 'api'],
              descriptions: { readme: 'Project notes' },
              extras: { readme: '2 KB', api: '4 KB' },
              hiddenExtras: ['api'],
            }),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['docs'] },
          });
          const readme = row(mounted, 'readme');
          const label = itemPart(mounted, 'itemLabel', 'readme');
          const description = itemPart(mounted, 'itemDescription', 'readme');
          const extras = itemPart(mounted, 'itemExtras', 'readme');
          for (const part of [label, description, extras]) {
            expect(part.id).not.toBe('');
          }
          expect(readme.getAttribute('aria-labelledby')).toBe(label.id);
          expect(readme.getAttribute('aria-describedby')).toBe(
            `${description.id} ${extras.id}`,
          );
          const api = row(mounted, 'api');
          expect(api.getAttribute('aria-labelledby')).toBe(
            itemPart(mounted, 'itemLabel', 'api').id,
          );
          expect(api.hasAttribute('aria-describedby')).toBe(false);
          expect(row(mounted, 'docs').hasAttribute('aria-labelledby')).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        'the empty part is hidden while there are items',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
          });
          const empty = mounted.part('empty');
          expect(empty.hidden).toBe(true);
          expect(empty.id).not.toBe('');
          expect(mounted.state().isEmpty).toBe(false);
        },
        PHASE,
      );

      scenario(
        'an empty tree shows its empty part, which describes the root, and the root takes the tab stop',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup({ items: [] }),
            props: { items: [], ...NAMED },
          });
          const empty = mounted.part('empty');
          expect(empty.hidden).toBe(false);
          const root = mounted.part('root');
          expect(root.getAttribute('aria-describedby')).toBe(empty.id);
          expect(root.hasAttribute('data-empty')).toBe(true);
          expect(root.getAttribute('tabindex')).toBe('0');
          expect(mounted.state()).toMatchObject({
            isEmpty: true,
            visibleKeys: [],
            focusedKey: null,
          });
          await tabIn(mounted, keyboard);
          expect(activeElement(mounted)).toBe(root);
        },
        PHASE,
      );
    });

    group('expansion', () => {
      scenario(
        'ArrowRight opens a closed branch and keeps focus; on an open branch it moves to the first child; on a leaf it does nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          const keys = watchKeys(mounted);
          await keyboard.press('ArrowRight');
          keys.stop();
          expect(keys.prevented.ArrowRight).toBe(true);
          expect(expansions(mounted)).toEqual([['docs']]);
          expect(row(mounted, 'docs').getAttribute('aria-expanded')).toBe(
            'true',
          );
          expect(focused(mounted)).toBe('docs');
          expect(shownRows(mounted)).toEqual([
            'docs',
            'guide',
            'api',
            'src',
            'readme',
          ]);
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('guide');
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('guide');
          expect(expansions(mounted)).toEqual([['docs']]);
          expect(mounted.eventNames()).toEqual(['expandedKeysChange']);
        },
        PHASE,
      );

      scenario(
        'ArrowLeft moves a child to its parent, closes an open branch, and does nothing on a closed root',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              defaultExpandedKeys: ['src', 'lib'],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'util');
          await keyboard.press('ArrowLeft');
          expect(focused(mounted)).toBe('lib');
          await keyboard.press('ArrowLeft');
          expect(expansions(mounted)).toEqual([['src']]);
          expect(row(mounted, 'util').hidden).toBe(true);
          expect(focused(mounted)).toBe('lib');
          await keyboard.press('ArrowLeft');
          expect(focused(mounted)).toBe('src');
          await keyboard.press('ArrowLeft');
          expect(expansions(mounted)).toEqual([['src'], []]);
          expect(focused(mounted)).toBe('src');
          await keyboard.press('ArrowLeft');
          expect(focused(mounted)).toBe('src');
          expect(expansions(mounted)).toHaveLength(2);
        },
        PHASE,
      );

      scenario(
        'right to left, ArrowLeft opens and ArrowRight closes',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup({ dir: 'rtl' }),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowLeft');
          expect(expansions(mounted)).toEqual([['docs']]);
          await keyboard.press('ArrowLeft');
          expect(focused(mounted)).toBe('guide');
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('docs');
          await keyboard.press('ArrowRight');
          expect(expansions(mounted)).toEqual([['docs'], []]);
        },
        PHASE,
      );

      scenario(
        '* opens every closed sibling branch of the focused row',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'readme');
          await keyboard.press('*');
          expect(expansions(mounted).map(sorted)).toEqual([['docs', 'src']]);
          expect(row(mounted, 'lib').getAttribute('aria-expanded')).toBe(
            'false',
          );
          expect(focused(mounted)).toBe('readme');
        },
        PHASE,
      );

      scenario(
        'a press on the toggle part opens and closes its branch only, focusing the row, even with a selection mode',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, selectionMode: 'single' },
            events: EVENTS,
          });
          await pointer.click(itemPart(mounted, 'itemToggle', 'src'));
          await expect.poll(() => expansions(mounted)).toEqual([['src']]);
          expect(focused(mounted)).toBe('src');
          await pointer.click(itemPart(mounted, 'itemToggle', 'src'));
          await expect.poll(() => expansions(mounted)).toEqual([['src'], []]);
          expect(mounted.eventNames()).toEqual([
            'expandedKeysChange',
            'expandedKeysChange',
          ]);
          expect(rowsWith(mounted, 'aria-selected', 'true')).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a press on a branch row opens and closes it and reports action; shouldExpandOnPress false keeps it as it is',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          await pointer.click(row(mounted, 'docs'));
          await expect.poll(() => actions(mounted)).toEqual(['docs']);
          expect(mounted.eventNames()).toEqual([
            'expandedKeysChange',
            'action',
          ]);
          expect(expansions(mounted)).toEqual([['docs']]);
          await pointer.click(row(mounted, 'docs'));
          await expect.poll(() => expansions(mounted)).toEqual([['docs'], []]);

          await mounted.setProps({ shouldExpandOnPress: false });
          mounted.clearEvents();
          await pointer.click(row(mounted, 'docs'));
          await expect.poll(() => actions(mounted)).toEqual(['docs']);
          expect(expansions(mounted)).toEqual([]);
          expect(row(mounted, 'docs').getAttribute('aria-expanded')).toBe(
            'false',
          );
        },
        PHASE,
      );

      scenario(
        'Enter and Space on a branch open and close it, as a press does, the keys prevented',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'src');
          const keys = watchKeys(mounted);
          await keyboard.press('Enter');
          await keyboard.press('Space');
          keys.stop();
          expect(keys.prevented).toEqual({ Enter: true, ' ': true });
          expect(expansions(mounted)).toEqual([['src'], []]);
          expect(actions(mounted)).toEqual(['src', 'src']);
          expect(focused(mounted)).toBe('src');
        },
        PHASE,
      );

      scenario(
        'a branch opened under a closed one stays open, and shows when its parent opens',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['lib'] },
            events: EVENTS,
          });
          expect(row(mounted, 'lib').hidden).toBe(true);
          expect(row(mounted, 'util').hidden).toBe(true);
          focusRow(mounted, 'src');
          await keyboard.press('ArrowRight');
          expect(sorted(expansions(mounted)[0])).toEqual(['lib', 'src']);
          expect(row(mounted, 'lib').getAttribute('aria-expanded')).toBe(
            'true',
          );
          expect(row(mounted, 'util').hidden).toBe(false);
        },
        PHASE,
      );

      scenario(
        'controlled, opening only reports the change',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, expandedKeys: [] },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowRight');
          expect(expansions(mounted)).toEqual([['docs']]);
          expect(row(mounted, 'docs').getAttribute('aria-expanded')).toBe(
            'false',
          );
          expect(row(mounted, 'guide').hidden).toBe(true);
          await mounted.setProps({ expandedKeys: ['docs'] });
          expect(row(mounted, 'docs').getAttribute('aria-expanded')).toBe(
            'true',
          );
          expect(row(mounted, 'guide').hidden).toBe(false);
        },
        PHASE,
      );

      scenario(
        'expand() opens a branch and its closed ancestors, and on a leaf its ancestors only',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          await mounted.call('expand', 'util');
          expect(sorted(mounted.state().expandedKeys)).toEqual(['lib', 'src']);
          expect(row(mounted, 'util').hidden).toBe(false);
          await mounted.call('expand', 'docs');
          expect(sorted(mounted.state().expandedKeys)).toEqual([
            'docs',
            'lib',
            'src',
          ]);
          expect(expansions(mounted)).toHaveLength(2);
          await mounted.call('expand', 'docs');
          expect(expansions(mounted)).toHaveLength(2);
        },
        PHASE,
      );

      scenario(
        'collapse() closes one branch and keeps the state of those under it; collapseAll() closes all',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              defaultExpandedKeys: ['docs', 'src', 'lib'],
            },
            events: EVENTS,
          });
          await mounted.call('collapse', 'src');
          expect(sorted(mounted.state().expandedKeys)).toEqual(['docs', 'lib']);
          expect(row(mounted, 'util').hidden).toBe(true);
          await mounted.call('collapseAll');
          expect(mounted.state().expandedKeys).toEqual([]);
          expect(shownRows(mounted)).toEqual(['docs', 'src', 'readme']);
          expect(expansions(mounted)).toHaveLength(2);
        },
        PHASE,
      );

      scenario(
        'expandAll() opens every branch whose children are loaded',
        async ({ mount }) => {
          const items: TreeItem[] = [
            ...FILES,
            { key: 'remote', textValue: 'Remote', items: [] },
          ];
          const mounted = await mount({
            template: treeMarkup({ items }),
            props: { items, ...NAMED },
            events: EVENTS,
          });
          await mounted.call('expandAll');
          expect(sorted(mounted.state().expandedKeys)).toEqual([
            'docs',
            'lib',
            'src',
          ]);
          expect(shownRows(mounted)).toEqual([...FILE_KEYS, 'remote']);
          expect(row(mounted, 'remote').getAttribute('aria-expanded')).toBe(
            'false',
          );
        },
        PHASE,
      );

      scenario(
        'a disabled branch takes focus and opens and closes with the keys and its toggle, but a press or Enter on it does nothing',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, disabledKeys: ['src'] },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('src');
          expect(row(mounted, 'src').getAttribute('aria-disabled')).toBe(
            'true',
          );
          await keyboard.press('ArrowRight');
          expect(expansions(mounted)).toEqual([['src']]);
          await keyboard.press('ArrowRight');
          expect(focused(mounted)).toBe('index');
          expect(row(mounted, 'index').hasAttribute('aria-disabled')).toBe(
            false,
          );
          await keyboard.press('ArrowLeft');
          expect(focused(mounted)).toBe('src');
          await keyboard.press('Enter');
          await keyboard.press('Space');
          await pointer.click(row(mounted, 'src'));
          await pause(100);
          expect(expansions(mounted)).toEqual([['src']]);
          expect(actions(mounted)).toEqual([]);
          await pointer.click(itemPart(mounted, 'itemToggle', 'src'));
          await expect.poll(() => expansions(mounted)).toEqual([['src'], []]);
        },
        PHASE,
      );

      scenario(
        'a branch closing around the focused row moves focus to that branch',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              defaultExpandedKeys: ['src', 'lib'],
            },
          });
          focusRow(mounted, 'util');
          await mounted.call('collapse', 'src');
          await expect.poll(() => focused(mounted)).toBe('src');
          expect(tabIndexes(mounted)).toMatchObject({ src: '0', util: '-1' });
        },
        PHASE,
      );
    });

    group('keyboard', () => {
      scenario(
        'ArrowDown and ArrowUp move through the rows on screen, disabled ones included, and stop at the ends',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              defaultExpandedKeys: ['docs'],
              disabledKeys: ['api'],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          const keys = watchKeys(mounted);
          await keyboard.press('ArrowDown');
          keys.stop();
          expect(keys.prevented.ArrowDown).toBe(true);
          expect(focused(mounted)).toBe('guide');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('api');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('src');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('readme');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('readme');
          await keyboard.press('ArrowUp');
          expect(focused(mounted)).toBe('src');
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowUp');
          expect(focused(mounted)).toBe('docs');
          expect(tabIndexes(mounted)).toMatchObject({
            docs: '0',
            readme: '-1',
          });
          expect(mounted.eventNames()).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Home and End move to the first and last row on screen, and the page keys to the ends of a tree that does not scroll',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['docs'] },
          });
          focusRow(mounted, 'api');
          await keyboard.press('End');
          expect(focused(mounted)).toBe('readme');
          await keyboard.press('Home');
          expect(focused(mounted)).toBe('docs');
          await keyboard.press('PageDown');
          expect(focused(mounted)).toBe('readme');
          await keyboard.press('PageUp');
          expect(focused(mounted)).toBe('docs');
        },
        PHASE,
      );

      scenario(
        'typing moves focus to the next row on screen whose text starts with it',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['docs'] },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          await keyboard.press('i');
          // Index is under the closed Src, so it isn't reached.
          expect(focused(mounted)).toBe('docs');
          await pause(1100);
          await keyboard.press('r');
          expect(focused(mounted)).toBe('readme');
          await pause(1100);
          await typeText(keyboard, 'gu');
          expect(focused(mounted)).toBe('guide');
          expect(mounted.eventNames()).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Space while typing joins the query instead of pressing the row',
        async ({ mount, keyboard }) => {
          const items: TreeItem[] = [
            { key: 'new', textValue: 'New file' },
            { key: 'newer', textValue: 'New folder' },
          ];
          const mounted = await mount({
            template: treeMarkup({ items }),
            props: { items, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'new');
          await typeText(keyboard, 'new f');
          expect(focused(mounted)).toBe('new');
          await typeText(keyboard, 'o');
          expect(focused(mounted)).toBe('newer');
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Enter and Space on a leaf report action and nothing else, without a selection mode',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'readme');
          await keyboard.press('Enter');
          await keyboard.press('Space');
          expect(mounted.eventNames()).toEqual(['action', 'action']);
          expect(actions(mounted)).toEqual(['readme', 'readme']);
        },
        PHASE,
      );

      scenario(
        'Escape is left to the page',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              defaultValue: ['docs'],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          const keys = watchKeys(mounted);
          await keyboard.press('Escape');
          keys.stop();
          expect(keys.prevented.Escape).toBe(false);
          expect(mounted.eventNames()).toEqual([]);
          expect(mounted.state().value).toEqual(['docs']);
        },
        PHASE,
      );
    });

    group('selection', () => {
      scenario(
        'without a selection mode, rows have no aria-selected and a press only reports action',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          await pointer.click(row(mounted, 'readme'));
          await expect.poll(() => actions(mounted)).toEqual(['readme']);
          expect(mounted.eventNames()).toEqual(['action']);
          for (const each of mounted.parts('item')) {
            expect(each.hasAttribute('aria-selected')).toBe(false);
            expect(each.hasAttribute('data-selected')).toBe(false);
          }
        },
        PHASE,
      );

      scenario(
        'single mode: every row reads aria-selected, and a press selects one, then reports action',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, selectionMode: 'single' },
            events: EVENTS,
          });
          expect(rowsWith(mounted, 'aria-selected', 'false')).toEqual(
            FILE_KEYS,
          );
          expect(
            mounted.part('root').hasAttribute('aria-multiselectable'),
          ).toBe(false);
          await pointer.click(row(mounted, 'readme'));
          await expect.poll(() => changes(mounted)).toEqual([['readme']]);
          expect(mounted.eventNames()).toEqual(['valueChange', 'action']);
          expect(rowsWith(mounted, 'aria-selected', 'true')).toEqual([
            'readme',
          ]);
          expect(row(mounted, 'readme').hasAttribute('data-selected')).toBe(
            true,
          );
        },
        PHASE,
      );

      scenario(
        'single mode: a press on a branch selects it, opens it and reports action, in that order',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              defaultValue: ['readme'],
            },
            events: EVENTS,
          });
          await pointer.click(row(mounted, 'docs'));
          await expect.poll(() => actions(mounted)).toEqual(['docs']);
          expect(mounted.eventNames()).toEqual([
            'valueChange',
            'expandedKeysChange',
            'action',
          ]);
          expect(changes(mounted)).toEqual([['docs']]);
          expect(expansions(mounted)).toEqual([['docs']]);
        },
        PHASE,
      );

      scenario(
        'single mode: the selected row again changes nothing but reports action, and the selection never empties',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              defaultValue: ['readme'],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'readme');
          await keyboard.press('Space');
          await keyboard.press('Enter');
          expect(changes(mounted)).toEqual([]);
          expect(actions(mounted)).toEqual(['readme', 'readme']);
          expect(mounted.state().value).toEqual(['readme']);
        },
        PHASE,
      );

      scenario(
        'selection does not follow focus',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, selectionMode: 'single' },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowDown');
          await keyboard.press('End');
          await keyboard.press('r');
          expect(changes(mounted)).toEqual([]);
          expect(rowsWith(mounted, 'aria-selected', 'true')).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'multiple mode: the root is multiselectable, and a press, Enter or Space toggles a row',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, selectionMode: 'multiple' },
            events: EVENTS,
          });
          const root = mounted.part('root');
          expect(root.getAttribute('aria-multiselectable')).toBe('true');
          expect(root.hasAttribute('data-multiple')).toBe(true);
          await pointer.click(row(mounted, 'readme'));
          await expect.poll(() => changes(mounted)).toEqual([['readme']]);
          focusRow(mounted, 'src');
          await keyboard.press('Space');
          expect(sorted(changes(mounted)[1])).toEqual(['readme', 'src']);
          focusRow(mounted, 'readme');
          await keyboard.press('Enter');
          expect(changes(mounted)[2]).toEqual(['src']);
          expect(rowsWith(mounted, 'aria-selected', 'true')).toEqual(['src']);
        },
        PHASE,
      );

      scenario(
        'multiple mode: Shift+ArrowDown selects the range from the anchor over the rows on screen',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'multiple',
              defaultExpandedKeys: ['docs'],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'guide');
          await keyboard.press('Space');
          await chord(keyboard, ['Shift'], 'ArrowDown');
          await chord(keyboard, ['Shift'], 'ArrowDown');
          expect(focused(mounted)).toBe('src');
          expect(rowsWith(mounted, 'aria-selected', 'true')).toEqual([
            'guide',
            'api',
            'src',
          ]);
          expect(row(mounted, 'index').getAttribute('aria-selected')).toBe(
            'false',
          );
          expect(actions(mounted)).toEqual(['guide']);
        },
        PHASE,
      );

      scenario(
        'multiple mode: Shift+click selects the range from the anchor',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'multiple',
              defaultExpandedKeys: ['docs'],
            },
            events: EVENTS,
          });
          await pointer.click(row(mounted, 'guide'));
          await keyboard.down('Shift');
          await pointer.click(row(mounted, 'src'));
          await keyboard.up('Shift');
          await expect
            .poll(() => rowsWith(mounted, 'aria-selected', 'true'))
            .toEqual(['guide', 'api', 'src']);
        },
        PHASE,
      );

      scenario(
        'multiple mode: Ctrl+A selects every enabled row on screen',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'multiple',
              defaultExpandedKeys: ['docs'],
              disabledKeys: ['api'],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          const keys = watchKeys(mounted);
          await chord(keyboard, [selectAllModifier()], 'a');
          keys.stop();
          expect(keys.prevented.a).toBe(true);
          expect(sorted(changes(mounted)[0])).toEqual([
            'docs',
            'guide',
            'readme',
            'src',
          ]);
          expect(row(mounted, 'index').getAttribute('aria-selected')).toBe(
            'false',
          );
        },
        PHASE,
      );

      scenario(
        'closing a branch keeps its rows selected',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'multiple',
              defaultExpandedKeys: ['docs'],
              defaultValue: ['guide'],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowLeft');
          expect(mounted.state().value).toEqual(['guide']);
          expect(row(mounted, 'guide').getAttribute('aria-selected')).toBe(
            'true',
          );
          expect(changes(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'controlled, a press only reports the change',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              value: [],
            },
            events: EVENTS,
          });
          focusRow(mounted, 'readme');
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([['readme']]);
          expect(row(mounted, 'readme').getAttribute('aria-selected')).toBe(
            'false',
          );
          await mounted.setProps({ value: ['readme'] });
          expect(row(mounted, 'readme').getAttribute('aria-selected')).toBe(
            'true',
          );
        },
        PHASE,
      );

      scenario(
        'a disabled row takes focus but selects nothing and reports nothing',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'multiple',
              disabledKeys: ['readme'],
            },
            events: EVENTS,
          });
          await pointer.click(row(mounted, 'readme'));
          await expect.poll(() => focused(mounted)).toBe('readme');
          await keyboard.press('Space');
          await keyboard.press('Enter');
          await pause(100);
          expect(mounted.eventNames()).toEqual([]);
          const readme = row(mounted, 'readme');
          expect(readme.getAttribute('aria-disabled')).toBe('true');
          expect(readme.hasAttribute('data-disabled')).toBe(true);
          expect(readme.getAttribute('aria-selected')).toBe('false');
        },
        PHASE,
      );
    });

    group('checkboxes', () => {
      const CHECKABLE = {
        items: FILTERS,
        labelledBy: 'tree-name',
        isCheckable: true,
        defaultExpandedKeys: ['fruit', 'vegetables'],
      } as const;
      const filters = (options: { hasCheckboxes?: boolean } = {}) =>
        treeMarkup({
          items: FILTERS,
          name: 'Filters',
          hasCheckboxes: options.hasCheckboxes ?? true,
        });

      scenario(
        'rows read aria-checked, never aria-selected, and the root is multiselectable',
        async ({ mount }) => {
          const mounted = await mount({
            template: filters(),
            props: { ...CHECKABLE, defaultValue: ['apple'] },
          });
          const root = mounted.part('root');
          expect(root.getAttribute('aria-multiselectable')).toBe('true');
          expect(root.hasAttribute('data-multiple')).toBe(true);
          for (const each of mounted.parts('item')) {
            expect(each.hasAttribute('aria-selected')).toBe(false);
            expect(each.hasAttribute('data-checkable')).toBe(true);
          }
          expect(rowsWith(mounted, 'aria-checked', 'true')).toEqual(['apple']);
          expect(rowsWith(mounted, 'aria-checked', 'mixed')).toEqual(['fruit']);
          expect(rowsWith(mounted, 'aria-checked', 'false')).toEqual([
            'banana',
            'cherry',
            'vegetables',
            'carrot',
            'leek',
          ]);
        },
        PHASE,
      );

      scenario(
        'checked rows carry data-selected and mixed ones data-indeterminate, on the row and its checkbox part, which is hidden',
        async ({ mount }) => {
          const mounted = await mount({
            template: filters(),
            props: { ...CHECKABLE, defaultValue: ['apple'] },
          });
          const apple = itemPart(mounted, 'itemCheckbox', 'apple');
          const fruit = itemPart(mounted, 'itemCheckbox', 'fruit');
          expect(apple.getAttribute('aria-hidden')).toBe('true');
          expect(row(mounted, 'apple').hasAttribute('data-selected')).toBe(
            true,
          );
          expect(apple.hasAttribute('data-selected')).toBe(true);
          expect(apple.hasAttribute('data-indeterminate')).toBe(false);
          expect(row(mounted, 'fruit').hasAttribute('data-indeterminate')).toBe(
            true,
          );
          expect(fruit.hasAttribute('data-indeterminate')).toBe(true);
          expect(fruit.hasAttribute('data-selected')).toBe(false);
          expect(row(mounted, 'banana').hasAttribute('data-selected')).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        'Space checks a leaf, and the branch above follows; then action',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: filters(),
            props: CHECKABLE,
            events: EVENTS,
          });
          focusRow(mounted, 'apple');
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([['apple']]);
          expect(mounted.eventNames()).toEqual(['valueChange', 'action']);
          expect(row(mounted, 'fruit').getAttribute('aria-checked')).toBe(
            'mixed',
          );
          focusRow(mounted, 'banana');
          await keyboard.press('Enter');
          expect(changes(mounted)[1]).toEqual(['apple', 'banana']);
          // Cherry is disabled, so Fruit is checked without it.
          expect(row(mounted, 'fruit').getAttribute('aria-checked')).toBe(
            'true',
          );
          expect(row(mounted, 'cherry').getAttribute('aria-checked')).toBe(
            'false',
          );
        },
        PHASE,
      );

      scenario(
        'a press on a branch checks every usable row under it without opening or closing it, then unchecks them',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: filters(),
            props: CHECKABLE,
            events: EVENTS,
          });
          await pointer.click(row(mounted, 'fruit'));
          await expect
            .poll(() => changes(mounted))
            .toEqual([['apple', 'banana']]);
          expect(mounted.eventNames()).toEqual(['valueChange', 'action']);
          expect(row(mounted, 'fruit').getAttribute('aria-expanded')).toBe(
            'true',
          );
          expect(rowsWith(mounted, 'aria-checked', 'true')).toEqual([
            'fruit',
            'apple',
            'banana',
          ]);
          await pointer.click(row(mounted, 'fruit'));
          await expect.poll(() => changes(mounted)).toHaveLength(2);
          expect(changes(mounted)[1]).toEqual([]);
          expect(row(mounted, 'fruit').getAttribute('aria-expanded')).toBe(
            'true',
          );
        },
        PHASE,
      );

      scenario(
        'a press on the checkbox part checks its row only, with no action, and focuses the row',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: filters(),
            props: CHECKABLE,
            events: EVENTS,
          });
          await pointer.click(itemPart(mounted, 'itemCheckbox', 'carrot'));
          await expect.poll(() => changes(mounted)).toEqual([['carrot']]);
          expect(mounted.eventNames()).toEqual(['valueChange']);
          expect(focused(mounted)).toBe('carrot');
        },
        PHASE,
      );

      scenario(
        'selectionMode is ignored while the rows are checkboxes',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: filters(),
            props: { ...CHECKABLE, selectionMode: 'single' },
            events: EVENTS,
          });
          focusRow(mounted, 'leek');
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([['leek']]);
          for (const each of mounted.parts('item')) {
            expect(each.hasAttribute('aria-selected')).toBe(false);
          }
          expect(row(mounted, 'leek').getAttribute('aria-checked')).toBe(
            'true',
          );
        },
        PHASE,
      );

      scenario(
        'the strategy says what the value lists when a branch is checked',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: filters(),
            props: { ...CHECKABLE, checkStrategy: 'branch' },
            events: EVENTS,
          });
          focusRow(mounted, 'fruit');
          await keyboard.press('Space');
          expect(changes(mounted)[0]).toEqual(['fruit', 'apple', 'banana']);
          await keyboard.press('Space');
          await mounted.setProps({ checkStrategy: 'trunk' });
          await keyboard.press('Space');
          expect(changes(mounted)[2]).toEqual(['fruit']);
          await keyboard.press('Space');
          await mounted.setProps({ checkStrategy: 'independent' });
          await keyboard.press('Space');
          expect(changes(mounted)[4]).toEqual(['fruit']);
          expect(row(mounted, 'apple').getAttribute('aria-checked')).toBe(
            'false',
          );
          expect(row(mounted, 'fruit').getAttribute('aria-checked')).toBe(
            'true',
          );
        },
        PHASE,
      );

      scenario(
        'a row with no checkbox has no aria-checked, a press does not check it, and cascades look through it',
        async ({ mount, keyboard }) => {
          const items: TreeItem[] = [
            {
              key: 'all',
              textValue: 'All',
              isCheckable: false,
              items: [
                { key: 'one', textValue: 'One' },
                { key: 'two', textValue: 'Two' },
              ],
            },
          ];
          const mounted = await mount({
            template: treeMarkup({ items, hasCheckboxes: true }),
            props: {
              items,
              ...NAMED,
              isCheckable: true,
              defaultExpandedKeys: ['all'],
              defaultValue: ['one'],
            },
            events: EVENTS,
          });
          const all = row(mounted, 'all');
          expect(all.hasAttribute('aria-checked')).toBe(false);
          expect(all.hasAttribute('data-checkable')).toBe(false);
          expect(row(mounted, 'one').getAttribute('aria-checked')).toBe('true');
          focusRow(mounted, 'all');
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([]);
          // A branch without a checkbox opens and closes as in any tree.
          expect(expansions(mounted)).toEqual([[]]);
          expect(actions(mounted)).toEqual(['all']);
        },
        PHASE,
      );

      scenario(
        "keys the tree doesn't hold stay in the value",
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: filters(),
            props: { ...CHECKABLE, defaultValue: ['gone'] },
            events: EVENTS,
          });
          focusRow(mounted, 'carrot');
          await keyboard.press('Space');
          expect(sorted(changes(mounted)[0])).toEqual(['carrot', 'gone']);
        },
        PHASE,
      );

      scenario(
        'a disabled row keeps its state and checks nothing',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: filters(),
            props: { ...CHECKABLE, defaultValue: ['cherry'] },
            events: EVENTS,
          });
          expect(row(mounted, 'cherry').getAttribute('aria-checked')).toBe(
            'true',
          );
          focusRow(mounted, 'cherry');
          await keyboard.press('Space');
          await pointer.click(itemPart(mounted, 'itemCheckbox', 'cherry'));
          await pause(100);
          expect(mounted.eventNames()).toEqual([]);
          expect(row(mounted, 'cherry').getAttribute('aria-checked')).toBe(
            'true',
          );
        },
        PHASE,
      );
    });

    group('links', () => {
      scenario(
        'a link row is an anchor with its href, which it loses while disabled, and is never selected',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: {
              items: PAGES,
              ...NAMED,
              selectionMode: 'single',
              disabledKeys: ['guides'],
            },
          });
          const home = row(mounted, 'home');
          expect(home.tagName).toBe('A');
          expect(home.getAttribute('href')).toBe('#home');
          expect(home.getAttribute('role')).toBe('treeitem');
          expect(home.hasAttribute('data-link')).toBe(true);
          expect(home.hasAttribute('aria-selected')).toBe(false);
          expect(row(mounted, 'guides').hasAttribute('href')).toBe(false);
          expect(row(mounted, 'about').getAttribute('aria-selected')).toBe(
            'false',
          );
          expect(row(mounted, 'about').hasAttribute('data-link')).toBe(false);
          await mounted.setProps({ disabledKeys: [] });
          expect(row(mounted, 'guides').getAttribute('href')).toBe('#guides');
        },
        PHASE,
      );

      scenario(
        'a press opens a link through its own click, unprevented, and reports nothing',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: { items: PAGES, ...NAMED, selectionMode: 'single' },
            events: EVENTS,
          });
          const links = watchLinkClicks(mounted);
          await pointer.click(row(mounted, 'home'));
          await pause(100);
          links.stop();
          expect(links.clicks).toMatchObject([
            { key: 'home', href: '#home', wasPrevented: false },
          ]);
          expect(mounted.eventNames()).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Enter on a link is left to the browser; Space clicks it with the modifiers held',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: { items: PAGES, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'home');
          const keys = watchKeys(mounted);
          const links = watchLinkClicks(mounted);
          await keyboard.press('Enter');
          await keyboard.press('Space');
          await chord(keyboard, ['Shift'], 'Space');
          await pause(100);
          keys.stop();
          links.stop();
          expect(keys.prevented.Enter).toBe(false);
          expect(keys.prevented[' ']).toBe(true);
          expect(links.clicks).toMatchObject([
            { key: 'home', shiftKey: false, wasPrevented: false },
            { key: 'home', shiftKey: false, wasPrevented: false },
            { key: 'home', shiftKey: true, wasPrevented: false },
          ]);
          expect(mounted.eventNames()).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a link that is a branch opens with ArrowRight and its toggle; a press follows the link',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: { items: PAGES, ...NAMED },
            events: EVENTS,
          });
          focusRow(mounted, 'guides');
          await keyboard.press('ArrowRight');
          expect(expansions(mounted)).toEqual([['guides']]);
          // The toggle sits inside the anchor: its click must not navigate.
          const toggled = watchLinkClicks(mounted);
          await pointer.click(itemPart(mounted, 'itemToggle', 'guides'));
          await expect
            .poll(() => expansions(mounted))
            .toEqual([['guides'], []]);
          toggled.stop();
          expect(toggled.clicks.every((click) => click.wasPrevented)).toBe(
            true,
          );
          const links = watchLinkClicks(mounted);
          await pointer.click(row(mounted, 'guides'));
          await pause(100);
          links.stop();
          expect(links.clicks).toMatchObject([
            { key: 'guides', wasPrevented: false },
          ]);
          expect(expansions(mounted)).toHaveLength(2);
          expect(mounted.eventNames()).not.toContain('action');
        },
        PHASE,
      );

      scenario(
        'a disabled link opens nothing, from a press, Enter or Space',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: { items: PAGES, ...NAMED, disabledKeys: ['home'] },
            events: EVENTS,
          });
          const links = watchLinkClicks(mounted);
          await pointer.click(row(mounted, 'home'));
          focusRow(mounted, 'home');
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

      scenario(
        'the current row reads aria-current="page" and is the tab stop until focus moves',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: { items: PAGES, ...NAMED, currentKey: 'about' },
          });
          const about = row(mounted, 'about');
          expect(about.getAttribute('aria-current')).toBe('page');
          expect(about.hasAttribute('data-current')).toBe(true);
          expect(row(mounted, 'home').hasAttribute('aria-current')).toBe(false);
          expect(tabIndexes(mounted)).toMatchObject({
            home: '-1',
            about: '0',
          });
          focusRow(mounted, 'home');
          expect(tabIndexes(mounted)).toMatchObject({
            home: '0',
            about: '-1',
          });
          await mounted.setProps({ currentKey: 'home' });
          expect(about.hasAttribute('aria-current')).toBe(false);
          expect(row(mounted, 'home').getAttribute('aria-current')).toBe(
            'page',
          );
        },
        PHASE,
      );
    });

    group('loading', () => {
      const LAZY: readonly TreeItem[] = [
        { key: 'remote', textValue: 'Remote', items: [] },
        { key: 'local', textValue: 'Local' },
      ];

      scenario(
        'a branch whose children are not loaded opens like any other, reads busy while loading, and shows its children once they arrive',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup({ items: LAZY }),
            props: { items: LAZY, ...NAMED },
            events: EVENTS,
          });
          const remote = row(mounted, 'remote');
          expect(remote.getAttribute('aria-expanded')).toBe('false');
          expect(remote.hasAttribute('data-branch')).toBe(true);
          focusRow(mounted, 'remote');
          await keyboard.press('ArrowRight');
          expect(expansions(mounted)).toEqual([['remote']]);
          expect(remote.getAttribute('aria-expanded')).toBe('true');
          expect(focused(mounted)).toBe('remote');

          await mounted.setProps({ loadingKeys: ['remote'] });
          expect(remote.getAttribute('aria-busy')).toBe('true');
          expect(remote.hasAttribute('data-loading')).toBe(true);

          const loaded: TreeItem[] = [
            {
              key: 'remote',
              textValue: 'Remote',
              items: [{ key: 'file', textValue: 'File' }],
            },
            { key: 'local', textValue: 'Local' },
          ];
          // The markup has no row for File: the state lists it all the same.
          await mounted.setProps({ items: loaded, loadingKeys: [] });
          expect(remote.hasAttribute('aria-busy')).toBe(false);
          expect(remote.hasAttribute('data-loading')).toBe(false);
          expect(mounted.state().visibleKeys).toEqual([
            'remote',
            'file',
            'local',
          ]);
          expect(focused(mounted)).toBe('remote');
        },
        PHASE,
      );
    });

    group('focus', () => {
      scenario(
        'Tab enters at the first row, then at the row focused last; Shift+Tab leaves',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
          });
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('docs');
          await keyboard.press('ArrowDown');
          await keyboard.tab();
          expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
          await keyboard.tab({ isBackward: true });
          expect(focused(mounted)).toBe('src');
          await keyboard.tab({ isBackward: true });
          expect(activeElement(mounted)).toBe(byId(mounted, 'before'));
        },
        PHASE,
      );

      scenario(
        'before any focus, Tab enters at the first selected row on screen',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'multiple',
              defaultValue: ['util', 'readme', 'src'],
            },
          });
          // Util is under a closed branch, so Src is the first on screen.
          expect(mounted.state().focusedKey).toBe('src');
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('src');
        },
        PHASE,
      );

      scenario(
        'before any focus, Tab enters at the first checked row on screen',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup({
              items: FILTERS,
              name: 'Filters',
              hasCheckboxes: true,
            }),
            props: {
              items: FILTERS,
              ...NAMED,
              isCheckable: true,
              defaultExpandedKeys: ['vegetables'],
              defaultValue: ['apple', 'leek'],
            },
          });
          // Apple is under the closed Fruit, so Leek is the first on screen.
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('leek');
        },
        PHASE,
      );

      scenario(
        'before any focus, the current row comes before the selected one',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              defaultValue: ['src'],
              currentKey: 'readme',
            },
          });
          await tabIn(mounted, keyboard);
          expect(focused(mounted)).toBe('readme');
        },
        PHASE,
      );

      scenario(
        'with no selected row on screen, the first row is the tab stop',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              defaultValue: ['util'],
              currentKey: 'guide',
            },
          });
          // Util and Guide are under closed branches.
          expect(tabIndexes(mounted)).toMatchObject({
            docs: '0',
            guide: '-1',
            util: '-1',
          });
        },
        PHASE,
      );

      scenario(
        'when the focused row is removed, focus moves to the next row on screen',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['docs'] },
          });
          focusRow(mounted, 'api');
          const items: TreeItem[] = [
            {
              key: 'docs',
              textValue: 'Docs',
              items: [{ key: 'guide', textValue: 'Guide' }],
            },
            ...FILES.slice(1),
          ];
          await mounted.setProps({ items });
          await expect.poll(() => focused(mounted)).toBe('src');
        },
        PHASE,
      );

      scenario(
        'keyboard focus shows focus-visible on the row; a press focuses it without',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
          });
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowDown');
          const src = row(mounted, 'src');
          expect(src.hasAttribute('data-focused')).toBe(true);
          expect(src.hasAttribute('data-focus-visible')).toBe(true);
          expect(row(mounted, 'docs').hasAttribute('data-focused')).toBe(false);
          await pointer.down(row(mounted, 'readme'));
          expect(focused(mounted)).toBe('readme');
          const readme = row(mounted, 'readme');
          expect(readme.hasAttribute('data-pressed')).toBe(true);
          await pointer.up();
          expect(readme.hasAttribute('data-focus-visible')).toBe(false);
          expect(readme.hasAttribute('data-pressed')).toBe(false);
        },
        PHASE,
      );
    });

    group('pointer', () => {
      scenario(
        'a press acts on release over the row it started on',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          await pointer.down(row(mounted, 'readme'));
          expect(actions(mounted)).toEqual([]);
          await pointer.up();
          await expect.poll(() => actions(mounted)).toEqual(['readme']);
          await pointer.down(row(mounted, 'readme'));
          await pointer.moveOutside(mounted.part('root'));
          await pointer.up();
          await pause(100);
          expect(actions(mounted)).toEqual(['readme']);
        },
        PHASE,
      );

      scenario(
        'a hovering mouse marks the row without moving focus, and never marks a disabled row',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, disabledKeys: ['readme'] },
          });
          focusRow(mounted, 'docs');
          await pointer.move(row(mounted, 'src'));
          expect(row(mounted, 'src').hasAttribute('data-hovered')).toBe(true);
          expect(focused(mounted)).toBe('docs');
          await pointer.move(row(mounted, 'readme'));
          expect(row(mounted, 'src').hasAttribute('data-hovered')).toBe(false);
          expect(row(mounted, 'readme').hasAttribute('data-hovered')).toBe(
            false,
          );
        },
        PHASE,
      );
    });

    group('states', () => {
      scenario(
        'isDisabled disables the tree and every row: no tab stop, nothing opens or reports',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, isDisabled: true },
            events: EVENTS,
          });
          const root = mounted.part('root');
          expect(root.getAttribute('aria-disabled')).toBe('true');
          expect(root.hasAttribute('data-disabled')).toBe(true);
          for (const each of mounted.parts('item')) {
            expect(each.getAttribute('aria-disabled')).toBe('true');
            expect(each.hasAttribute('data-disabled')).toBe(true);
            expect(each.hasAttribute('tabindex')).toBe(false);
          }
          expect(root.getAttribute('tabindex')).not.toBe('0');
          await pointer.click(row(mounted, 'readme'));
          await pause(100);
          expect(mounted.eventNames()).toEqual([]);
          expect(mounted.state().isDisabled).toBe(true);
        },
        PHASE,
      );
    });

    group('state', () => {
      scenario(
        'public state follows the value, the open branches, the rows on screen and the tab stop',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              defaultValue: ['api'],
            },
          });
          // API is under a closed branch, so the first row is the tab stop.
          // Step 2's suite checks the state virtualization adds.
          expect(mounted.state()).toMatchObject({
            value: ['api'],
            expandedKeys: [],
            visibleKeys: ['docs', 'src', 'readme'],
            focusedKey: 'docs',
            isEmpty: false,
            isDisabled: false,
          });
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowRight');
          expect(mounted.state().expandedKeys).toEqual(['docs']);
          expect(mounted.state().visibleKeys).toEqual([
            'docs',
            'guide',
            'api',
            'src',
            'readme',
          ]);
          await keyboard.press('ArrowDown');
          expect(mounted.state().focusedKey).toBe('guide');
          await keyboard.press('Enter');
          expect(mounted.state().value).toEqual(['guide']);
          byId(mounted, 'after').focus();
          expect(mounted.state().focusedKey).toBe('guide');
          expect(tabIndexes(mounted)).toMatchObject({ guide: '0', docs: '-1' });
        },
        PHASE,
      );

      scenario(
        'moving, opening, typing, hovering and selecting, uncontrolled, never re-render the owner',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, selectionMode: 'multiple' },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          focusRow(mounted, 'docs');
          await keyboard.press('ArrowRight');
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          await keyboard.press('r');
          await pointer.move(row(mounted, 'src'));
          await pointer.click(itemPart(mounted, 'itemToggle', 'src'));
          await pointer.click(row(mounted, 'index'));
          await mounted.call('collapseAll');
          await expect.poll(() => changes(mounted)).toHaveLength(2);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'checking, uncontrolled, never re-renders the owner',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: treeMarkup({
              items: FILTERS,
              name: 'Filters',
              hasCheckboxes: true,
            }),
            props: {
              items: FILTERS,
              ...NAMED,
              isCheckable: true,
              defaultExpandedKeys: ['fruit'],
            },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          await pointer.click(itemPart(mounted, 'itemCheckbox', 'fruit'));
          await expect
            .poll(() => changes(mounted))
            .toEqual([['apple', 'banana']]);
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          expect(changes(mounted)[1]).toEqual(['banana']);
          expect(row(mounted, 'fruit').getAttribute('aria-checked')).toBe(
            'mixed',
          );
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });

    group('spoken output', () => {
      scenario(
        'reads the tree and its rows with level, position, set size and state, and leaves closed rows unread',
        async ({ mount, spoken }) => {
          await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              defaultExpandedKeys: ['docs'],
              defaultValue: ['guide'],
            },
          });
          const phrases = await spoken();
          expect(phrases).toContain('tree, Files, orientated vertically');
          expect(phrases).toContain(
            'treeitem, Docs, expanded, level 1, position 1, not selected, set size 3',
          );
          expect(phrases).toContain(
            'treeitem, Guide, level 2, position 1, selected, set size 2',
          );
          expect(phrases).toContain(
            'treeitem, Src, not expanded, level 1, position 2, not selected, set size 3',
          );
          expect(phrases.some((phrase) => phrase.includes('Index'))).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        'reads a tree that selects several rows as multi-selectable',
        async ({ mount, spoken }) => {
          await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, selectionMode: 'multiple' },
          });
          expect(await spoken()).toContain(
            'tree, Files, orientated vertically, multi-selectable',
          );
        },
        PHASE,
      );

      scenario(
        'reads checkboxes: partially checked, checked, and disabled',
        async ({ mount, spoken }) => {
          await mount({
            template: treeMarkup({
              items: FILTERS,
              name: 'Filters',
              hasCheckboxes: true,
            }),
            props: {
              items: FILTERS,
              ...NAMED,
              isCheckable: true,
              defaultExpandedKeys: ['fruit'],
              defaultValue: ['apple'],
            },
          });
          const phrases = await spoken();
          expect(phrases).toContain(
            'tree, Filters, orientated vertically, multi-selectable',
          );
          expect(phrases).toContain(
            'treeitem, Fruit, partially checked, expanded, level 1, position 1, set size 2',
          );
          expect(phrases).toContain(
            'treeitem, Apple, checked, level 2, position 1, set size 3',
          );
          expect(phrases).toContain(
            'treeitem, Cherry, not checked, disabled, level 2, position 3, set size 3',
          );
        },
        PHASE,
      );

      scenario(
        'reads a loading branch as busy, and a row by its label part with its description and extras',
        async ({ mount, spoken }) => {
          await mount({
            template: treeMarkup({
              labelled: ['readme'],
              descriptions: { readme: 'Project notes' },
              extras: { readme: '2 KB' },
            }),
            props: {
              items: FILES,
              ...NAMED,
              defaultExpandedKeys: ['src'],
              loadingKeys: ['src'],
            },
          });
          const phrases = await spoken();
          expect(phrases).toContain(
            'treeitem, Src, busy, expanded, level 1, position 2, set size 3',
          );
          expect(phrases).toContain(
            'treeitem, Readme, Project notes 2 KB, level 1, position 3, set size 3',
          );
        },
        PHASE,
      );

      scenario(
        'reads links and the current page',
        async ({ mount, spoken }) => {
          await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: { items: PAGES, ...NAMED, currentKey: 'home' },
          });
          const phrases = await spoken();
          expect(phrases).toContain('tree, Pages, orientated vertically');
          expect(phrases).toContain(
            'treeitem, Home, current page, level 1, position 1, set size 3',
          );
          expect(phrases).toContain(
            'treeitem, Guides, not expanded, level 1, position 2, set size 3',
          );
        },
        PHASE,
      );

      scenario(
        'reads an empty tree with its empty part',
        async ({ mount, spoken }) => {
          await mount({
            template: treeMarkup({ items: [] }),
            props: { items: [], ...NAMED },
          });
          expect(await spoken()).toContain(
            'tree, Files, No files, orientated vertically',
          );
        },
        PHASE,
      );
    });

    group('agent bridge', () => {
      /** The page's trees an agent sees under `label`. */
      const listed = (label: string) =>
        createAgent()
          .snapshot()
          .filter(
            (entry) =>
              entry.component === 'tree' &&
              entry.label === label &&
              !entry.offPage,
          );

      const EXPANSION = [
        'setExpanded',
        'expand',
        'collapse',
        'expandAll',
        'collapseAll',
      ];

      scenario(
        'lists the tree with its open branches, every row as an item and the expansion actions',
        async ({ mount }) => {
          await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, defaultExpandedKeys: ['docs'] },
          });
          const [entry, ...others] = listed('Files');
          expect(others).toEqual([]);
          expect(entry).toMatchObject({
            component: 'tree',
            label: 'Files',
            expanded: ['docs'],
            items: [
              { value: 'docs', label: 'Docs' },
              { value: 'guide', label: 'Guide' },
              { value: 'api', label: 'API' },
              { value: 'src', label: 'Src' },
              { value: 'index', label: 'Index' },
              { value: 'lib', label: 'Lib' },
              { value: 'util', label: 'Util' },
              { value: 'readme', label: 'Readme' },
            ],
          });
          expect(entry!.actions).toEqual(expect.arrayContaining(EXPANSION));
          expect(entry).not.toHaveProperty('value');
          expect(entry).not.toHaveProperty('multiple');
          expect(entry).not.toHaveProperty('checked');
        },
        PHASE,
      );

      scenario(
        'a tree that selects reports its value and that it selects several',
        async ({ mount }) => {
          await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'multiple',
              defaultValue: ['api', 'readme'],
            },
          });
          const [entry] = listed('Files');
          expect(entry).toMatchObject({
            value: ['api', 'readme'],
            multiple: true,
          });
          expect(entry!.actions).toEqual(
            expect.arrayContaining([...EXPANSION, 'setValue']),
          );
          expect(entry).not.toHaveProperty('checked');
        },
        PHASE,
      );

      scenario(
        'expand opens a row by its label, with its ancestors, rendering nothing',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          const result = await createAgent().act({
            steps: [{ ref: 'Files', action: 'expand', args: ['Lib'] }],
          });
          expect(result.error).toBeUndefined();
          expect(result.ok).toBe(true);
          expect(sorted(mounted.state().expandedKeys)).toEqual(['lib', 'src']);
          expect(row(mounted, 'util').hidden).toBe(false);
          expect(expansions(mounted)).toHaveLength(1);
          expect(listed('Files')[0]).toMatchObject({
            expanded: expect.arrayContaining(['lib', 'src']),
          });
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'setExpanded opens exactly the branches it names',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              defaultExpandedKeys: ['src', 'lib'],
            },
            events: EVENTS,
          });
          const result = await createAgent().act({
            steps: [{ ref: 'Files', action: 'setExpanded', args: [['Docs']] }],
          });
          expect(result.error).toBeUndefined();
          expect(result.ok).toBe(true);
          expect(expansions(mounted)).toEqual([['docs']]);
          expect(shownRows(mounted)).toEqual([
            'docs',
            'guide',
            'api',
            'src',
            'readme',
          ]);
        },
        PHASE,
      );

      scenario(
        'setValue selects a row by its label; a disabled row or a tree that does not select refuses it',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup(),
            props: {
              items: FILES,
              ...NAMED,
              selectionMode: 'single',
              disabledKeys: ['src'],
            },
            events: EVENTS,
          });
          const result = await createAgent().act({
            steps: [{ ref: 'Files', action: 'setValue', args: ['Readme'] }],
          });
          expect(result.ok).toBe(true);
          expect(changes(mounted)).toEqual([['readme']]);
          expect(listed('Files')[0]).toMatchObject({ value: 'readme' });

          const refused = await createAgent().act({
            steps: [{ ref: 'Files', action: 'setValue', args: ['Src'] }],
          });
          expect(refused.ok).toBe(false);

          await mounted.setProps({ selectionMode: 'none' });
          const none = await createAgent().act({
            steps: [{ ref: 'Files', action: 'setValue', args: ['Docs'] }],
          });
          expect(none.ok).toBe(false);
          expect(changes(mounted)).toEqual([['readme']]);
        },
        PHASE,
      );

      scenario(
        'setValue refuses a link',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup({ items: PAGES, name: 'Pages' }),
            props: { items: PAGES, ...NAMED, selectionMode: 'single' },
            events: EVENTS,
          });
          const refused = await createAgent().act({
            steps: [{ ref: 'Pages', action: 'setValue', args: ['Home'] }],
          });
          expect(refused.ok).toBe(false);
          expect(changes(mounted)).toEqual([]);
          const result = await createAgent().act({
            steps: [{ ref: 'Pages', action: 'setValue', args: ['About'] }],
          });
          expect(result.error).toBeUndefined();
          expect(changes(mounted)).toEqual([['about']]);
        },
        PHASE,
      );

      scenario(
        'a checkable tree reports checked, and setChecked checks rows by their labels as a press does',
        async ({ mount }) => {
          const mounted = await mount({
            template: treeMarkup({
              items: FILTERS,
              name: 'Filters',
              hasCheckboxes: true,
            }),
            props: {
              items: FILTERS,
              ...NAMED,
              isCheckable: true,
              defaultValue: ['carrot'],
            },
            events: EVENTS,
          });
          const [entry] = listed('Filters');
          expect(entry).toMatchObject({ checked: ['carrot'] });
          expect(entry).not.toHaveProperty('value');
          expect(entry!.actions).toEqual(
            expect.arrayContaining([...EXPANSION, 'setChecked']),
          );
          const result = await createAgent().act({
            steps: [
              { ref: 'Filters', action: 'setChecked', args: [['Fruit']] },
            ],
          });
          expect(result.error).toBeUndefined();
          expect(result.ok).toBe(true);
          expect(changes(mounted)).toEqual([['apple', 'banana']]);
          expect(row(mounted, 'fruit').getAttribute('aria-checked')).toBe(
            'true',
          );
          const refused = await createAgent().act({
            steps: [
              { ref: 'Filters', action: 'setChecked', args: [['Cherry']] },
            ],
          });
          expect(refused.ok).toBe(false);
          expect(changes(mounted)).toHaveLength(1);
        },
        PHASE,
      );
    });

    group('real screen readers', () => {
      scenario(
        'Tab reads the row in focus with its level, and the arrows open it and read its first row',
        async ({ mount, screenReader }) => {
          const heard = {
            voiceover: {
              entered: /Docs collapsed outline row \(1 of 3\)/,
              focus: /Docs collapsed outline row/,
              opened: /row 1 expanded/,
              next: /Guide outline row \(1 of 2\)/,
            },
            nvda: {
              entered:
                /Files, tree view\. level 1, Docs, not selected, collapsed, 1 of 3/,
              focus:
                /Docs, tree view item, focused, collapsed, 1 of 3, level 1/,
              opened: /expanded/,
              next: /level 2, Guide, not selected, 1 of 2/,
            },
          }[screenReader.name];
          const mounted = await mount({
            template: treeMarkup(),
            props: { items: FILES, ...NAMED, selectionMode: 'single' },
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#before')!,
          );
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.entered);
          expect.soft(await screenReader.readFocus()).toMatch(heard.focus);
          await screenReader.press('ArrowRight');
          expect.soft(await screenReader.spoken()).toMatch(heard.opened);
          await screenReader.press('ArrowDown');
          expect.soft(await screenReader.spoken()).toMatch(heard.next);
        },
        { ...PHASE, needs: ['screenReader'] },
      );
    });
  },
);
