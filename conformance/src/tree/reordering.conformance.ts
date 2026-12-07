/**
 * Tree reordering conformance, step 3 of the Tree spec approved by @tenphi
 * on 2026-12-07 (`packages/core/src/components/tree/spec.md`, Resolved
 * questions 11): `allowsReordering` opts in to `createTreeReorder`. Enter
 * and Space press a row, so Alt+Enter picks one up with the rows under it
 * (React Aria's key where Enter acts), and Up, Down, Left, Right, Home and
 * End move it among the rows on screen; Enter, Space or Alt+Enter drop it,
 * and Escape, Tab or focus leaving put it back. A mouse drags a row, with a
 * copy following the pointer. A row goes to the top level or into an open
 * branch, never into a row that holds nothing or a closed branch, and
 * `maxLevel` caps the depth. While a row moves, the tree shows it at its
 * new place (its rows, levels and positions); the drop asks for the new
 * rows with `treeReorder`, once, and the consumer applies them to `items`.
 * Spoken announcements, render counts and a virtualized tree too. Phase 23.
 *
 * Every tree renders its rows from `renderedKeys` (`rows()`), each a
 * direct child of the root, 24px tall and 300px wide, indented 24px a
 * level. With Docs and Src open the rows on screen are Docs, Guide, API,
 * Src, Index, Lib and Readme, at 0, 24, 48, 72, 96, 120 and 144px. A drag
 * moves the pointer to a mark: an element of the template, `pointer-events:
 * none`, whose center sits at the mark's point from the tree's top left.
 */

import { VIRTUALIZER, defineConformance, h, rows } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  ScenarioContext,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import { byId, chord, details } from '../menu/fixtures';
import { COMPONENT, FILES, focusedRow, itemPart, rowsWith } from './fixtures';
import type {
  TreeItem,
  TreeProps,
  TreeReorderDetail,
  TreeReorderRow,
  TreeState,
} from './types';

type MountedTree = Mounted<TreeProps, TreeState>;

const PHASE = { phase: 23 } as const;

const EVENTS = ['treeReorder', 'action', 'valueChange', 'expandedKeysChange'];

/** Docs and Src open, Lib closed. */
const OPEN = { defaultExpandedKeys: ['docs', 'src'] } as const;

/** A tree that reorders, named "Files". */
const REORDERING = {
  labelledBy: 'tree-name',
  allowsReordering: true,
  ...OPEN,
} as const;

/** The rows on screen with Docs and Src open, as `items` has them. */
const SHOWN = ['docs', 'guide', 'api', 'src', 'index', 'lib', 'readme'];

const TEXT = new Map<string, string>();
const BRANCHES = new Set<string>();
(function walk(items: readonly TreeItem[]) {
  for (const item of items) {
    TEXT.set(item.key, item.textValue ?? item.key);
    if (item.items) {
      BRANCHES.add(item.key);
      walk(item.items);
    }
  }
})(FILES);

/** Rows in reading order, each `key:level`, as `treeReorder` reports them. */
function flat(...entries: string[]): TreeReorderRow[] {
  return entries.map((entry) => {
    const [key, level] = entry.split(':');
    return { key: key!, level: Number(level) };
  });
}

interface Nested extends TreeItem {
  items?: Nested[];
}

/** `FILES` in the order `rows` gives, as a consumer applies a reorder. */
function nest(reported: readonly TreeReorderRow[]): TreeItem[] {
  const roots: Nested[] = [];
  const path: Nested[] = [];
  for (const { key, level } of reported) {
    const node: Nested = {
      key,
      textValue: TEXT.get(key) ?? key,
      ...(BRANCHES.has(key) ? { items: [] } : {}),
    };
    const parent = path[level - 2];
    if (parent) (parent.items ??= []).push(node);
    else roots.push(node);
    path.length = level - 1;
    path.push(node);
  }
  return roots;
}

const STYLE = h(
  'style',
  null,
  '.tr-area { position: relative; width: 300px; margin: 0; padding: 0 }' +
    ' .tr-tree { margin: 0; padding: 0 }' +
    ' .tr-scroller { height: 96px; overflow: auto; margin: 0; padding: 0 }' +
    ' .tr-row { display: block; height: 24px; margin: 0; padding: 0 0 0 calc((var(--tree-level, 1) - 1) * 24px); box-sizing: border-box; font: 14px/24px sans-serif; overflow: hidden; white-space: nowrap }' +
    ' .tr-toggle { display: inline-block; width: 16px; height: 16px; vertical-align: middle }' +
    ' .tr-mark { position: absolute; width: 2px; height: 2px; pointer-events: none }',
);

interface TreeOptions {
  /** Points `[x, y]` from the tree's top left a drag moves to. */
  readonly marks?: readonly (readonly [number, number])[];
  /** A scroller 96px tall around the root. */
  readonly isVirtual?: boolean;
  /** The root's reading direction. */
  readonly dir?: 'rtl';
}

/**
 * A tree "Files" between two text fields: the rows `renderedKeys` names as
 * the root's children, a branch's with its toggle part.
 */
function files({ marks = [], isVirtual = false, dir }: TreeOptions = {}) {
  const row = (key: string) =>
    h(
      'div',
      { part: 'item', 'data-key': key, class: 'tr-row' },
      ...(BRANCHES.has(key)
        ? [
            h('span', {
              part: 'itemToggle',
              'data-key': key,
              class: 'tr-toggle',
            }),
          ]
        : []),
      TEXT.get(key) ?? key,
    );
  const tree = h(
    'div',
    { part: 'root', class: 'tr-tree', ...(dir ? { dir } : {}) },
    rows(({ keys }) => keys.map(row)),
  );
  const nodes: TemplateNode[] = [
    STYLE,
    h('input', { id: 'before', 'aria-label': 'Before' }),
    h('span', { id: 'tree-name' }, 'Files'),
    h(
      'div',
      { class: 'tr-area' },
      isVirtual
        ? h('div', { part: 'scroller', class: 'tr-scroller' }, tree)
        : tree,
      ...marks.map(([x, y]) =>
        h('span', {
          id: `mark-${x}-${y}`,
          class: 'tr-mark',
          style: `left: ${x - 1}px; top: ${y - 1}px`,
        }),
      ),
    ),
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
  return nodes;
}

async function mountTree(
  mount: ScenarioContext<TreeProps, TreeState>['mount'],
  props: Partial<TreeProps> = {},
  options: TreeOptions = {},
): Promise<MountedTree> {
  const mounted = await mount({
    template: files(options),
    props: { items: FILES, ...REORDERING, ...props },
    events: EVENTS,
  });
  await settle();
  return mounted;
}

/** Two animation frames: renders and the focus they move have landed. */
function settle(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

/** Every rendered row's key, in document order. */
function keysOf(mounted: MountedTree): string[] {
  return mounted.parts('item').map((element) => element.dataset.key!);
}

const row = (mounted: MountedTree, key: string) =>
  itemPart(mounted, 'item', key);

/** A row's `aria-level`, `aria-posinset` and `aria-setsize`. */
function placeOf(mounted: MountedTree, key: string): string {
  const element = row(mounted, key);
  return ['aria-level', 'aria-posinset', 'aria-setsize']
    .map((name) => element.getAttribute(name))
    .join(' ');
}

const moving = (mounted: MountedTree) => rowsWith(mounted, 'data-moving', '');
const dragging = (mounted: MountedTree) =>
  rowsWith(mounted, 'data-dragging', '');

const reorders = (mounted: MountedTree) =>
  details(mounted, 'treeReorder') as TreeReorderDetail[];

/** The copy of a dragged row that follows the pointer, if any. */
const preview = (mounted: MountedTree) =>
  mounted.container.ownerDocument.querySelector('[data-drag-preview]');

const mark = (mounted: MountedTree, x: number, y: number) =>
  byId(mounted, `mark-${x}-${y}`);

/**
 * Focuses the first field, Tabs into the tree, and goes from its first row
 * down to `key`.
 */
async function focusOn(
  mounted: MountedTree,
  keyboard: KeyboardInput,
  key: string,
): Promise<void> {
  byId(mounted, 'before').focus();
  await keyboard.tab();
  await keyboard.press('Home');
  for (let step = 0; step < 10 && focusedRow(mounted) !== key; step++) {
    await keyboard.press('ArrowDown');
  }
  expect(focusedRow(mounted)).toBe(key);
}

/** Alt+Enter: picks the focused row up, or drops the one picked up. */
const altEnter = (keyboard: KeyboardInput) => chord(keyboard, ['Alt'], 'Enter');

/** The announcements heard that mention `text`. */
async function heardOf(
  heard: () => Promise<string[]>,
  text: string,
): Promise<string[]> {
  return (await heard()).filter((phrase) => phrase.includes(text));
}

export const treeReorderingConformance = defineConformance<
  TreeProps,
  TreeState
>(COMPONENT, ({ scenario, group }) => {
  group('reordering', () => {
    group('keyboard', () => {
      scenario(
        'Alt+Enter picks a row up with the rows under it, marked data-moving, reporting nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'src');
          mounted.clearEvents();
          await altEnter(keyboard);
          expect(moving(mounted)).toEqual(['src', 'index', 'lib']);
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(focusedRow(mounted)).toBe('src');
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Up and Down move it among the rows on screen, its order, level and place following, focus with it',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          const afterApi = [
            'docs',
            'api',
            'guide',
            'src',
            'index',
            'lib',
            'readme',
          ];
          expect(keysOf(mounted)).toEqual(afterApi);
          expect(mounted.state()).toMatchObject({
            visibleKeys: afterApi,
            renderedKeys: afterApi,
          });
          expect(placeOf(mounted, 'guide')).toBe('2 2 2');
          expect(placeOf(mounted, 'api')).toBe('2 1 2');
          expect(focusedRow(mounted)).toBe('guide');
          expect(row(mounted, 'guide').getAttribute('tabindex')).toBe('0');
          // The next place is Src's first row, at the level it started.
          await keyboard.press('ArrowDown');
          expect(keysOf(mounted)).toEqual([
            'docs',
            'api',
            'src',
            'guide',
            'index',
            'lib',
            'readme',
          ]);
          expect(placeOf(mounted, 'guide')).toBe('2 1 3');
          expect(placeOf(mounted, 'index')).toBe('2 2 3');
          expect(placeOf(mounted, 'api')).toBe('2 1 1');
          expect(focusedRow(mounted)).toBe('guide');
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowUp');
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(placeOf(mounted, 'guide')).toBe('2 1 2');
          expect(moving(mounted)).toEqual(['guide']);
        },
        PHASE,
      );

      scenario(
        'Enter drops it, reporting treeReorder once with where it went and every row; the rows stay as items has them',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          mounted.clearEvents();
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          await keyboard.press('Enter');
          const rows = flat(
            'docs:1',
            'api:2',
            'src:1',
            'guide:2',
            'index:2',
            'lib:2',
            'util:3',
            'readme:1',
          );
          expect(reorders(mounted)).toEqual([
            { key: 'guide', parent: 'src', index: 0, rows },
          ]);
          // Nothing else: the drop neither presses nor selects.
          expect(mounted.events.map((event) => event.name)).toEqual([
            'treeReorder',
          ]);
          await settle();
          expect(moving(mounted)).toEqual([]);
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(placeOf(mounted, 'guide')).toBe('2 1 2');
          expect(focusedRow(mounted)).toBe('guide');
          // The consumer applies the rows.
          await mounted.setProps({ items: nest(rows) });
          await settle();
          expect(keysOf(mounted)).toEqual([
            'docs',
            'api',
            'src',
            'guide',
            'index',
            'lib',
            'readme',
          ]);
          expect(placeOf(mounted, 'guide')).toBe('2 1 3');
        },
        PHASE,
      );

      scenario(
        'Space and Alt+Enter drop it too',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          mounted.clearEvents();
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          const afterApi = flat(
            'docs:1',
            'api:2',
            'guide:2',
            'src:1',
            'index:2',
            'lib:2',
            'util:3',
            'readme:1',
          );
          expect(reorders(mounted)).toEqual([
            { key: 'guide', parent: 'docs', index: 1, rows: afterApi },
          ]);
          await settle();
          expect(moving(mounted)).toEqual([]);
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await altEnter(keyboard);
          expect(reorders(mounted)).toHaveLength(2);
          expect(reorders(mounted)[1]).toEqual({
            key: 'guide',
            parent: 'docs',
            index: 1,
            rows: afterApi,
          });
          expect(mounted.events.map((event) => event.name)).toEqual([
            'treeReorder',
            'treeReorder',
          ]);
        },
        PHASE,
      );

      scenario(
        'dropping it where it was picked up reports nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          mounted.clearEvents();
          await altEnter(keyboard);
          await keyboard.press('Enter');
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowUp');
          await keyboard.press('Enter');
          expect(mounted.events).toEqual([]);
          await settle();
          expect(moving(mounted)).toEqual([]);
          expect(keysOf(mounted)).toEqual(SHOWN);
        },
        PHASE,
      );

      scenario(
        'Left and Right take it out a level and in one, never into a row that holds nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'api');
          await altEnter(keyboard);
          await keyboard.press('ArrowLeft');
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(placeOf(mounted, 'api')).toBe('1 2 4');
          expect(placeOf(mounted, 'guide')).toBe('2 1 1');
          await keyboard.press('ArrowRight');
          expect(placeOf(mounted, 'api')).toBe('2 2 2');
          // Guide above it is a leaf: it takes no rows.
          await keyboard.press('ArrowRight');
          expect(placeOf(mounted, 'api')).toBe('2 2 2');
          await keyboard.press('ArrowLeft');
          mounted.clearEvents();
          await keyboard.press('Enter');
          expect(reorders(mounted)).toEqual([
            {
              key: 'api',
              parent: null,
              index: 1,
              rows: flat(
                'docs:1',
                'guide:2',
                'api:1',
                'src:1',
                'index:2',
                'lib:2',
                'util:3',
                'readme:1',
              ),
            },
          ]);
        },
        PHASE,
      );

      scenario(
        'Left and Right swap right to left',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, {}, { dir: 'rtl' });
          await focusOn(mounted, keyboard, 'api');
          await altEnter(keyboard);
          await keyboard.press('ArrowRight');
          expect(placeOf(mounted, 'api')).toBe('1 2 4');
          await keyboard.press('ArrowLeft');
          expect(placeOf(mounted, 'api')).toBe('2 2 2');
        },
        PHASE,
      );

      scenario(
        'Home and End move it with the rows under it to the first and last place',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'src');
          await altEnter(keyboard);
          await keyboard.press('End');
          expect(keysOf(mounted)).toEqual([
            'docs',
            'guide',
            'api',
            'readme',
            'src',
            'index',
            'lib',
          ]);
          expect(placeOf(mounted, 'src')).toBe('1 3 3');
          expect(placeOf(mounted, 'index')).toBe('2 1 2');
          expect(focusedRow(mounted)).toBe('src');
          await keyboard.press('Home');
          expect(keysOf(mounted)).toEqual([
            'src',
            'index',
            'lib',
            'docs',
            'guide',
            'api',
            'readme',
          ]);
          expect(placeOf(mounted, 'src')).toBe('1 1 3');
          mounted.clearEvents();
          await keyboard.press('Enter');
          expect(reorders(mounted)).toEqual([
            {
              key: 'src',
              parent: null,
              index: 0,
              rows: flat(
                'src:1',
                'index:2',
                'lib:2',
                'util:3',
                'docs:1',
                'guide:2',
                'api:2',
                'readme:1',
              ),
            },
          ]);
        },
        PHASE,
      );

      scenario(
        'a closed branch never takes it',
        async ({ mount, keyboard }) => {
          const closed = await mountTree(mount);
          await focusOn(closed, keyboard, 'readme');
          await altEnter(keyboard);
          await keyboard.press('ArrowRight');
          expect(placeOf(closed, 'readme')).toBe('2 3 3');
          // Lib, above it, is closed.
          await keyboard.press('ArrowRight');
          expect(placeOf(closed, 'readme')).toBe('2 3 3');
          closed.clearEvents();
          await keyboard.press('Enter');
          expect(reorders(closed)).toEqual([
            {
              key: 'readme',
              parent: 'src',
              index: 2,
              rows: flat(
                'docs:1',
                'guide:2',
                'api:2',
                'src:1',
                'index:2',
                'lib:2',
                'util:3',
                'readme:2',
              ),
            },
          ]);
        },
        PHASE,
      );

      scenario(
        'an open branch takes it',
        async ({ mount, keyboard }) => {
          const open = await mountTree(mount, {
            defaultExpandedKeys: ['docs', 'src', 'lib'],
          });
          await focusOn(open, keyboard, 'readme');
          await altEnter(keyboard);
          await keyboard.press('ArrowRight');
          expect(placeOf(open, 'readme')).toBe('2 3 3');
          await keyboard.press('ArrowRight');
          expect(placeOf(open, 'readme')).toBe('3 2 2');
          open.clearEvents();
          await keyboard.press('Enter');
          expect(reorders(open)).toEqual([
            {
              key: 'readme',
              parent: 'lib',
              index: 1,
              rows: flat(
                'docs:1',
                'guide:2',
                'api:2',
                'src:1',
                'index:2',
                'lib:2',
                'util:3',
                'readme:3',
              ),
            },
          ]);
        },
        PHASE,
      );

      scenario(
        'with no maxLevel, a row goes in at any depth, the rows under it too',
        async ({ mount, keyboard }) => {
          const deep = await mountTree(mount);
          await focusOn(deep, keyboard, 'src');
          await altEnter(keyboard);
          // Src goes into Docs, and Util under it to level 4.
          await keyboard.press('ArrowUp');
          expect(keysOf(deep)).toEqual([
            'docs',
            'guide',
            'src',
            'index',
            'lib',
            'api',
            'readme',
          ]);
          expect(placeOf(deep, 'src')).toBe('2 2 3');
          expect(placeOf(deep, 'lib')).toBe('3 2 2');
        },
        PHASE,
      );

      scenario(
        'maxLevel keeps its deepest row within the limit, so it moves past rows too deep for it',
        async ({ mount, keyboard }) => {
          const capped = await mountTree(mount, { maxLevel: 3 });
          await focusOn(capped, keyboard, 'src');
          await altEnter(keyboard);
          await keyboard.press('ArrowUp');
          expect(keysOf(capped)).toEqual([
            'src',
            'index',
            'lib',
            'docs',
            'guide',
            'api',
            'readme',
          ]);
          expect(placeOf(capped, 'src')).toBe('1 1 3');
        },
        PHASE,
      );

      scenario(
        'Escape puts it back without a report, focus staying on it',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          mounted.clearEvents();
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          await keyboard.press('Escape');
          await settle();
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(placeOf(mounted, 'guide')).toBe('2 1 2');
          expect(moving(mounted)).toEqual([]);
          expect(focusedRow(mounted)).toBe('guide');
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Tab, or focus going elsewhere, puts it back without a report',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          mounted.clearEvents();
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.tab();
          await settle();
          expect(byId(mounted, 'after')).toBe(
            mounted.container.ownerDocument.activeElement,
          );
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(moving(mounted)).toEqual([]);

          await focusOn(mounted, keyboard, 'guide');
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await pointer.click(byId(mounted, 'before'));
          await settle();
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(moving(mounted)).toEqual([]);
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'while a row moves, other keys stay with it: no typeahead, no opening, no pressing',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          mounted.clearEvents();
          await altEnter(keyboard);
          await keyboard.press('r');
          await keyboard.press('PageDown');
          await keyboard.press('*');
          expect(focusedRow(mounted)).toBe('guide');
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(moving(mounted)).toEqual(['guide']);
          expect(mounted.events).toEqual([]);
          expect(mounted.state().expandedKeys).toEqual(['docs', 'src']);
        },
        PHASE,
      );

      scenario(
        'Enter and Space still press a row, and Alt+Enter never does',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          mounted.clearEvents();
          await keyboard.press('Enter');
          await keyboard.press('Space');
          expect(details(mounted, 'action')).toEqual(['guide', 'guide']);
          mounted.clearEvents();
          await altEnter(keyboard);
          await altEnter(keyboard);
          expect(mounted.events).toEqual([]);
        },
        PHASE,
      );

      scenario(
        "a disabled row can't be picked up, and still makes way for one that is",
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, { disabledKeys: ['api'] });
          await focusOn(mounted, keyboard, 'api');
          await altEnter(keyboard);
          expect(moving(mounted)).toEqual([]);
          await keyboard.press('ArrowDown');
          expect(focusedRow(mounted)).toBe('src');
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowUp');
          expect(focusedRow(mounted)).toBe('guide');
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          expect(placeOf(mounted, 'guide')).toBe('2 2 2');
        },
        PHASE,
      );

      scenario(
        'without allowsReordering, Alt+Enter picks nothing up',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, {
            allowsReordering: false,
          });
          await focusOn(mounted, keyboard, 'guide');
          await altEnter(keyboard);
          expect(moving(mounted)).toEqual([]);
          await keyboard.press('ArrowDown');
          expect(focusedRow(mounted)).toBe('api');
          expect(keysOf(mounted)).toEqual(SHOWN);
        },
        PHASE,
      );
    });

    group('pointer', () => {
      scenario(
        'a mouse drags a row: marked data-dragging, a copy following the pointer, the row where it would drop',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount, {}, { marks: [[150, 66]] });
          mounted.clearEvents();
          await pointer.down(row(mounted, 'guide'));
          await pointer.move(mark(mounted, 150, 66));
          await settle();
          expect(keysOf(mounted)).toEqual([
            'docs',
            'api',
            'guide',
            'src',
            'index',
            'lib',
            'readme',
          ]);
          expect(placeOf(mounted, 'guide')).toBe('2 2 2');
          expect(moving(mounted)).toEqual(['guide']);
          expect(dragging(mounted)).toEqual(['guide']);
          expect(preview(mounted)?.textContent).toBe('Guide');
          expect(mounted.events).toEqual([]);
          await pointer.up();
          await settle();
          expect(reorders(mounted)).toEqual([
            {
              key: 'guide',
              parent: 'docs',
              index: 1,
              rows: flat(
                'docs:1',
                'api:2',
                'guide:2',
                'src:1',
                'index:2',
                'lib:2',
                'util:3',
                'readme:1',
              ),
            },
          ]);
          // The drag didn't press the row.
          expect(mounted.events.map((event) => event.name)).toEqual([
            'treeReorder',
          ]);
          expect(preview(mounted)).toBeNull();
          expect(dragging(mounted)).toEqual([]);
          expect(moving(mounted)).toEqual([]);
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(focusedRow(mounted)).toBe('guide');
        },
        PHASE,
      );

      scenario(
        'a drag sideways moves it a level for each 24px',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount, {}, { marks: [[180, 156]] });
          mounted.clearEvents();
          await pointer.down(row(mounted, 'readme'));
          await pointer.move(mark(mounted, 180, 156));
          await settle();
          expect(placeOf(mounted, 'readme')).toBe('2 3 3');
          await pointer.up();
          expect(reorders(mounted)).toEqual([
            {
              key: 'readme',
              parent: 'src',
              index: 2,
              rows: flat(
                'docs:1',
                'guide:2',
                'api:2',
                'src:1',
                'index:2',
                'lib:2',
                'util:3',
                'readme:2',
              ),
            },
          ]);
        },
        PHASE,
      );

      scenario(
        'Escape ends a drag and puts the row back without a report',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount, {}, { marks: [[150, 66]] });
          mounted.clearEvents();
          await pointer.down(row(mounted, 'guide'));
          await pointer.move(mark(mounted, 150, 66));
          await settle();
          expect(dragging(mounted)).toEqual(['guide']);
          await keyboard.press('Escape');
          await settle();
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(dragging(mounted)).toEqual([]);
          expect(preview(mounted)).toBeNull();
          await pointer.up();
          await settle();
          expect(mounted.events.map((event) => event.name)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a press without a move still presses the row',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount);
          mounted.clearEvents();
          await pointer.click(row(mounted, 'guide'));
          expect(details(mounted, 'action')).toEqual(['guide']);
          expect(reorders(mounted)).toEqual([]);
          expect(moving(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'without allowsReordering a drag moves nothing',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(
            mount,
            { allowsReordering: false },
            { marks: [[150, 66]] },
          );
          mounted.clearEvents();
          await pointer.down(row(mounted, 'guide'));
          await pointer.move(mark(mounted, 150, 66));
          await settle();
          expect(keysOf(mounted)).toEqual(SHOWN);
          expect(dragging(mounted)).toEqual([]);
          expect(preview(mounted)).toBeNull();
          await pointer.up();
          expect(reorders(mounted)).toEqual([]);
        },
        PHASE,
      );
    });

    group('announcements', () => {
      scenario(
        'picking up, each move and the drop are announced with the level, the parent and the place',
        async ({ mount, keyboard, listen }) => {
          const heard = await listen();
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowLeft');
          await keyboard.press('Enter');
          await expect
            .poll(() => heardOf(heard, 'Guide'))
            .toEqual([
              'assertive: Picked up Guide, level 2 in Docs, position 1 of 2.',
              'assertive: Guide, level 2 in Docs, position 2 of 2.',
              'assertive: Guide, level 1, position 2 of 4.',
              'assertive: Dropped Guide at level 1, position 2 of 4.',
            ]);
        },
        PHASE,
      );

      scenario(
        'putting it back is announced',
        async ({ mount, keyboard, listen }) => {
          const heard = await listen();
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'api');
          await altEnter(keyboard);
          await keyboard.press('ArrowLeft');
          await keyboard.press('Escape');
          await expect
            .poll(() => heardOf(heard, 'back'))
            .toEqual([
              'assertive: Moved API back to level 2 in Docs, position 2 of 2.',
            ]);
        },
        PHASE,
      );

      scenario(
        'reorderAnnouncement words each step',
        async ({ mount, keyboard, listen }) => {
          const heard = await listen();
          const mounted = await mountTree(mount, {
            reorderAnnouncement: ({ type, label, parent, level, position }) =>
              `${type} ${label} ${parent ?? '-'} ${level} ${position}`,
          });
          await focusOn(mounted, keyboard, 'guide');
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Escape');
          await expect
            .poll(() => heardOf(heard, 'Guide'))
            .toEqual([
              'assertive: grab Guide Docs 2 1',
              'assertive: move Guide Docs 2 2',
              'assertive: cancel Guide Docs 2 1',
            ]);
        },
        PHASE,
      );
    });

    group('rendering', () => {
      scenario(
        'picking a row up and putting it back renders nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await focusOn(mounted, keyboard, 'guide');
          const renders = mounted.renderCount();
          await altEnter(keyboard);
          await keyboard.press('Escape');
          await settle();
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'a virtualized tree moves a row with the keys, its rows placed as they move',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(
            mount,
            { virtualizer: VIRTUALIZER, itemSize: 24 },
            { isVirtual: true },
          );
          await focusOn(mounted, keyboard, 'guide');
          await altEnter(keyboard);
          await keyboard.press('ArrowDown');
          await settle();
          const afterApi = [
            'docs',
            'api',
            'guide',
            'src',
            'index',
            'lib',
            'readme',
          ];
          expect(mounted.state().renderedKeys).toEqual(afterApi);
          const top = mounted.part('root').getBoundingClientRect().top;
          expect(
            Math.round(row(mounted, 'guide').getBoundingClientRect().top - top),
          ).toBe(48);
          expect(
            Math.round(row(mounted, 'api').getBoundingClientRect().top - top),
          ).toBe(24);
          expect(focusedRow(mounted)).toBe('guide');
          mounted.clearEvents();
          await keyboard.press('Enter');
          expect(reorders(mounted)).toEqual([
            {
              key: 'guide',
              parent: 'docs',
              index: 1,
              rows: flat(
                'docs:1',
                'api:2',
                'guide:2',
                'src:1',
                'index:2',
                'lib:2',
                'util:3',
                'readme:1',
              ),
            },
          ]);
        },
        PHASE,
      );
    });
  });
});
