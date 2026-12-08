import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createChangeDetails,
  createInstance,
  defineBehavior,
  prop,
} from '../runtime';
import type { ChangeDetails, ChangeOptions } from '../runtime';
import { createBinder } from './binder';
import { createItemPress } from './press';
import { createReorder, reorderMessage } from './reorder';
import type { ReorderMessage, ReorderOptions } from './reorder';
import type { DomHandlers } from './types';
import { mergeHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const nextTask = () => new Promise((resolve) => setTimeout(resolve));

interface MountOptions {
  readonly keys?: string[];
  readonly options?: Partial<ReorderOptions>;
  /** Flex-wrapped rows of `columns` 40 px items, for `axis: 'grid'`. */
  readonly columns?: number;
  readonly hasHandles?: boolean;
  readonly dir?: 'ltr' | 'rtl';
  /** Other handlers for each item, passed to `itemProps()`. */
  readonly handlers?: (key: string) => DomHandlers;
  /** Items pressed with `createItemPress`, as in a list that selects. */
  readonly hasPress?: boolean;
  /** The list's own style, in place of a plain column. */
  readonly rootStyle?: string;
}

/**
 * A list of 40 px items that renders the reorder's order the way a
 * framework does, by moving the nodes after the flush, so a focused item
 * loses focus to the body.
 */
function mount({
  keys = ['a', 'b', 'c', 'd'],
  options = {},
  columns,
  hasHandles = false,
  dir = 'ltr',
  handlers,
  hasPress = false,
  rootStyle,
}: MountOptions = {}) {
  let order = [...keys];
  const presses: string[] = [];
  const changes: { keys: readonly string[]; change: ChangeOptions }[] = [];
  const messages: ReorderMessage[] = [];
  const list = defineBehavior({
    name: 'list',
    parts: ['root'],
    itemParts: ['item', 'handle'],
    // Bumped when the items change, as a framework passes new items.
    props: { revision: prop(0) },
    setup(ctx) {
      const press = hasPress
        ? createItemPress(ctx, {
            element: (each) =>
              ctx.itemElement('item', each) as HTMLElement | null,
            isDisabled: () => false,
            onPress: (each) => presses.push(each),
          })
        : null;
      const reorder = createReorder(ctx, {
        item: 'item',
        ...(hasHandles ? { handle: 'handle' } : {}),
        keys: () => order,
        onReorder: (next, change) => {
          changes.push({ keys: next, change });
          order = [...next];
        },
        message: (message) => {
          messages.push(message);
          return '';
        },
        ...options,
      });
      return { ...reorder, press };
    },
    expose: ({ api }) => ({ order: api.order() }),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, part, key) =>
      part === 'item'
        ? api.itemProps(
            key,
            mergeHandlers(
              api.press?.handlers(key) ?? {},
              handlers?.(key) ?? {},
            ),
          )
        : api.handleProps(key),
  });
  const host = document.createElement('uni-list');
  const root = document.createElement('div');
  root.dir = dir;
  root.setAttribute(
    'style',
    rootStyle ??
      (columns
        ? `display: flex; flex-wrap: wrap; width: ${columns * 40}px`
        : 'display: flex; flex-direction: column; width: 120px'),
  );
  const items = new Map<string, HTMLElement>();
  for (const key of keys) {
    const item = document.createElement('div');
    item.id = `item-${key}`;
    item.tabIndex = 0;
    item.textContent = `Item ${key.toUpperCase()}`;
    item.setAttribute('style', 'width: 40px; height: 40px; flex: none');
    if (hasHandles) {
      const handle = document.createElement('span');
      handle.id = `handle-${key}`;
      item.append(handle);
    }
    root.append(item);
    items.set(key, item);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(list, { props: {} });
  const binder = createBinder(instance, { host });
  binder.attach('root', root);
  for (const [key, item] of items) {
    binder.attachItem('item', key, item);
    const handle = item.querySelector('span');
    if (handle) binder.attachItem('handle', key, handle);
  }
  // A framework's render: after the flush, the nodes follow the order.
  const render = () => {
    for (const key of instance.getState().order) root.append(items.get(key)!);
  };
  const unsubscribe = instance.subscribe(() => queueMicrotask(render));
  instance.start();
  binder.start();
  stops.push(() => {
    unsubscribe();
    binder.stop();
    instance.stop();
  });
  const shown = () => [...root.children].map((node) => node.id.slice(5));
  let revision = 0;
  const rerender = () => {
    instance.setProps({ revision: ++revision });
    instance.sync();
  };
  const restart = () => {
    binder.stop();
    instance.stop();
    instance.start();
    binder.start();
  };
  return {
    instance,
    root,
    items,
    changes,
    messages,
    presses,
    shown,
    rerender,
    restart,
  };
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

describe('createReorder with the keyboard', () => {
  it('leaves no picked-up item behind when the instance stops mid-move', () => {
    const { items, changes, restart } = mount();
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    expect(b.hasAttribute('data-moving')).toBe(true);
    // Stopped and started again, as Vue's <KeepAlive> does.
    restart();
    expect(b.hasAttribute('data-moving')).toBe(false);
    expect(changes).toEqual([]);
  });

  it('picks an item up, moves it with the arrows and drops it', async () => {
    const { instance, items, changes, messages, shown } = mount();
    const b = items.get('b')!;
    b.focus();
    expect(key(b, 'Enter').defaultPrevented).toBe(true);
    expect(b.hasAttribute('data-moving')).toBe(true);
    expect(b.hasAttribute('data-dragging')).toBe(false);
    expect(key(b, 'ArrowDown').defaultPrevented).toBe(true);
    await nextTask();
    expect(shown()).toEqual(['a', 'c', 'b', 'd']);
    // Moving the node dropped focus to the body; it went back.
    expect(document.activeElement).toBe(b);
    key(b, 'ArrowDown');
    key(b, 'ArrowUp');
    key(b, 'ArrowUp');
    key(b, 'ArrowUp');
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
    expect(changes).toEqual([]);
    key(b, ' ');
    expect(changes).toHaveLength(1);
    expect(changes[0]!.keys).toEqual(['b', 'a', 'c', 'd']);
    expect(changes[0]!.change.reason).toBe('drag');
    expect(changes[0]!.change.source).toBe('keyboard');
    expect(b.hasAttribute('data-moving')).toBe(false);
    expect(messages.map((message) => message.type)).toEqual([
      'grab',
      'move',
      'move',
      'move',
      'move',
      'move',
      'drop',
    ]);
    expect(messages[0]).toEqual({
      type: 'grab',
      key: 'b',
      label: 'Item B',
      count: 1,
      position: 2,
      total: 4,
    });
    expect(messages.at(-1)).toMatchObject({ type: 'drop', position: 1 });
    await nextTask();
    expect(shown()).toEqual(['b', 'a', 'c', 'd']);
    expect(document.activeElement).toBe(b);
  });

  it('moves to the ends with Home and End', () => {
    const { instance, items } = mount();
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'End');
    expect(instance.getState().order).toEqual(['a', 'c', 'd', 'b']);
    key(b, 'Home');
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
  });

  it('puts the item back with Escape, without a change', async () => {
    const { instance, items, changes, messages } = mount();
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    const escape = key(a, 'Escape');
    expect(escape.defaultPrevented).toBe(true);
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    expect(changes).toEqual([]);
    expect(messages.at(-1)).toMatchObject({ type: 'cancel', position: 1 });
    await nextTask();
    expect(document.activeElement).toBe(a);
  });

  it('puts the item back when Tab or a click moves focus away', async () => {
    const { instance, items, changes } = mount();
    const a = items.get('a')!;
    const outside = document.createElement('button');
    document.body.append(outside);
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    const tab = key(a, 'Tab');
    expect(tab.defaultPrevented).toBe(false);
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    await nextTask();
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    await nextTask();
    outside.focus();
    expect(instance.api.isMoving('a')).toBe(false);
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    expect(changes).toEqual([]);
  });

  it('keeps other keys while an item is up, but not shortcuts', () => {
    const { items } = mount();
    const a = items.get('a')!;
    a.focus();
    expect(key(a, 'x').defaultPrevented).toBe(false);
    key(a, 'Enter');
    expect(key(a, 'x').defaultPrevented).toBe(true);
    expect(key(a, 'PageDown').defaultPrevented).toBe(true);
    expect(key(a, 'c', { ctrlKey: true }).defaultPrevented).toBe(false);
  });

  it('takes only the keys given, and not from a control inside', () => {
    const { instance, items } = mount({
      options: { grabKeys: () => ['Enter'] },
    });
    const a = items.get('a')!;
    const input = document.createElement('input');
    a.append(input);
    a.focus();
    expect(key(a, ' ').defaultPrevented).toBe(false);
    expect(instance.api.isMoving('a')).toBe(false);
    expect(key(input, 'Enter').defaultPrevented).toBe(false);
    expect(instance.api.isMoving('a')).toBe(false);
    key(a, 'Enter', { shiftKey: true });
    expect(instance.api.isMoving('a')).toBe(false);
    key(a, 'Enter');
    expect(instance.api.isMoving('a')).toBe(true);
  });

  it('skips a disabled item, which still moves aside', () => {
    const { instance, items } = mount({
      options: { isDisabled: (each) => each === 'b' },
    });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    expect(instance.api.isMoving('b')).toBe(false);
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
  });

  it('flips Left and Right right to left in a row', () => {
    const { instance, items } = mount({
      options: { axis: () => 'horizontal' },
      dir: 'rtl',
    });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowLeft');
    expect(instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
    key(b, 'ArrowDown');
    expect(instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
  });

  it('reads the reading direction from the list, not from an item with its own', () => {
    const { instance, items } = mount({
      options: { axis: () => 'horizontal' },
      rootStyle: 'display: flex; width: 160px',
    });
    const b = items.get('b')!;
    b.dir = 'rtl';
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowRight');
    expect(instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
    key(b, 'ArrowLeft');
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    key(b, 'Escape');
  });

  it('follows the screen in a list laid out in reverse, with isReversed', () => {
    const column = mount({
      rootStyle: 'display: flex; flex-direction: column-reverse; width: 120px',
      options: { isReversed: () => true },
    });
    const b = column.items.get('b')!;
    b.focus();
    key(b, 'Enter');
    // Up shows it higher: a later place.
    key(b, 'ArrowUp');
    expect(column.instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
    key(b, 'ArrowDown');
    key(b, 'ArrowDown');
    expect(column.instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
    // Home and End still go to the first and last place.
    key(b, 'End');
    expect(column.instance.getState().order).toEqual(['a', 'c', 'd', 'b']);
    key(b, 'Escape');
    column.root.parentElement!.remove();
    // A reversed row right to left shows left to right.
    const row = mount({
      dir: 'rtl',
      rootStyle: 'display: flex; flex-direction: row-reverse; width: 160px',
      options: { axis: () => 'horizontal', isReversed: () => true },
    });
    const rowB = row.items.get('b')!;
    rowB.focus();
    key(rowB, 'Enter');
    key(rowB, 'ArrowRight');
    expect(row.instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
    key(rowB, 'Escape');
    row.root.parentElement!.remove();
    // A reversed grid runs each row the other way, its rows top to bottom.
    const grid = mount({
      keys: ['a', 'b', 'c', 'd', 'e', 'f'],
      rootStyle:
        'display: flex; flex-wrap: wrap; flex-direction: row-reverse; width: 120px',
      options: { axis: () => 'grid', isReversed: () => true },
    });
    const gridB = grid.items.get('b')!;
    gridB.focus();
    key(gridB, 'Enter');
    key(gridB, 'ArrowLeft');
    expect(grid.instance.getState().order).toEqual([
      'a',
      'c',
      'b',
      'd',
      'e',
      'f',
    ]);
    key(gridB, 'ArrowDown');
    expect(grid.instance.getState().order).toEqual([
      'a',
      'c',
      'd',
      'e',
      'f',
      'b',
    ]);
  });

  it('moves a row at a time in a grid with Up and Down', () => {
    const { instance, items } = mount({
      keys: ['a', 'b', 'c', 'd', 'e', 'f'],
      columns: 3,
      options: { axis: () => 'grid' },
    });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowDown');
    expect(instance.getState().order).toEqual(['a', 'c', 'd', 'e', 'b', 'f']);
    // No row below the last.
    key(b, 'ArrowDown');
    expect(instance.getState().order).toEqual(['a', 'c', 'd', 'e', 'b', 'f']);
    key(b, 'ArrowRight');
    expect(instance.getState().order).toEqual(['a', 'c', 'd', 'e', 'f', 'b']);
  });

  it('moves a row at a time in a grid of items of different heights', () => {
    const { instance, items } = mount({
      keys: ['a', 'b', 'c', 'd', 'e', 'f'],
      rootStyle:
        'display: flex; flex-wrap: wrap; width: 120px; align-items: center',
      options: { axis: () => 'grid' },
    });
    // Taller than the rest of its row, which sit in its middle.
    items.get('a')!.style.height = '60px';
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowDown');
    expect(instance.getState().order).toEqual(['a', 'c', 'd', 'e', 'b', 'f']);
  });

  it('drops by the row under the pointer in a grid of items of different heights', () => {
    const { instance, items } = mount({
      keys: ['a', 'b', 'c', 'd', 'e', 'f'],
      rootStyle:
        'display: flex; flex-wrap: wrap; width: 120px; align-items: flex-start',
      options: { axis: () => 'grid' },
    });
    // The first row is as tall as b; a and c are shorter.
    items.get('b')!.style.height = '80px';
    const a = items.get('a')!.getBoundingClientRect();
    const f = items.get('f')!;
    const start = centerOf(f);
    pointer('pointerdown', start, {}, f);
    pointer('pointermove', { x: start.x, y: start.y - 10 });
    // Left of a, below its bottom, still in the first row.
    pointer('pointermove', { x: a.left + 5, y: a.bottom + 20 });
    expect(instance.getState().order).toEqual(['f', 'a', 'b', 'c', 'd', 'e']);
    pointer('pointerup', { x: a.left + 5, y: a.bottom + 20 });
  });

  it('moves the focused item at once with Alt and an arrow, when allowed', async () => {
    const off = mount();
    const offA = off.items.get('a')!;
    offA.focus();
    expect(key(offA, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(off.changes).toEqual([]);
    off.root.parentElement!.remove();
    const { items, changes, messages } = mount({
      options: { allowsAltArrows: () => true },
    });
    const a = items.get('a')!;
    a.focus();
    expect(key(a, 'ArrowDown', { altKey: true }).defaultPrevented).toBe(true);
    expect(changes[0]).toMatchObject({
      keys: ['b', 'a', 'c', 'd'],
      change: { reason: 'drag', source: 'keyboard' },
    });
    expect(messages.at(-1)).toMatchObject({ type: 'drop', position: 2 });
    key(a, 'End', { altKey: true });
    expect(changes[1]!.keys).toEqual(['b', 'c', 'd', 'a']);
    // Already last: nothing changes.
    key(a, 'ArrowDown', { altKey: true });
    expect(changes).toHaveLength(2);
    await nextTask();
    expect(document.activeElement).toBe(a);
  });

  it('moves a group as one block, gathered where the item is', () => {
    const { instance, items, changes, messages } = mount({
      keys: ['a', 'b', 'c', 'd', 'e'],
      options: { group: () => ['a', 'd'] },
    });
    const d = items.get('d')!;
    d.focus();
    key(d, 'Enter');
    expect(instance.getState().order).toEqual(['b', 'c', 'a', 'd', 'e']);
    expect(items.get('a')!.hasAttribute('data-moving')).toBe(true);
    expect(messages[0]).toMatchObject({ type: 'grab', count: 2 });
    key(d, 'Home');
    expect(instance.getState().order).toEqual(['a', 'd', 'b', 'c', 'e']);
    key(d, 'Enter');
    expect(changes[0]!.keys).toEqual(['a', 'd', 'b', 'c', 'e']);
  });

  it('puts the item back when the change is cancelled', () => {
    const onReorder = vi.fn((_keys: readonly string[], change: ChangeDetails) =>
      change.cancel(),
    );
    const { instance, items, messages } = mount({ options: { onReorder } });
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    key(a, 'Enter');
    expect(onReorder).toHaveBeenCalledOnce();
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    expect(messages.at(-1)).toMatchObject({ type: 'cancel', position: 1 });
  });

  it("takes a cancel from the owner of the bindable it's passed to", () => {
    // `Bindable.set()` hands its owner details made from `change` this way.
    const { items, messages } = mount({
      options: {
        onReorder: (_keys, change) => createChangeDetails(change).cancel(),
      },
    });
    const a = items.get('a')!;
    a.focus();
    // Alt with an arrow moves at once: cancelled, it says nothing.
    key(a, 'ArrowDown', { altKey: true });
    expect(messages).toEqual([]);
    key(a, 'Enter');
    key(a, 'ArrowDown');
    key(a, 'Enter');
    expect(messages.at(-1)).toMatchObject({ type: 'cancel' });
  });

  it('takes a controlled order that arrives on the next render', async () => {
    let order = ['a', 'b', 'c', 'd'];
    const { instance, items, messages, rerender } = mount({
      options: {
        keys: () => order,
        // The owner's render brings the order later, as React's does.
        onReorder: (next) => {
          queueMicrotask(() => {
            order = [...next];
            rerender();
          });
        },
      },
    });
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    key(a, 'Enter');
    expect(messages.at(-1)).toMatchObject({ type: 'drop', position: 2 });
    await Promise.resolve();
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
  });

  it('keeps focus on the dropped item when the owner applies the order later', async () => {
    let order = ['a', 'b', 'c', 'd'];
    const { items, shown, rerender } = mount({
      options: {
        keys: () => order,
        // After a server answers, well past the next render.
        onReorder: (next) => {
          setTimeout(() => {
            order = [...next];
            rerender();
          }, 50);
        },
      },
    });
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    key(a, 'Enter');
    await vi.waitFor(() => expect(shown()).toEqual(['b', 'a', 'c', 'd']));
    await nextTask();
    expect(document.activeElement).toBe(a);
  });

  it('leaves focus alone once the person acts again after a drop', async () => {
    let order = ['a', 'b', 'c', 'd'];
    const { items, shown, rerender } = mount({
      options: {
        keys: () => order,
        onReorder: (next) => {
          setTimeout(() => {
            order = [...next];
            rerender();
          }, 50);
        },
      },
    });
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    key(a, 'Enter');
    // A press elsewhere, then focus leaves the item for nowhere.
    document.body.dispatchEvent(new PointerEvent('pointerdown'));
    a.blur();
    await vi.waitFor(() => expect(shown()).toEqual(['b', 'a', 'c', 'd']));
    await nextTask();
    expect(document.activeElement).toBe(document.body);
  });

  it('follows the order when items change while one moves', () => {
    let order = ['a', 'b', 'c', 'd'];
    const { instance, items, rerender } = mount({
      options: { keys: () => order },
    });
    const c = items.get('c')!;
    c.focus();
    key(c, 'Enter');
    key(c, 'ArrowUp');
    expect(instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
    order = ['b', 'c', 'd'];
    rerender();
    expect(instance.getState().order).toEqual(['c', 'b', 'd']);
    order = ['b', 'd'];
    rerender();
    expect(instance.api.isMoving('c')).toBe(false);
    expect(instance.getState().order).toEqual(['b', 'd']);
  });

  it('keeps a moved item after the same item when one comes in before it', () => {
    let order = ['a', 'b', 'c', 'd'];
    const { instance, items, rerender } = mount({
      keys: ['x', 'a', 'b', 'c', 'd'],
      options: { keys: () => order },
    });
    const b = items.get('b')!;
    b.focus();
    key(b, 'Enter');
    key(b, 'ArrowDown');
    expect(instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
    order = ['x', 'a', 'b', 'c', 'd'];
    rerender();
    // Still after c, where it was moved to.
    expect(instance.getState().order).toEqual(['x', 'a', 'c', 'b', 'd']);
  });

  it('follows an item that has not moved yet, so a drop changes nothing', () => {
    let order = ['a', 'b', 'c', 'd'];
    const { instance, items, changes, rerender } = mount({
      options: { keys: () => order },
    });
    const c = items.get('c')!;
    c.focus();
    key(c, 'Enter');
    // Moved to the top by someone else while it is up.
    order = ['c', 'a', 'b', 'd'];
    rerender();
    expect(instance.getState().order).toEqual(['c', 'a', 'b', 'd']);
    key(c, 'Enter');
    expect(changes).toEqual([]);
  });

  it('keeps focus on a handle the item was picked up with', async () => {
    const { items, changes } = mount({
      keys: ['a', 'b', 'c'],
      hasHandles: true,
    });
    for (const item of items.values()) item.removeAttribute('tabindex');
    // A handle that takes focus, on an item that doesn't.
    const handle = items.get('a')!.querySelector('span')!;
    handle.tabIndex = 0;
    handle.focus();
    key(handle, 'Enter');
    key(handle, 'ArrowDown');
    await nextTask();
    expect(document.activeElement).toBe(handle);
    key(handle, 'ArrowDown');
    await nextTask();
    expect(document.activeElement).toBe(handle);
    key(handle, 'Enter');
    expect(changes.map((change) => change.keys)).toEqual([['b', 'c', 'a']]);
    await nextTask();
    expect(document.activeElement).toBe(handle);
  });

  it('keeps focus on a button in the item that moves it with move()', async () => {
    const { instance, items, shown, rerender } = mount();
    const button = document.createElement('button');
    items.get('a')!.append(button);
    button.addEventListener('click', () => {
      instance.api.move('a', 2);
      // The owner renders the new order.
      rerender();
    });
    button.focus();
    button.click();
    await nextTask();
    expect(shown()).toEqual(['b', 'c', 'a', 'd']);
    expect(document.activeElement).toBe(button);
  });

  it('puts focus on the item when the button that moved it turns disabled', async () => {
    const { instance, items, shown, rerender } = mount();
    const moveUp = document.createElement('button');
    moveUp.textContent = 'Move up';
    items.get('b')!.append(moveUp);
    moveUp.addEventListener('click', () => {
      instance.api.move('b', 0);
      // The owner renders the new order, then disables "Move up" at the top.
      rerender();
      queueMicrotask(() => {
        moveUp.disabled = shown()[0] === 'b';
      });
    });
    moveUp.focus();
    moveUp.click();
    await nextTask();
    expect(shown()).toEqual(['b', 'a', 'c', 'd']);
    expect(moveUp.disabled).toBe(true);
    expect(document.activeElement).toBe(items.get('b'));
  });

  it('keeps an item press from pressing on the key that drops', () => {
    const presses: string[] = [];
    const { items } = mount({
      keys: ['a', 'b'],
      options: { grabKeys: () => [' '] },
      handlers: (each) =>
        ({
          keydown: (event: KeyboardEvent) =>
            presses.push(`${each}:${event.key}`),
        }) as DomHandlers,
    });
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    expect(presses).toEqual(['a:Enter']);
    key(a, ' ');
    key(a, 'ArrowDown');
    key(a, 'Enter');
    expect(presses).toEqual(['a:Enter']);
    key(a, 'Enter');
    expect(presses).toEqual(['a:Enter', 'a:Enter']);
  });
});

const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) =>
      left ? requestAnimationFrame(() => step(left - 1)) : resolve();
    step(count);
  });

describe('createReorder near a scroller edge', () => {
  const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const rootStyle =
    'display: flex; flex-direction: column; width: 120px; height: 120px; overflow: auto; position: relative';

  it('scrolls the list while the pointer holds near its edge, and keeps the item under it', async () => {
    const { instance, root, items, changes } = mount({ keys, rootStyle });
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    await frames(12);
    expect(root.scrollTop).toBeGreaterThan(40);
    // The pointer at rest points at rows the scroll brought up.
    const order = instance.getState().order;
    expect(order.indexOf('a')).toBeGreaterThan(3);
    // Still under the pointer: its box holds the pointer.
    const box = a.getBoundingClientRect();
    const dy = Number.parseFloat(a.style.getPropertyValue('--drag-y'));
    expect(box.top + dy).toBeLessThan(bottom);
    expect(box.bottom + dy).toBeGreaterThan(bottom);
    pointer('pointerup', { x: start.x, y: bottom }, {}, a);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.keys.indexOf('a')).toBe(order.indexOf('a'));
  });

  it('scrolls no further than the items go while the item follows the pointer', async () => {
    const { root, items } = mount({ keys, rootStyle });
    // The consumer's styles keep the dragged item under the pointer.
    const style = document.createElement('style');
    style.textContent =
      '[data-dragging] { translate: var(--drag-x) var(--drag-y); }';
    document.body.append(style);
    root.scrollTop = 0;
    // About 280 px; the fonts each engine has move it by a pixel or two.
    const end = root.scrollHeight - root.clientHeight;
    expect(end).toBeGreaterThan(200);
    const a = items.get('a')!;
    const start = centerOf(a);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    await frames(60);
    // The translated item grows the scroll area as it follows: the end of
    // the items still ends the scrolling.
    expect(root.scrollTop).toBeGreaterThan(end - 20);
    expect(root.scrollTop).toBeLessThanOrEqual(end);
    pointer('pointerup', { x: start.x, y: bottom }, {}, a);
  });

  it('follows a scroll of the user’s own under a pointer at rest: moves the item on and keeps it under the pointer', async () => {
    const { instance, root, items, changes } = mount({ keys, rootStyle });
    root.scrollTop = 0;
    const a = items.get('a')!;
    const start = centerOf(a);
    // The list's middle, outside its edge bands: nothing scrolls by itself.
    const middle = root.getBoundingClientRect().top + 60;
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: middle });
    await frames(2);
    expect(root.scrollTop).toBe(0);
    const before = instance.getState().order.indexOf('a');
    // The wheel, the keyboard or a script.
    root.scrollTop = 120;
    await frames(3);
    const order = instance.getState().order;
    expect(order.indexOf('a')).toBeGreaterThan(before + 1);
    const box = a.getBoundingClientRect();
    const dy = Number.parseFloat(a.style.getPropertyValue('--drag-y'));
    expect(box.top + dy).toBeLessThan(middle);
    expect(box.bottom + dy).toBeGreaterThan(middle);
    pointer('pointerup', { x: start.x, y: middle }, {}, a);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.keys.indexOf('a')).toBe(order.indexOf('a'));
  });

  it('scrolls nothing with autoScroll: false', async () => {
    const { root, items } = mount({
      keys,
      rootStyle,
      options: { autoScroll: false },
    });
    // Firefox gives a scroller made where another just was that one's
    // scroll.
    root.scrollTop = 0;
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', {
      x: start.x,
      y: root.getBoundingClientRect().bottom - 4,
    });
    await frames(6);
    expect(root.scrollTop).toBe(0);
    pointer('pointerup', start, {}, a);
  });
});

describe('createReorder with a preview', () => {
  it('drags a copy above the page while the item shows where it drops', async () => {
    const { instance, items, changes } = mount({
      options: { hasPreview: () => true },
    });
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    const copy = document.querySelector<HTMLElement>('[data-drag-preview]')!;
    expect(copy).not.toBeNull();
    expect(copy.textContent).toBe('Item A');
    expect(copy.hasAttribute('data-dragging')).toBe(false);
    expect(copy.hasAttribute('data-moving')).toBe(false);
    expect(copy.hasAttribute('data-drag-count')).toBe(false);
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
    pointer('pointermove', { x: start.x, y: start.y + 85 });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    // The copy is under the pointer; the item sits where it would drop.
    expect(copy.style.translate).toBe('0px 85px');
    expect(a.style.getPropertyValue('--drag-y')).toBe('');
    expect(a.hasAttribute('data-dragging')).toBe(true);
    expect(instance.getState().order).toEqual(['b', 'c', 'a', 'd']);
    pointer('pointerup', { x: start.x, y: start.y + 85 });
    expect(copy.isConnected).toBe(false);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.keys).toEqual(['b', 'c', 'a', 'd']);
  });

  it('counts a group on the copy, and takes the copy away on Escape', () => {
    const { instance, items, changes } = mount({
      options: {
        hasPreview: () => true,
        group: (key) => (key === 'a' || key === 'b' ? ['a', 'b'] : [key]),
      },
    });
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    const copy = document.querySelector<HTMLElement>('[data-drag-preview]')!;
    expect(copy.getAttribute('data-drag-count')).toBe('2');
    expect(copy.style.getPropertyValue('--drag-count')).toBe('2');
    key(a, 'Escape');
    expect(copy.isConnected).toBe(false);
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    expect(changes).toHaveLength(0);
  });

  it('scrolls the list near its edge and moves the item on, with the copy at the pointer', async () => {
    const { instance, root, items } = mount({
      keys: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'],
      rootStyle:
        'display: flex; flex-direction: column; width: 120px; height: 120px; overflow: auto; position: relative',
      options: { hasPreview: () => true },
    });
    root.scrollTop = 0;
    const a = items.get('a')!;
    const start = centerOf(a);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    await frames(12);
    expect(root.scrollTop).toBeGreaterThan(40);
    expect(instance.getState().order.indexOf('a')).toBeGreaterThan(3);
    const copy = document.querySelector<HTMLElement>('[data-drag-preview]')!;
    expect(copy.style.translate).toBe(`0px ${bottom - start.y}px`);
    expect(a.style.getPropertyValue('--drag-y')).toBe('');
    pointer('pointerup', { x: start.x, y: bottom }, {}, a);
  });
});

describe('createReorder with a pointer', () => {
  it('drags an item with the mouse, following the pointer', async () => {
    const { instance, items, changes, shown } = mount();
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    expect(document.activeElement).toBe(a);
    pointer('pointermove', { x: start.x, y: start.y + 1 });
    expect(instance.api.isDragging('a')).toBe(false);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    expect(instance.api.isDragging('a')).toBe(true);
    expect(a.hasAttribute('data-dragging')).toBe(true);
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
    await nextTask();
    expect(shown()).toEqual(['b', 'a', 'c', 'd']);
    pointer('pointermove', { x: start.x, y: start.y + 85 });
    expect(instance.getState().order).toEqual(['b', 'c', 'a', 'd']);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    // The item sits at 80 px now, 85 px from where the press was.
    expect(a.style.getPropertyValue('--drag-y')).toBe('5px');
    expect(a.style.getPropertyValue('--drag-x')).toBe('0px');
    pointer('pointerup', { x: start.x, y: start.y + 85 });
    expect(changes).toHaveLength(1);
    expect(changes[0]!.keys).toEqual(['b', 'c', 'a', 'd']);
    expect(changes[0]!.change).toMatchObject({
      reason: 'drag',
      source: 'mouse',
    });
    expect(a.style.getPropertyValue('--drag-y')).toBe('');
    expect(a.hasAttribute('data-dragging')).toBe(false);
  });

  it('stops mid-drag without a word, leaving nothing picked up', () => {
    const { instance, items, messages, changes } = mount();
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
    instance.stop();
    expect(messages.map((message) => message.type)).toEqual(['grab', 'move']);
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    expect(a.style.getPropertyValue('--drag-y')).toBe('');
    expect(changes).toEqual([]);
  });

  it('lets go with Escape', () => {
    const { instance, items, changes } = mount();
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    expect(key(document.body, 'Escape').defaultPrevented).toBe(true);
    expect(instance.api.isDragging('a')).toBe(false);
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    pointer('pointerup', { x: start.x, y: start.y + 50 });
    expect(changes).toEqual([]);
  });

  it('keeps the keys that move focus, select or press from the items while it drags', () => {
    const pressed: string[] = [];
    const { instance, items } = mount({
      options: { grabKeys: () => ['Enter', 'm'] },
      handlers: (each) =>
        ({
          keydown: (event: KeyboardEvent) =>
            pressed.push(`${each}:${event.key}`),
        }) as DomHandlers,
    });
    const a = items.get('a')!;
    const c = items.get('c')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    expect(instance.api.isDragging('a')).toBe(true);
    for (const name of [
      'ArrowDown',
      'ArrowUp',
      'ArrowLeft',
      'ArrowRight',
      'Home',
      'End',
      'PageUp',
      'PageDown',
      'Enter',
      ' ',
      'm',
    ]) {
      expect(key(a, name).defaultPrevented).toBe(true);
    }
    expect(key(a, 'ArrowDown', { shiftKey: true }).defaultPrevented).toBe(true);
    // Focus elsewhere in the list doesn't move either.
    expect(key(c, 'ArrowDown').defaultPrevented).toBe(true);
    // Other keys reach them.
    expect(key(a, 'x').defaultPrevented).toBe(false);
    expect(pressed).toEqual(['a:x']);
    // The keys moved nothing: the pointer did.
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
    pointer('pointerup', { x: start.x, y: start.y + 50 });
    expect(key(a, 'ArrowDown').defaultPrevented).toBe(false);
    expect(pressed).toEqual(['a:x', 'a:ArrowDown']);
  });

  it('drops where the pointer is on screen in a reversed column', () => {
    const { instance, items } = mount({
      rootStyle: 'display: flex; flex-direction: column-reverse; width: 120px',
      options: { isReversed: () => true },
    });
    // At the bottom; b shows above it.
    const a = items.get('a')!;
    const b = items.get('b')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y - 10 });
    expect(instance.getState().order).toEqual(['a', 'b', 'c', 'd']);
    // Above b's middle: after b, which shows above it.
    const above = { x: start.x, y: centerOf(b).y - 5 };
    pointer('pointermove', above);
    expect(instance.getState().order).toEqual(['b', 'a', 'c', 'd']);
    pointer('pointerup', above);
  });

  it('reads the reading direction of a drag from the list, not from an item with its own', () => {
    const { instance, items } = mount({
      options: { axis: () => 'horizontal' },
      rootStyle: 'display: flex; width: 160px',
    });
    items.get('a')!.dir = 'rtl';
    const b = items.get('b')!;
    b.dir = 'rtl';
    const start = centerOf(b);
    const past = { x: centerOf(items.get('c')!).x + 5, y: start.y };
    pointer('pointerdown', start, {}, b);
    pointer('pointermove', { x: start.x + 4, y: start.y });
    pointer('pointermove', past);
    expect(instance.getState().order).toEqual(['a', 'c', 'b', 'd']);
    pointer('pointerup', past);
  });

  it('puts focus back on the item the renders moved, once it drops', async () => {
    const { items, changes } = mount();
    const a = items.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    expect(document.activeElement).toBe(a);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    await nextTask();
    pointer('pointerup', { x: start.x, y: start.y + 50 });
    await nextTask();
    expect(changes).toHaveLength(1);
    expect(document.activeElement).toBe(a);
  });

  it('ends the drag, with its copy and its scrolling, when the item goes', async () => {
    let order = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    const { instance, root, items, changes, messages, rerender } = mount({
      keys: order,
      rootStyle:
        'display: flex; flex-direction: column; width: 120px; height: 120px; overflow: auto; position: relative',
      options: { keys: () => order, hasPreview: () => true },
    });
    root.scrollTop = 0;
    const a = items.get('a')!;
    const start = centerOf(a);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    expect(document.querySelector('[data-drag-preview]')).not.toBeNull();
    order = order.filter((each) => each !== 'a');
    rerender();
    expect(instance.api.isDragging('a')).toBe(false);
    expect(document.querySelector('[data-drag-preview]')).toBeNull();
    const scrolled = root.scrollTop;
    await frames(4);
    expect(root.scrollTop).toBe(scrolled);
    pointer('pointermove', { x: start.x, y: bottom - 20 });
    pointer('pointerup', { x: start.x, y: bottom - 20 });
    expect(changes).toEqual([]);
    expect(messages.map((message) => message.type)).not.toContain('cancel');
  });

  it('ends an item press without pressing when a drag starts', () => {
    const { items, changes, presses } = mount({ hasPress: true });
    const a = items.get('a')!;
    const b = items.get('b')!;
    const click = (target: Element) =>
      target.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
      );
    // A press that doesn't move still presses.
    pointer('pointerdown', centerOf(b), {}, b);
    pointer('pointerup', centerOf(b), {}, b);
    click(b);
    expect(presses).toEqual(['b']);
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    pointer('pointerup', { x: start.x, y: start.y + 50 }, {}, a);
    click(a);
    expect(changes).toHaveLength(1);
    expect(presses).toEqual(['b']);
  });

  it('drags touch only from a handle, which gets touch-action', () => {
    const { instance, items, root } = mount({ hasHandles: true });
    const a = items.get('a')!;
    const handle = root.querySelector<HTMLElement>('#handle-a')!;
    expect(handle.style.touchAction).toBe('none');
    expect(a.style.touchAction).toBe('');
    const start = centerOf(a);
    pointer('pointerdown', start, { pointerType: 'touch' }, a);
    pointer(
      'pointermove',
      { x: start.x, y: start.y + 50 },
      {
        pointerType: 'touch',
      },
    );
    expect(instance.api.isDragging('a')).toBe(false);
    pointer(
      'pointerup',
      { x: start.x, y: start.y + 50 },
      {
        pointerType: 'touch',
      },
    );
    pointer('pointerdown', centerOf(handle), { pointerType: 'touch' }, handle);
    pointer(
      'pointermove',
      { x: start.x, y: start.y + 50 },
      {
        pointerType: 'touch',
      },
    );
    expect(instance.api.isDragging('a')).toBe(true);
    pointer(
      'pointerup',
      { x: start.x, y: start.y + 50 },
      {
        pointerType: 'touch',
      },
    );
  });

  it('keeps dragging the first finger’s item when a second touches another handle', () => {
    const { instance, items, root, changes } = mount({ hasHandles: true });
    const handleA = root.querySelector<HTMLElement>('#handle-a')!;
    const handleB = root.querySelector<HTMLElement>('#handle-b')!;
    const touch = (pointerId: number, isPrimary: boolean) => ({
      pointerId,
      pointerType: 'touch',
      isPrimary,
    });
    const start = centerOf(handleA);
    const end = { x: start.x, y: centerOf(items.get('c')!).y + 10 };
    pointer('pointerdown', start, touch(1, true), handleA);
    pointer('pointerdown', centerOf(handleB), touch(2, false), handleB);
    pointer('pointermove', { x: start.x, y: start.y + 5 }, touch(1, true));
    pointer('pointermove', end, touch(1, true));
    expect(instance.api.isDragging('a')).toBe(true);
    expect(instance.api.isDragging('b')).toBe(false);
    pointer('pointerup', end, touch(1, true));
    expect(changes).toHaveLength(1);
    expect(changes[0]!.keys.indexOf('a')).toBeGreaterThan(0);
  });

  it('leaves a press in a text field to it', () => {
    const { instance, items } = mount();
    const a = items.get('a')!;
    const input = document.createElement('input');
    a.append(input);
    const start = centerOf(input);
    const down = pointer('pointerdown', start, {}, input);
    expect(down.defaultPrevented).toBe(false);
    pointer('pointermove', { x: start.x, y: start.y + 50 });
    expect(instance.api.isDragging('a')).toBe(false);
    pointer('pointerup', { x: start.x, y: start.y + 50 });
  });
});

describe('createReorder actions', () => {
  it('moves an item at once with move()', () => {
    const { instance, changes, messages } = mount();
    expect(instance.api.move('d', 0)).toBe(true);
    expect(changes[0]).toMatchObject({
      keys: ['d', 'a', 'b', 'c'],
      change: { reason: 'action' },
    });
    expect(messages.at(-1)).toMatchObject({ type: 'drop', position: 1 });
    expect(instance.api.move('d', 0)).toBe(false);
    expect(instance.api.move('x', 0)).toBe(false);
  });

  it('grabs, moves and drops through the API', () => {
    const { instance, changes } = mount();
    expect(instance.api.grab('a')).toBe(true);
    expect(instance.api.grab('b')).toBe(false);
    instance.api.moveTo(2);
    expect(instance.getState().order).toEqual(['b', 'c', 'a', 'd']);
    instance.api.drop();
    expect(changes[0]!.keys).toEqual(['b', 'c', 'a', 'd']);
  });

  it('says each step in English by default', () => {
    expect(
      reorderMessage({
        type: 'grab',
        key: 'a',
        label: 'Milk',
        count: 1,
        position: 2,
        total: 5,
      }),
    ).toBe('Picked up Milk, position 2 of 5.');
    expect(
      reorderMessage({
        type: 'move',
        key: 'a',
        label: 'Milk',
        count: 3,
        position: 1,
        total: 5,
      }),
    ).toBe('3 items, position 1 of 5.');
    expect(
      reorderMessage({
        type: 'drop',
        key: 'a',
        label: 'Milk',
        count: 1,
        position: 4,
        total: 5,
      }),
    ).toBe('Dropped Milk at position 4 of 5.');
    expect(
      reorderMessage({
        type: 'cancel',
        key: 'a',
        label: 'Milk',
        count: 1,
        position: 2,
        total: 5,
      }),
    ).toBe('Moved Milk back to position 2 of 5.');
  });

  it('announces to screen readers', async () => {
    const { items } = mount({ options: { message: undefined } });
    const a = items.get('a')!;
    a.focus();
    key(a, 'Enter');
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        'Picked up Item A, position 1 of 4.',
      ),
    );
  });
});
