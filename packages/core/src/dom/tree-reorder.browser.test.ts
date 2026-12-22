import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { TreeRow } from '../collections';
import { createInstance, defineBehavior, prop } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createTreeReorder, treeReorderMessage } from './tree-reorder';
import type {
  TreeReorderMessage,
  TreeReorderMove,
  TreeReorderOptions,
} from './tree-reorder';
import type { DomHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const nextTask = () => new Promise((resolve) => setTimeout(resolve));
const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) =>
      left ? requestAnimationFrame(() => step(left - 1)) : resolve();
    step(count);
  });

/** Rows from `key:level` pairs. */
const rowsOf = (text: string): TreeRow[] =>
  text.split(' ').map((pair) => {
    const [key, level] = pair.split(':');
    return { key: key!, level: Number(level) };
  });
const textOf = (rows: readonly TreeRow[]) =>
  rows.map((row) => `${row.key}:${row.level}`).join(' ');

// a
//   a1
//   a2
// b
// c
//   c1
const TREE = 'a:1 a1:2 a2:2 b:1 c:1 c1:2';

interface MountOptions {
  readonly rows?: string;
  readonly options?: Partial<TreeReorderOptions>;
  /** Items whose rows are hidden, as a collapsed item's are. */
  readonly collapsed?: readonly string[];
  /** The rows inside a collapsed item stay, `hidden`, rather than go. */
  readonly keepsHidden?: boolean;
  readonly dir?: 'ltr' | 'rtl';
  readonly hasHandles?: boolean;
  /** The tree's own style, in place of a plain column. */
  readonly rootStyle?: string;
  /** Other handlers for each row, passed to `itemProps()`. */
  readonly handlers?: (key: string) => DomHandlers;
}

/**
 * A tree of 30 px rows, indented 24 px a level, that renders the reorder's
 * rows the way a framework does, after the flush: moving the nodes and
 * taking out the rows inside a collapsed item.
 */
function mount({
  rows: initial = TREE,
  options = {},
  collapsed = [],
  keepsHidden = false,
  dir = 'ltr',
  hasHandles = false,
  rootStyle = 'display: flex; flex-direction: column; width: 200px',
  handlers,
}: MountOptions = {}) {
  let rows = rowsOf(initial);
  const changes: {
    rows: string;
    change: ChangeOptions;
    move: TreeReorderMove;
  }[] = [];
  const messages: TreeReorderMessage[] = [];
  const tree = defineBehavior({
    name: 'tree',
    parts: ['root'],
    itemParts: ['item', 'handle'],
    // Bumped when the rows change, as a framework passes new rows.
    props: { revision: prop(0) },
    setup(ctx) {
      return createTreeReorder(ctx, {
        item: 'item',
        ...(hasHandles ? { handle: 'handle' } : {}),
        rows: () => rows,
        onTreeReorder: (next, change, move) => {
          changes.push({ rows: textOf(next), change, move });
          rows = [...next];
        },
        message: (message) => {
          messages.push(message);
          return '';
        },
        ...options,
      });
    },
    expose: ({ api }) => ({ rows: api.rows() }),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, part, key) =>
      part === 'item'
        ? api.itemProps(key, handlers?.(key))
        : api.handleProps(key),
  });
  const host = document.createElement('uni-tree');
  const root = document.createElement('div');
  root.dir = dir;
  root.setAttribute('style', rootStyle);
  const items = new Map<string, HTMLElement>();
  for (const row of rows) {
    const item = document.createElement('div');
    item.id = `item-${row.key}`;
    item.tabIndex = 0;
    item.textContent = `Item ${row.key.toUpperCase()}`;
    item.setAttribute(
      'style',
      'height: 30px; flex: none; box-sizing: border-box',
    );
    if (hasHandles) {
      const handle = document.createElement('span');
      handle.id = `handle-${row.key}`;
      item.append(handle);
    }
    items.set(row.key, item);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(tree, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  // A framework's render: the rows on screen follow the reorder's rows.
  const render = () => {
    let hiddenBelow = Infinity;
    for (const row of instance.getState().rows) {
      const item = items.get(row.key)!;
      item.hidden = keepsHidden && row.level > hiddenBelow;
      if (row.level > hiddenBelow && !keepsHidden) {
        item.remove();
        continue;
      }
      if (row.level <= hiddenBelow) {
        hiddenBelow = collapsed.includes(row.key) ? row.level : Infinity;
      }
      item.style.paddingInlineStart = `${(row.level - 1) * 24}px`;
      root.append(item);
    }
  };
  render();
  for (const [key, item] of items) {
    binder.attachItem('item', key, item);
    const handle = item.querySelector('span');
    if (handle) binder.attachItem('handle', key, handle);
  }
  const unsubscribe = instance.subscribe(() => queueMicrotask(render));
  instance.start();
  binder.start();
  stops.push(() => {
    unsubscribe();
    binder.stop();
    instance.stop();
  });
  let revision = 0;
  /** The owner's rows change, as a framework passes them. */
  const setRows = (text: string) => {
    rows = rowsOf(text);
    instance.setProps({ revision: ++revision });
    instance.sync();
  };
  const shown = () => textOf(instance.api.rows());
  return { instance, root, items, changes, messages, shown, setRows };
}

function key(target: Element, name: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function pointer(
  type: string,
  point: { x: number; y: number },
  init: PointerEventInit = {},
  on: EventTarget = document,
) {
  const event = new PointerEvent(type, {
    pointerId: 7,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: point.x,
    clientY: point.y,
    ...init,
  });
  on.dispatchEvent(event);
  return event;
}

const centerOf = (element: Element) => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};

describe('createTreeReorder with the keyboard', () => {
  it('moves a row up and down between the rows, at the level it aims for', async () => {
    const { items, shown, changes, messages } = mount();
    const a2 = items.get('a2')!;
    a2.focus();
    expect(key(a2, 'Enter').defaultPrevented).toBe(true);
    expect(a2.hasAttribute('data-moving')).toBe(true);
    expect(messages[0]).toEqual({
      type: 'grab',
      key: 'a2',
      label: 'Item A2',
      parent: 'Item A',
      level: 2,
      position: 2,
      total: 2,
    });
    key(a2, 'ArrowUp');
    expect(shown()).toBe('a:1 a2:2 a1:2 b:1 c:1 c1:2');
    // Above a, nothing is deeper than level 1.
    key(a2, 'ArrowUp');
    expect(shown()).toBe('a2:1 a:1 a1:2 b:1 c:1 c1:2');
    expect(messages.at(-1)).toMatchObject({
      type: 'move',
      parent: undefined,
      level: 1,
      position: 1,
      total: 4,
    });
    // Back down, it aims for level 2 again.
    key(a2, 'ArrowDown');
    expect(shown()).toBe('a:1 a2:2 a1:2 b:1 c:1 c1:2');
    await nextTask();
    expect(document.activeElement).toBe(a2);
    key(a2, ' ');
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      rows: 'a:1 a2:2 a1:2 b:1 c:1 c1:2',
      change: { reason: 'drag', source: 'keyboard' },
      move: { key: 'a2', parent: 'a', index: 0 },
    });
    expect(messages.at(-1)).toMatchObject({ type: 'drop', position: 1 });
    expect(a2.hasAttribute('data-moving')).toBe(false);
  });

  it('goes in a level with Right and out with Left', () => {
    const { items, shown, changes } = mount();
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowRight');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    key(b, 'ArrowRight');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:3 c:1 c1:2');
    // No deeper than a child of the row above.
    key(b, 'ArrowRight');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:3 c:1 c1:2');
    key(b, 'ArrowLeft');
    // Up and Down now aim for level 2, where Left put it.
    key(b, 'ArrowDown');
    expect(shown()).toBe('a:1 a1:2 a2:2 c:1 b:2 c1:2');
    key(b, 'Enter');
    expect(changes[0]!.move).toEqual({ key: 'b', parent: 'c', index: 0 });
  });

  it('swaps Left and Right in a right-to-left tree', () => {
    const { items, shown } = mount({ dir: 'rtl' });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowLeft');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    key(b, 'ArrowRight');
    expect(shown()).toBe(TREE);
  });

  it('reads the reading direction from the tree, not from a row with its own', () => {
    const { items, shown } = mount();
    const b = items.get('b')!;
    b.dir = 'rtl';
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowRight');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    key(b, 'Escape');
  });

  it('never lets a row adopt the children below it', () => {
    const { items, shown } = mount();
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    // Before c1, it goes in as deep as c1, as c's first child.
    key(b, 'ArrowDown');
    expect(shown()).toBe('a:1 a1:2 a2:2 c:1 b:2 c1:2');
    key(b, 'ArrowDown');
    expect(shown()).toBe('a:1 a1:2 a2:2 c:1 c1:2 b:1');
  });

  it('moves an item with every row under it', () => {
    const { items, shown, instance } = mount();
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    expect(items.get('a1')!.hasAttribute('data-moving')).toBe(true);
    expect(instance.api.isMoving('a2')).toBe(true);
    expect(instance.api.isMoving('b')).toBe(false);
    key(a, 'ArrowDown');
    expect(shown()).toBe('b:1 a:1 a1:2 a2:2 c:1 c1:2');
    key(a, 'End');
    expect(shown()).toBe('b:1 c:1 c1:2 a:1 a1:2 a2:2');
    key(a, 'Home');
    expect(shown()).toBe(TREE);
  });

  it('keeps the deepest row within maxLevel, skipping places it does not fit', () => {
    const { items, shown } = mount({ options: { maxLevel: () => 2 } });
    const c = items.get('c')!;
    c.focus();
    key(c, 'Enter');
    // c1 would reach level 3.
    key(c, 'ArrowRight');
    expect(shown()).toBe(TREE);
    key(c, 'ArrowUp');
    expect(shown()).toBe('a:1 a1:2 a2:2 c:1 c1:2 b:1');
    // Between a's children nothing fits at level 1: it goes on to the top.
    key(c, 'ArrowUp');
    expect(shown()).toBe('c:1 c1:2 a:1 a1:2 a2:2 b:1');
    key(c, 'Escape');
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowRight');
    key(b, 'ArrowRight');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
  });

  it('goes only into the items that accept it, at the nearest level that does', () => {
    // a and c are folders; the rest are files, which hold nothing.
    const folders = new Set(['a', 'c']);
    const { items, shown, instance } = mount({
      options: {
        accepts: (_key, parent) => parent === null || folders.has(parent),
      },
    });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    // In a level is under a, a folder.
    key(b, 'ArrowRight');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    // Another is under a2, a file: refused.
    key(b, 'ArrowRight');
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    key(b, 'Escape');
    // Between a1 and a2 it can only be a's child.
    expect(instance.api.move('c', 'a2', 3)).toBe(true);
    expect(shown()).toBe('a:1 a1:2 c:2 c1:3 a2:2 b:1');
    // At the end, under b, a file, nothing fits but the top level.
    expect(instance.api.move('a1', null, 2)).toBe(true);
    expect(shown()).toBe('a:1 c:2 c1:3 a2:2 b:1 a1:1');
  });

  it('moves past the rows inside a collapsed item with it', () => {
    const { items, shown } = mount({ collapsed: ['a'] });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowUp');
    expect(shown()).toBe('b:1 a:1 a1:2 a2:2 c:1 c1:2');
    key(b, 'ArrowDown');
    expect(shown()).toBe(TREE);
    // Not into the collapsed item, where its rows are out of sight.
    key(b, 'ArrowRight');
    expect(shown()).toBe(TREE);
  });

  it('passes the hidden rows of a collapsed item as rows it has none', () => {
    const { items, shown } = mount({ collapsed: ['a'], keepsHidden: true });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowUp');
    expect(shown()).toBe('b:1 a:1 a1:2 a2:2 c:1 c1:2');
    key(b, 'ArrowDown');
    expect(shown()).toBe(TREE);
    key(b, 'ArrowRight');
    expect(shown()).toBe(TREE);
  });

  it('skips the inside of a collapsed item, so the keys keep the row', async () => {
    // a holds a1, hidden while a is collapsed; x is open.
    const { items, shown, messages, instance } = mount({
      rows: 'x:1 x1:2 a:1 a1:2 b:1 c:1',
      collapsed: ['a'],
    });
    const b = items.get('b')!;
    b.focus();
    await userEvent.keyboard('{Enter}');
    // In a level would be inside a, out of sight: nothing fits.
    await userEvent.keyboard('{ArrowRight}');
    expect(shown()).toBe('x:1 x1:2 a:1 a1:2 b:1 c:1');
    await nextTask();
    expect(document.activeElement).toBe(b);
    await userEvent.keyboard('{Escape}');
    expect(instance.api.isMoving('b')).toBe(false);
    expect(messages.map((message) => message.type)).toEqual(['grab', 'cancel']);
    await nextTask();
    expect(document.activeElement).toBe(b);
    // x1 aims for level 2, but below a it goes on at level 1.
    const x1 = items.get('x1')!;
    x1.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{ArrowDown}');
    expect(shown()).toBe('x:1 a:1 a1:2 x1:1 b:1 c:1');
    await nextTask();
    expect(document.activeElement).toBe(x1);
    await userEvent.keyboard('{Enter}');
    expect(instance.api.isMoving('x1')).toBe(false);
    expect(messages.at(-1)).toMatchObject({ type: 'drop', level: 1 });
  });

  it('puts the row back with Escape and Tab, and keeps other keys while up', async () => {
    const { items, shown, changes, messages } = mount();
    const b = items.get('b')!;
    b.focus();
    expect(key(b, 'x').defaultPrevented).toBe(false);
    key(b, 'Enter');
    expect(key(b, 'x').defaultPrevented).toBe(true);
    expect(key(b, 'c', { ctrlKey: true }).defaultPrevented).toBe(false);
    key(b, 'ArrowUp');
    expect(key(b, 'Escape').defaultPrevented).toBe(true);
    expect(shown()).toBe(TREE);
    expect(messages.at(-1)).toMatchObject({ type: 'cancel', level: 1 });
    await nextTask();
    expect(document.activeElement).toBe(b);
    key(b, 'Enter');
    key(b, 'ArrowUp');
    expect(key(b, 'Tab').defaultPrevented).toBe(false);
    expect(shown()).toBe(TREE);
    expect(changes).toEqual([]);
  });

  it('leaves a disabled row, and takes only the keys given', () => {
    const { items, instance } = mount({
      options: {
        isDisabled: (each) => each === 'b',
        grabKeys: () => ['Enter'],
      },
    });
    const b = items.get('b')!;
    expect(key(b, 'Enter').defaultPrevented).toBe(false);
    expect(instance.api.isMoving('b')).toBe(false);
    const c = items.get('c')!;
    expect(key(c, ' ').defaultPrevented).toBe(false);
    expect(key(c, 'Enter').defaultPrevented).toBe(true);
    expect(instance.api.isMoving('c')).toBe(true);
  });

  it('puts the row back when the change is cancelled', () => {
    const { items, shown, messages } = mount({
      options: { onTreeReorder: (_rows, change) => change.cancel() },
    });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowRight');
    key(b, 'Enter');
    expect(shown()).toBe(TREE);
    expect(messages.at(-1)).toMatchObject({ type: 'cancel', level: 1 });
  });
});

describe('createTreeReorder with a pointer', () => {
  it('drags a row between the rows, and sideways in and out of levels', async () => {
    const { items, shown, changes, instance } = mount();
    const b = items.get('b')!;
    const start = centerOf(b);
    pointer('pointerdown', start, {}, b);
    pointer('pointermove', { x: start.x + 1, y: start.y });
    expect(instance.api.isDragging('b')).toBe(false);
    // A level for every 24 px sideways.
    pointer('pointermove', { x: start.x + 30, y: start.y });
    expect(instance.api.isDragging('b')).toBe(true);
    expect(b.hasAttribute('data-dragging')).toBe(true);
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    await nextTask();
    // Past c's middle, before c1, at level 2.
    pointer('pointermove', { x: start.x + 30, y: start.y + 35 });
    expect(shown()).toBe('a:1 a1:2 a2:2 c:1 b:2 c1:2');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    // The row sits 30 px lower now, 35 px below where the press was.
    expect(b.style.getPropertyValue('--drag-y')).toBe('5px');
    pointer('pointerup', { x: start.x + 30, y: start.y + 35 });
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      rows: 'a:1 a1:2 a2:2 c:1 b:2 c1:2',
      change: { reason: 'drag', source: 'mouse' },
      move: { key: 'b', parent: 'c', index: 0 },
    });
    expect(b.style.getPropertyValue('--drag-y')).toBe('');
    expect(b.hasAttribute('data-dragging')).toBe(false);
  });

  it('goes out a level to the left, and lets go with Escape', () => {
    const { items, shown, changes } = mount();
    const a2 = items.get('a2')!;
    const start = centerOf(a2);
    pointer('pointerdown', start, {}, a2);
    pointer('pointermove', { x: start.x - 30, y: start.y });
    expect(shown()).toBe('a:1 a1:2 a2:1 b:1 c:1 c1:2');
    expect(key(document.body, 'Escape').defaultPrevented).toBe(true);
    expect(shown()).toBe(TREE);
    pointer('pointerup', { x: start.x - 30, y: start.y });
    expect(changes).toEqual([]);
  });

  it('reads the reading direction of a drag from the tree, not from a row with its own', () => {
    const { items, shown } = mount();
    const b = items.get('b')!;
    b.dir = 'rtl';
    const start = centerOf(b);
    pointer('pointerdown', start, {}, b);
    pointer('pointermove', { x: start.x + 30, y: start.y });
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    pointer('pointerup', { x: start.x + 30, y: start.y });
  });

  it('keeps the keys that move focus, select or press from the rows while it drags', () => {
    const pressed: string[] = [];
    const { instance, items, shown } = mount({
      handlers: (each) =>
        ({
          keydown: (event: KeyboardEvent) =>
            pressed.push(`${each}:${event.key}`),
        }) as DomHandlers,
    });
    const b = items.get('b')!;
    const start = centerOf(b);
    pointer('pointerdown', start, {}, b);
    pointer('pointermove', { x: start.x + 30, y: start.y });
    expect(instance.api.isDragging('b')).toBe(true);
    for (const name of ['ArrowUp', 'ArrowRight', 'End', 'PageUp', 'Enter']) {
      expect(key(b, name).defaultPrevented).toBe(true);
    }
    expect(key(b, 'x').defaultPrevented).toBe(false);
    expect(pressed).toEqual(['b:x']);
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    pointer('pointerup', { x: start.x + 30, y: start.y });
  });

  it('drags a copy of a block above the page with hasPreview()', () => {
    const { items, changes } = mount({ options: { hasPreview: () => true } });
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 100 });
    const preview = document.querySelector<HTMLElement>('[data-drag-preview]');
    expect(preview).not.toBeNull();
    expect(preview!.getAttribute('data-drag-count')).toBe('3');
    expect(preview!.hasAttribute('data-moving')).toBe(false);
    expect(a.style.getPropertyValue('--drag-y')).toBe('');
    pointer('pointerup', { x: start.x, y: start.y + 100 });
    expect(document.querySelector('[data-drag-preview]')).toBeNull();
    expect(changes[0]!.rows).toBe('b:1 a:1 a1:2 a2:2 c:1 c1:2');
  });

  it('stops mid-drag without a word, leaving nothing picked up', () => {
    const { instance, items, shown, messages, changes } = mount();
    const b = items.get('b')!;
    const start = centerOf(b);
    pointer('pointerdown', start, {}, b);
    pointer('pointermove', { x: start.x + 30, y: start.y });
    expect(shown()).toBe('a:1 a1:2 a2:2 b:2 c:1 c1:2');
    instance.stop();
    expect(messages.map((message) => message.type)).toEqual(['grab', 'move']);
    expect(shown()).toBe(TREE);
    expect(instance.api.isMoving('b')).toBe(false);
    expect(b.style.getPropertyValue('--drag-x')).toBe('');
    expect(changes).toEqual([]);
  });

  it('puts focus back on the row the renders moved, once it drops', async () => {
    const { items, changes } = mount();
    const b = items.get('b')!;
    const start = centerOf(b);
    pointer('pointerdown', start, {}, b);
    expect(document.activeElement).toBe(b);
    pointer('pointermove', { x: start.x, y: start.y + 35 });
    await nextTask();
    pointer('pointerup', { x: start.x, y: start.y + 35 });
    await nextTask();
    expect(changes).toHaveLength(1);
    expect(document.activeElement).toBe(b);
  });

  it('ends the drag and takes its copy away when the row goes', () => {
    const { instance, items, setRows, changes, messages } = mount({
      options: { hasPreview: () => true },
    });
    const b = items.get('b')!;
    const start = centerOf(b);
    pointer('pointerdown', start, {}, b);
    pointer('pointermove', { x: start.x, y: start.y + 35 });
    expect(document.querySelector('[data-drag-preview]')).not.toBeNull();
    setRows('a:1 a1:2 a2:2 c:1 c1:2');
    expect(instance.api.isDragging('b')).toBe(false);
    expect(document.querySelector('[data-drag-preview]')).toBeNull();
    pointer('pointerup', { x: start.x, y: start.y + 35 });
    expect(changes).toEqual([]);
    expect(messages.map((message) => message.type)).not.toContain('cancel');
  });

  it('drags touch only from a handle, which gets touch-action', () => {
    const { items, instance } = mount({ hasHandles: true });
    const handle = items.get('b')!.querySelector('span')!;
    expect(handle.style.touchAction).toBe('none');
    const start = centerOf(items.get('b')!);
    pointer('pointerdown', start, { pointerType: 'touch' }, handle);
    pointer(
      'pointermove',
      { x: start.x + 30, y: start.y },
      {
        pointerType: 'touch',
      },
    );
    expect(instance.api.isDragging('b')).toBe(true);
    pointer(
      'pointerup',
      { x: start.x + 30, y: start.y },
      {
        pointerType: 'touch',
      },
    );
  });

  it('keeps dragging the first finger’s row when a second touches another handle', () => {
    const { items, instance, changes } = mount({ hasHandles: true });
    const handleB = items.get('b')!.querySelector('span')!;
    const handleC = items.get('c')!.querySelector('span')!;
    const touch = (pointerId: number, isPrimary: boolean) => ({
      pointerId,
      pointerType: 'touch',
      isPrimary,
    });
    const start = centerOf(items.get('b')!);
    const end = { x: start.x + 30, y: start.y };
    pointer('pointerdown', start, touch(1, true), handleB);
    pointer('pointerdown', centerOf(handleC), touch(2, false), handleC);
    pointer('pointermove', end, touch(1, true));
    expect(instance.api.isDragging('b')).toBe(true);
    expect(instance.api.isDragging('c')).toBe(false);
    pointer('pointerup', end, touch(1, true));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ move: { key: 'b', parent: 'a' } });
  });
});

describe('createTreeReorder near a scroller edge', () => {
  it('scrolls no further than the rows go while the row follows the pointer', async () => {
    const { root, items } = mount({
      rows: Array.from({ length: 12 }, (_, at) => `r${at + 1}:1`).join(' '),
      rootStyle:
        'display: flex; flex-direction: column; width: 200px; height: 150px; overflow: auto; position: relative',
    });
    // The consumer's styles keep the dragged row under the pointer.
    const style = document.createElement('style');
    style.textContent =
      '[data-dragging] { translate: var(--drag-x) var(--drag-y); }';
    document.body.append(style);
    root.scrollTop = 0;
    const end = root.scrollHeight - root.clientHeight;
    // About 210 px; the fonts each engine has move it by a pixel or two.
    expect(end).toBeGreaterThan(150);
    const row = items.get('r1')!;
    const start = centerOf(row);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointerdown', start, {}, row);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    await frames(60);
    // The translated row grows the scroll area as it follows: the end of
    // the rows still ends the scrolling.
    expect(root.scrollTop).toBeGreaterThan(end - 20);
    expect(root.scrollTop).toBeLessThanOrEqual(end);
    pointer('pointerup', { x: start.x, y: bottom }, {}, row);
  });
});

describe('createTreeReorder from code and with new rows', () => {
  it('moves an item at once with move(), at the level nearest that fits', () => {
    const { changes, instance, shown } = mount();
    expect(instance.api.move('c', 'a', 2)).toBe(true);
    expect(changes[0]).toMatchObject({
      rows: 'c:1 c1:2 a:1 a1:2 a2:2 b:1',
      change: { reason: 'action' },
      move: { key: 'c', parent: null, index: 0 },
    });
    expect(instance.api.move('b', null, 5)).toBe(true);
    expect(shown()).toBe('c:1 c1:2 a:1 a1:2 a2:2 b:3');
    expect(instance.api.move('b', null, 3)).toBe(false);
    expect(instance.api.move('missing', null, 1)).toBe(false);
  });

  it('keeps a moved row under its parent, after its sibling, as the rows change', () => {
    const { items, shown, setRows } = mount();
    const a2 = items.get('a2')!;
    a2.focus();
    key(a2, 'Enter');
    key(a2, 'ArrowUp');
    expect(shown()).toBe('a:1 a2:2 a1:2 b:1 c:1 c1:2');
    setRows('b:1 a:1 a1:2 a2:2 c:1 c1:2');
    expect(shown()).toBe('b:1 a:1 a2:2 a1:2 c:1 c1:2');
    // The item itself goes: the move ends.
    setRows('b:1 a:1 a1:2 c:1 c1:2');
    expect(shown()).toBe('b:1 a:1 a1:2 c:1 c1:2');
  });

  it('keeps focus on a handle the row was picked up with', async () => {
    const { items, changes } = mount({ hasHandles: true });
    for (const item of items.values()) item.removeAttribute('tabindex');
    // A handle that takes focus, on a row that doesn't.
    const handle = items.get('b')!.querySelector('span')!;
    handle.tabIndex = 0;
    handle.focus();
    key(handle, 'Enter');
    key(handle, 'ArrowDown');
    await nextTask();
    expect(document.activeElement).toBe(handle);
    key(handle, 'Enter');
    expect(changes[0]!.rows).toBe('a:1 a1:2 a2:2 c:1 b:2 c1:2');
    await nextTask();
    expect(document.activeElement).toBe(handle);
  });

  it('follows the new rows while the row has not moved yet', () => {
    const { items, shown, setRows, instance } = mount();
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    setRows('a:1 a1:2 b:1 c:1 c1:2 a2:1');
    expect(shown()).toBe('a:1 a1:2 b:1 c:1 c1:2 a2:1');
    expect(instance.api.isMoving('a2')).toBe(false);
  });
});

describe('treeReorderMessage', () => {
  it('says the level, the parent and the place in English', () => {
    const message = {
      key: 'a2',
      label: 'Notes',
      parent: 'Work',
      level: 2,
      position: 1,
      total: 3,
    };
    expect(treeReorderMessage({ type: 'grab', ...message })).toBe(
      'Picked up Notes, level 2 in Work, position 1 of 3.',
    );
    expect(
      treeReorderMessage({ type: 'drop', ...message, parent: undefined }),
    ).toBe('Dropped Notes at level 2, position 1 of 3.');
    expect(treeReorderMessage({ type: 'cancel', ...message })).toBe(
      'Moved Notes back to level 2 in Work, position 1 of 3.',
    );
  });
});
