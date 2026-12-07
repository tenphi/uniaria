/**
 * Tree virtualization conformance, step 2 of the Tree spec approved by
 * @tenphi on 2026-12-07 (`packages/core/src/components/tree/spec.md`,
 * Resolved questions 9): Listbox's virtualization props
 * (`packages/core/src/components/listbox/virtualization.md`) on the rows on
 * screen. The rendered set (the view, the overscan and the pinned rows, and
 * the first rows before the scroller has a size), the layout UniAria writes,
 * the rows' levels and positions, keys, typeahead and the page keys reaching
 * rows outside the view, focus kept through scrolling and through a branch
 * closing, exact, per-key and measured sizes, the public state and event
 * that report the rendered set, render counts, spoken output and the agent
 * bridge. Phase 22.
 *
 * Every tree renders its rows from `renderedKeys` (`rows()`), each a direct
 * child of the root, in a scroller 100px tall around the root, with rows of
 * 20px unless a scenario says otherwise: five rows are in view, and the
 * default overscan renders ten more beyond each edge.
 */

import { createAgent } from '@uniaria/core/agent';
import { VIRTUALIZER, defineConformance, h, rows } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  PointerInput,
  ScenarioContext,
  TemplateElement,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import { byId, chord, details, typeText } from '../menu/fixtures';
import { COMPONENT, focusedRow, itemPart } from './fixtures';
import type { TreeItem, TreeProps, TreeState } from './types';

type MountedTree = Mounted<TreeProps, TreeState>;

const PHASE = { phase: 22 } as const;

const EVENTS = [
  'valueChange',
  'expandedKeysChange',
  'action',
  'renderedKeysChange',
];

/**
 * "Library": Books, a branch of a thousand leaves `book-0` to `book-999`
 * read as "Book 0" and on; Notes, a branch of three; and Readme, a leaf.
 * With Books open and Notes closed, the rows on screen are Books, its
 * thousand books, Notes and Readme: 1003 rows, Books at row 0 and
 * `book-<n>` at row n + 1.
 */
const LIBRARY: readonly TreeItem[] = [
  {
    key: 'books',
    textValue: 'Books',
    items: Array.from({ length: 1000 }, (_, index) => ({
      key: `book-${index}`,
      textValue: `Book ${index}`,
    })),
  },
  {
    key: 'notes',
    textValue: 'Notes',
    items: Array.from({ length: 3 }, (_, index) => ({
      key: `note-${index}`,
      textValue: `Note ${index}`,
    })),
  },
  { key: 'readme', textValue: 'Readme' },
];

/** The library with only the first `count` books. */
function smaller(count: number): readonly TreeItem[] {
  const [first, ...rest] = LIBRARY;
  return [{ ...first!, items: first!.items!.slice(0, count) }, ...rest];
}

/** Books open: the rows on screen are Books, its books, Notes and Readme. */
const OPEN = { defaultExpandedKeys: ['books'] } as const;

/** The props every virtualized tree takes. */
const VIRTUAL = {
  labelledBy: 'tree-name',
  virtualizer: VIRTUALIZER,
  itemSize: 20,
} as const;

/** Keys `book-<from>` to `book-<to>`, both included. */
function books(from: number, to: number): string[] {
  return Array.from(
    { length: to - from + 1 },
    (_, index) => `book-${from + index}`,
  );
}

const STYLE = h(
  'style',
  null,
  '.tv-scroller { height: 100px; overflow: auto; margin: 0; padding: 0 }' +
    ' .tv-tree { margin: 0; padding: 0 }' +
    ' .tv-row { inset-inline-end: 0; height: 20px; margin: 0; padding: 0; box-sizing: border-box; font: 12px/20px sans-serif; overflow: hidden; white-space: nowrap }' +
    ' .tv-row[hidden] { display: none }' +
    ' .tv-toggle { display: inline-block; width: 16px; height: 16px; vertical-align: middle }' +
    ' .tv-tall { height: 40px }' +
    ' .tv-24 { height: 24px }' +
    ' .tv-hidden { display: none }',
);

interface TreeOptions {
  readonly items?: readonly TreeItem[];
  /** Classes on the scroller. */
  readonly scrollerClass?: string;
  /** Classes on each row. */
  readonly rowClass?: (key: string) => string;
}

/**
 * A tree "Library" between two text fields: the scroller around the root,
 * and the rows `renderedKeys` names as the root's children, a branch's with
 * its toggle part.
 */
function library({
  items = LIBRARY,
  scrollerClass = 'tv-scroller',
  rowClass = () => 'tv-row',
}: TreeOptions = {}): TemplateNode[] {
  const text = new Map<string, string>();
  const branches = new Set<string>();
  const walk = (list: readonly TreeItem[]) => {
    for (const item of list) {
      text.set(item.key, item.textValue ?? item.key);
      if (item.items) {
        branches.add(item.key);
        walk(item.items);
      }
    }
  };
  walk(items);
  const row = (key: string): TemplateElement =>
    h(
      'div',
      { part: 'item', 'data-key': key, class: rowClass(key) },
      ...(branches.has(key)
        ? [
            h('span', {
              part: 'itemToggle',
              'data-key': key,
              class: 'tv-toggle',
            }),
          ]
        : []),
      text.get(key) ?? key,
    );
  return [
    STYLE,
    h('input', { id: 'before', 'aria-label': 'Before' }),
    h('span', { id: 'tree-name' }, 'Library'),
    h(
      'div',
      { part: 'scroller', class: scrollerClass },
      h(
        'div',
        { part: 'root', class: 'tv-tree' },
        rows(({ keys }) => keys.map(row)),
      ),
    ),
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
}

/** Two animation frames: scroll events, resizes and the rows they render have landed. */
function settle(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

/** The row for a key, or `null` while it isn't rendered. */
function rendered(mounted: MountedTree, key: string): HTMLElement | null {
  try {
    return itemPart(mounted, 'item', key);
  } catch {
    return null;
  }
}

/** The row for a key, which must be rendered. */
function row(mounted: MountedTree, key: string): HTMLElement {
  const element = rendered(mounted, key);
  if (!element) throw new Error(`Row "${key}" isn't rendered.`);
  return element;
}

/** Every rendered row's key, in document order. */
function keysOf(mounted: MountedTree): string[] {
  return mounted.parts('item').map((element) => element.dataset.key!);
}

/** Where an element starts along the block axis, from the root's start. */
function offsetOf(mounted: MountedTree, element: Element): number {
  return Math.round(
    element.getBoundingClientRect().top -
      mounted.part('root').getBoundingClientRect().top,
  );
}

/** Whether an element lies wholly inside the scroller's view. */
function isInView(mounted: MountedTree, element: Element): boolean {
  const view = mounted.part('scroller').getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return box.top >= view.top - 0.5 && box.bottom <= view.bottom + 0.5;
}

/**
 * Turns the wheel over the tree until the first rows are past the overscan
 * (browsers scroll different distances per turn).
 */
async function wheelPast(
  mounted: MountedTree,
  pointer: PointerInput,
): Promise<void> {
  const scroller = mounted.part('scroller');
  for (let turn = 0; turn < 20 && scroller.scrollTop < 600; turn++) {
    await pointer.wheel({ deltaY: 300 });
    await settle();
  }
  expect(scroller.scrollTop).toBeGreaterThanOrEqual(600);
  await settle();
}

async function scrollTo(mounted: MountedTree, top: number): Promise<void> {
  mounted.part('scroller').scrollTop = top;
  await settle();
}

/** Focuses the first field, then Tabs into the tree. */
async function tabIn(
  mounted: MountedTree,
  keyboard: KeyboardInput,
): Promise<void> {
  byId(mounted, 'before').focus();
  await keyboard.tab();
}

/** Cmd on Apple platforms, Ctrl elsewhere. */
function mod(): string {
  return /^Mac/i.test(navigator.platform) ? 'Meta' : 'Control';
}

/** Mounts a virtualized tree and lets it lay out its first view. */
async function mountTree(
  mount: ScenarioContext<TreeProps, TreeState>['mount'],
  props: Partial<TreeProps> = {},
  options: TreeOptions = {},
): Promise<MountedTree> {
  const mounted = await mount({
    template: library(options),
    props: { items: options.items ?? LIBRARY, ...VIRTUAL, ...props },
    events: EVENTS,
  });
  await settle();
  return mounted;
}

export const treeVirtualizationConformance = defineConformance<
  TreeProps,
  TreeState
>(COMPONENT, ({ scenario, group }) => {
  group('virtualization', () => {
    group('rendered set', () => {
      scenario(
        'renders the rows in view and ten beyond its edge',
        async ({ mount }) => {
          const mounted = await mountTree(mount, OPEN);
          const expected = ['books', ...books(0, 13)];
          expect(keysOf(mounted)).toEqual(expected);
          expect(mounted.state()).toMatchObject({
            isVirtualized: true,
            renderedKeys: expected,
          });
        },
        PHASE,
      );

      scenario(
        'never renders the rows under a closed branch',
        async ({ mount }) => {
          const mounted = await mountTree(mount);
          expect(keysOf(mounted)).toEqual(['books', 'notes', 'readme']);
          expect(mounted.state().renderedKeys).toEqual([
            'books',
            'notes',
            'readme',
          ]);
        },
        PHASE,
      );

      scenario(
        'renders the rows of a new view as it scrolls, keeping the tab stop',
        async ({ mount }) => {
          const mounted = await mountTree(mount, OPEN);
          await scrollTo(mounted, 1000);
          expect(keysOf(mounted)).toEqual(['books', ...books(39, 63)]);
          expect(mounted.state().renderedKeys).toEqual(keysOf(mounted));
        },
        PHASE,
      );

      scenario(
        'opening a branch renders the rows of it in view, and closing it takes them away',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          expect(keysOf(mounted)).toEqual(['books', ...books(0, 13)]);
          await keyboard.press('ArrowLeft');
          expect(keysOf(mounted)).toEqual(['books', 'notes', 'readme']);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowRight');
          expect(keysOf(mounted)).toEqual([
            'books',
            'notes',
            'note-0',
            'note-1',
            'note-2',
            'readme',
          ]);
        },
        PHASE,
      );

      scenario(
        'renders the first initialItemCount rows and the pins until the scroller has a size',
        async ({ mount }) => {
          const mounted = await mountTree(
            mount,
            { ...OPEN, initialItemCount: 5, currentKey: 'book-500' },
            { scrollerClass: 'tv-scroller tv-hidden' },
          );
          // The current page's row is the tab stop, so it stays rendered.
          expect(keysOf(mounted)).toEqual([
            'books',
            ...books(0, 3),
            'book-500',
          ]);
          mounted.part('scroller').classList.remove('tv-hidden');
          await expect
            .poll(() => keysOf(mounted))
            .toEqual(['books', ...books(0, 13), 'book-500']);
        },
        PHASE,
      );

      scenario(
        'renders every row on screen, unpositioned, without a virtualizer',
        async ({ mount }) => {
          const items = smaller(3);
          const mounted = await mount({
            template: library({ items }),
            props: { items, labelledBy: 'tree-name', ...OPEN },
          });
          await settle();
          const expected = [
            'books',
            'book-0',
            'book-1',
            'book-2',
            'notes',
            'readme',
          ];
          expect(keysOf(mounted)).toEqual(expected);
          expect(mounted.state()).toMatchObject({
            isVirtualized: false,
            renderedKeys: expected,
            visibleKeys: expected,
          });
          expect(getComputedStyle(row(mounted, 'book-0')).position).toBe(
            'static',
          );
          for (const name of ['root', 'scroller']) {
            expect(mounted.part(name).hasAttribute('data-virtualized')).toBe(
              false,
            );
          }
          expect(mounted.part('scroller').hasAttribute('tabindex')).toBe(false);
        },
        PHASE,
      );

      scenario(
        'renderedKeys keeps its identity until the rendered set changes',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          const { renderedKeys } = mounted.state();
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          expect(mounted.state().renderedKeys).toBe(renderedKeys);
          await scrollTo(mounted, 1000);
          expect(mounted.state().renderedKeys).not.toBe(renderedKeys);
        },
        PHASE,
      );

      scenario(
        'renderedKeysChange reports each change of the rendered set, and nothing else',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          mounted.clearEvents();
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowDown');
          expect(details(mounted, 'renderedKeysChange')).toEqual([]);
          await scrollTo(mounted, 1000);
          const reported = details(mounted, 'renderedKeysChange');
          expect(reported.length).toBeGreaterThan(0);
          expect(reported.at(-1)).toEqual({
            keys: mounted.state().renderedKeys,
          });
        },
        PHASE,
      );
    });

    group('layout', () => {
      scenario(
        'the root is as long as every row on screen, and each row sits at its offset',
        async ({ mount }) => {
          const mounted = await mountTree(mount, OPEN);
          expect(mounted.part('root').getBoundingClientRect().height).toBe(
            20060,
          );
          expect(mounted.part('scroller').scrollHeight).toBe(20060);
          expect(offsetOf(mounted, row(mounted, 'book-3'))).toBe(80);
          await scrollTo(mounted, 1000);
          expect(offsetOf(mounted, row(mounted, 'book-49'))).toBe(1000);
          expect(isInView(mounted, row(mounted, 'book-49'))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'opening and closing a branch lays the rows out again',
        async ({ mount }) => {
          const mounted = await mountTree(mount);
          expect(mounted.part('root').getBoundingClientRect().height).toBe(60);
          expect(offsetOf(mounted, row(mounted, 'readme'))).toBe(40);
          await mounted.call('expand', 'books');
          await settle();
          expect(mounted.part('root').getBoundingClientRect().height).toBe(
            20060,
          );
          await scrollTo(mounted, 20060);
          expect(offsetOf(mounted, row(mounted, 'readme'))).toBe(20040);
          await mounted.call('collapse', 'books');
          await settle();
          expect(mounted.part('root').getBoundingClientRect().height).toBe(60);
          expect(offsetOf(mounted, row(mounted, 'readme'))).toBe(40);
        },
        PHASE,
      );

      scenario(
        'the scroller is no tab stop, and the root and the scroller say they are virtualized',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          expect(mounted.part('scroller').getAttribute('tabindex')).toBe('-1');
          for (const name of ['root', 'scroller']) {
            expect(mounted.part(name).hasAttribute('data-virtualized')).toBe(
              true,
            );
          }
          if (CSS.supports('overflow-anchor', 'none')) {
            expect(
              getComputedStyle(mounted.part('scroller')).overflowAnchor,
            ).toBe('none');
          }
          await tabIn(mounted, keyboard);
          expect(focusedRow(mounted)).toBe('books');
          await keyboard.tab();
          expect(document.activeElement).toBe(byId(mounted, 'after'));
        },
        PHASE,
      );
    });

    group('ARIA', () => {
      scenario(
        'each row keeps its level, its place among its siblings and their number',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          const place = (key: string) => {
            const element = row(mounted, key);
            return [
              element.getAttribute('aria-level'),
              element.getAttribute('aria-posinset'),
              element.getAttribute('aria-setsize'),
              element.style.getPropertyValue('--tree-level'),
            ];
          };
          expect(place('books')).toEqual(['1', '1', '3', '1']);
          expect(place('book-3')).toEqual(['2', '4', '1000', '2']);
          await tabIn(mounted, keyboard);
          await keyboard.press('End');
          expect(place('readme')).toEqual(['1', '3', '3', '1']);
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowUp');
          expect(place('book-999')).toEqual(['2', '1000', '1000', '2']);
        },
        PHASE,
      );
    });

    group('keyboard', () => {
      scenario(
        'End and Home focus the last and first rows on screen, rendered and scrolled into view',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          await keyboard.press('End');
          expect(focusedRow(mounted)).toBe('readme');
          expect(mounted.part('scroller').scrollTop).toBe(19960);
          await keyboard.press('Home');
          expect(focusedRow(mounted)).toBe('books');
          expect(mounted.part('scroller').scrollTop).toBe(0);
        },
        PHASE,
      );

      scenario(
        'an arrow past the view scrolls one row',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          for (let step = 0; step < 5; step++) {
            await keyboard.press('ArrowDown');
          }
          expect(focusedRow(mounted)).toBe('book-4');
          expect(mounted.part('scroller').scrollTop).toBe(20);
        },
        PHASE,
      );

      scenario(
        "Page Down and Page Up move by the view's height, measured from the rows' positions",
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          // As an unvirtualized tree that scrolls: to the first row that
          // starts a view's height, less the focused row's, past its start.
          await keyboard.press('PageDown');
          expect(focusedRow(mounted)).toBe('book-3');
          await keyboard.press('PageDown');
          expect(focusedRow(mounted)).toBe('book-7');
          expect(isInView(mounted, row(mounted, 'book-7'))).toBe(true);
          await keyboard.press('End');
          await keyboard.press('PageUp');
          expect(focusedRow(mounted)).toBe('book-997');
          await keyboard.press('PageUp');
          expect(focusedRow(mounted)).toBe('book-993');
          expect(isInView(mounted, row(mounted, 'book-993'))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'typeahead focuses a row outside the view',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          await typeText(keyboard, 'Book 777');
          expect(focusedRow(mounted)).toBe('book-777');
          expect(isInView(mounted, row(mounted, 'book-777'))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'select-all selects rows on screen that were never rendered',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, {
            ...OPEN,
            selectionMode: 'multiple',
          });
          await tabIn(mounted, keyboard);
          await chord(keyboard, [mod()], 'a');
          expect(mounted.state().value).toHaveLength(1003);
          expect(mounted.state().value).not.toContain('note-0');
          await scrollTo(mounted, 10000);
          expect(row(mounted, 'book-500').getAttribute('aria-selected')).toBe(
            'true',
          );
        },
        PHASE,
      );

      scenario(
        'Shift+End selects the range to the last row on screen, rendered or not',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, {
            ...OPEN,
            selectionMode: 'multiple',
          });
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          await chord(keyboard, ['Shift', mod()], 'End');
          expect(focusedRow(mounted)).toBe('readme');
          expect(mounted.state().value).toHaveLength(1002);
          expect(mounted.state().value).not.toContain('books');
        },
        PHASE,
      );
    });

    group('focus', () => {
      scenario(
        'the focused row stays rendered and focused while the view scrolls away',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          const focused = row(mounted, 'book-1');
          await scrollTo(mounted, 10000);
          expect(keysOf(mounted)).toContain('book-1');
          expect(document.activeElement).toBe(focused);
          await keyboard.press('ArrowDown');
          expect(focusedRow(mounted)).toBe('book-2');
          expect(isInView(mounted, row(mounted, 'book-2'))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'a wheel scroll keeps focus on the row',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowDown');
          const focused = row(mounted, 'book-0');
          await pointer.move(mounted.part('scroller'));
          await wheelPast(mounted, pointer);
          expect(keysOf(mounted)).not.toContain('book-5');
          expect(document.activeElement).toBe(focused);
        },
        PHASE,
      );

      scenario(
        'Tab comes back to the row focused last after it scrolled out of view',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          for (let step = 0; step < 3; step++) {
            await keyboard.press('ArrowDown');
          }
          await keyboard.tab();
          expect(document.activeElement).toBe(byId(mounted, 'after'));
          await scrollTo(mounted, 10000);
          expect(keysOf(mounted)).toContain('book-2');
          await keyboard.tab({ isBackward: true });
          expect(focusedRow(mounted)).toBe('book-2');
        },
        PHASE,
      );

      scenario(
        'ArrowLeft far down a branch focuses the branch, rendered and scrolled into view',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          await typeText(keyboard, 'Book 900');
          expect(focusedRow(mounted)).toBe('book-900');
          await keyboard.press('ArrowLeft');
          expect(focusedRow(mounted)).toBe('books');
          expect(isInView(mounted, row(mounted, 'books'))).toBe(true);
          expect(mounted.state().expandedKeys).toEqual(['books']);
        },
        PHASE,
      );

      scenario(
        'a branch that closes around the focused row far down it takes focus',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          await typeText(keyboard, 'Book 900');
          expect(focusedRow(mounted)).toBe('book-900');
          await mounted.call('collapse', 'books');
          await expect.poll(() => focusedRow(mounted)).toBe('books');
          await settle();
          expect(keysOf(mounted)).toEqual(['books', 'notes', 'readme']);
          expect(mounted.state().focusedKey).toBe('books');
        },
        PHASE,
      );
    });

    group('pointer', () => {
      scenario(
        'a row being pressed stays rendered while the wheel scrolls',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount, OPEN);
          const pressed = row(mounted, 'book-1');
          await pointer.down(pressed);
          expect(pressed.hasAttribute('data-pressed')).toBe(true);
          await wheelPast(mounted, pointer);
          expect(pressed.isConnected).toBe(true);
          expect(row(mounted, 'book-1')).toBe(pressed);
          await pointer.up();
          expect(pressed.hasAttribute('data-pressed')).toBe(false);
        },
        PHASE,
      );

      scenario(
        "a press on a branch's toggle far down the tree opens it in place",
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount, OPEN);
          await scrollTo(mounted, 20060);
          const notes = row(mounted, 'notes');
          expect(offsetOf(mounted, notes)).toBe(20020);
          await pointer.click(itemPart(mounted, 'itemToggle', 'notes'));
          await settle();
          expect(mounted.state().expandedKeys).toEqual(['books', 'notes']);
          expect(keysOf(mounted)).toEqual(
            expect.arrayContaining(['notes', 'note-0', 'note-1', 'note-2']),
          );
          expect(offsetOf(mounted, row(mounted, 'note-2'))).toBe(20080);
          expect(mounted.part('root').getBoundingClientRect().height).toBe(
            20120,
          );
        },
        PHASE,
      );
    });

    group('sizes', () => {
      scenario(
        'itemSize as a function sizes each row by its key',
        async ({ mount }) => {
          const isTall = (key: string) => !key.startsWith('book-');
          const mounted = await mountTree(
            mount,
            { ...OPEN, itemSize: (key: string) => (isTall(key) ? 40 : 20) },
            { rowClass: (key) => (isTall(key) ? 'tv-row tv-tall' : 'tv-row') },
          );
          expect(offsetOf(mounted, row(mounted, 'book-0'))).toBe(40);
          expect(offsetOf(mounted, row(mounted, 'book-3'))).toBe(100);
          expect(mounted.part('root').getBoundingClientRect().height).toBe(
            20120,
          );
        },
        PHASE,
      );

      scenario(
        'measured rows sit where the rows before them end',
        async ({ mount }) => {
          const mounted = await mountTree(
            mount,
            { ...OPEN, shouldMeasureItems: true },
            {
              rowClass: (key) =>
                key === 'book-0' ? 'tv-row tv-tall' : 'tv-row',
            },
          );
          await expect
            .poll(() => offsetOf(mounted, row(mounted, 'book-1')))
            .toBe(60);
          expect(mounted.part('root').getBoundingClientRect().height).toBe(
            20080,
          );
        },
        PHASE,
      );

      scenario(
        'without itemSize every rendered row is measured',
        async ({ mount }) => {
          const mounted = await mountTree(
            mount,
            { ...OPEN, itemSize: undefined },
            { rowClass: () => 'tv-row tv-24' },
          );
          await expect
            .poll(() => offsetOf(mounted, row(mounted, 'book-1')))
            .toBe(48);
        },
        PHASE,
      );
    });

    group('items', () => {
      scenario(
        'new items lay the tree out again',
        async ({ mount }) => {
          const mounted = await mountTree(mount, OPEN);
          await mounted.setProps({ items: smaller(10) });
          await expect
            .poll(() => keysOf(mounted))
            .toEqual(['books', ...books(0, 9), 'notes', 'readme']);
          expect(row(mounted, 'book-9').getAttribute('aria-setsize')).toBe(
            '10',
          );
          expect(mounted.part('root').getBoundingClientRect().height).toBe(260);
        },
        PHASE,
      );
    });

    group('state', () => {
      scenario(
        'public state reports the rendered set',
        async ({ mount }) => {
          const mounted = await mountTree(mount, OPEN);
          const visibleKeys = mounted.state().visibleKeys;
          expect(visibleKeys).toHaveLength(1003);
          expect(mounted.state()).toEqual({
            value: [],
            expandedKeys: ['books'],
            visibleKeys,
            focusedKey: 'books',
            isEmpty: false,
            isDisabled: false,
            isVirtualized: true,
            renderedKeys: ['books', ...books(0, 13)],
          });
        },
        PHASE,
      );

      scenario(
        'without a virtualizer, renderedKeys is visibleKeys, the same array',
        async ({ mount, keyboard }) => {
          const items = smaller(3);
          const mounted = await mount({
            template: library({ items }),
            props: { items, labelledBy: 'tree-name' },
          });
          expect(mounted.state()).toEqual({
            value: [],
            expandedKeys: [],
            visibleKeys: ['books', 'notes', 'readme'],
            focusedKey: 'books',
            isEmpty: false,
            isDisabled: false,
            isVirtualized: false,
            renderedKeys: ['books', 'notes', 'readme'],
          });
          expect(mounted.state().renderedKeys).toBe(
            mounted.state().visibleKeys,
          );
          await tabIn(mounted, keyboard);
          await keyboard.press('ArrowRight');
          expect(mounted.state().renderedKeys).toEqual([
            'books',
            'book-0',
            'book-1',
            'book-2',
            'notes',
            'readme',
          ]);
          expect(keysOf(mounted)).toEqual(mounted.state().renderedKeys);
        },
        PHASE,
      );

      scenario(
        'scrolling, moving focus, opening a branch and selecting never re-render the owner',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, {
            ...OPEN,
            selectionMode: 'single',
          });
          const renders = mounted.renderCount();
          await tabIn(mounted, keyboard);
          await keyboard.press('End');
          await keyboard.press('ArrowUp');
          // Enter selects Notes and opens it (Pressing a row).
          await keyboard.press('Enter');
          await keyboard.press('Home');
          await scrollTo(mounted, 5000);
          expect(mounted.state().value).toEqual(['notes']);
          expect(mounted.state().expandedKeys).toEqual(['books', 'notes']);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });

    group('spoken output', () => {
      scenario(
        'reads a row far down a branch with its level and its place among a thousand',
        async ({ mount, keyboard, spoken }) => {
          const mounted = await mountTree(mount, OPEN);
          await tabIn(mounted, keyboard);
          await keyboard.press('End');
          await keyboard.press('ArrowUp');
          await keyboard.press('ArrowUp');
          expect(focusedRow(mounted)).toBe('book-999');
          expect(await spoken()).toContain(
            'treeitem, Book 999, level 2, position 1000, set size 1000',
          );
        },
        PHASE,
      );
    });

    group('agent bridge', () => {
      scenario(
        'lists every row, rendered or not, and expand shows one that never was',
        async ({ mount }) => {
          const mounted = await mountTree(mount);
          const entry = () =>
            createAgent()
              .snapshot()
              .find(
                (each) =>
                  each.component === 'tree' &&
                  each.label === 'Library' &&
                  !each.offPage,
              );
          // Too many to list: the snapshot counts them, and a query
          // finds a row that was never rendered.
          expect(entry()).toMatchObject({ more: 1006 });
          expect(entry()).not.toHaveProperty('items');
          const found = await createAgent().query({
            within: 'Library',
            text: 'Book 777',
          });
          expect(found).toEqual([
            expect.objectContaining({
              items: [{ value: 'book-777', label: 'Book 777' }],
            }),
          ]);
          expect(keysOf(mounted)).not.toContain('book-777');
          await mounted.call('expand', 'book-500');
          await settle();
          expect(mounted.state().expandedKeys).toEqual(['books']);
          expect(mounted.state().visibleKeys).toContain('book-500');
          expect(keysOf(mounted)).not.toContain('book-500');
        },
        PHASE,
      );
    });
  });
});
