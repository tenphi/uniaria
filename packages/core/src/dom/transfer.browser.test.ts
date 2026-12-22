import { afterEach, describe, expect, it } from 'vitest';

import { createInstance, defineBehavior, prop } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createTransfer, transferMessage } from './transfer';
import type {
  TransferLists,
  TransferMessage,
  TransferMove,
  TransferOptions,
} from './transfer';
import type { DomHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const nextTask = () => new Promise((resolve) => setTimeout(resolve));

interface MountOptions {
  readonly lists?: TransferLists;
  readonly options?: Partial<TransferOptions>;
  readonly axis?: 'vertical' | 'horizontal';
  /** Whether `onTransfer` cancels the change. */
  readonly isRefused?: boolean;
  /** Each column's own style, in place of a plain column or row. */
  readonly columnStyle?: string;
  /** Other handlers for each card, passed to `itemProps()`. */
  readonly handlers?: (key: string) => DomHandlers;
}

/**
 * A board of 100 px columns side by side (rows stacked with `horizontal`),
 * holding 40 px cards, that renders the transfer's lists the way a framework
 * does: after the flush, each card node moves into its column.
 */
function mount({
  lists: start = { todo: ['a', 'b'], doing: ['c'], done: [] },
  options = {},
  axis = 'vertical',
  isRefused = false,
  columnStyle,
  handlers,
}: MountOptions = {}) {
  let lists: TransferLists = start;
  const changes: {
    lists: TransferLists;
    change: ChangeOptions;
    move: TransferMove;
  }[] = [];
  const messages: TransferMessage[] = [];
  const board = defineBehavior({
    name: 'board',
    parts: ['root'],
    itemParts: ['column', 'card'],
    // Bumped when the lists change, as a framework passes new ones.
    props: { revision: prop(0) },
    setup(ctx) {
      return createTransfer(ctx, {
        item: 'card',
        list: 'column',
        lists: () => lists,
        onTransfer: (next, change, move) => {
          changes.push({ lists: next, change, move });
          if (isRefused) return change.cancel();
          lists = next;
        },
        axis: () => axis,
        message: (message) => {
          messages.push(message);
          return '';
        },
        ...options,
      });
    },
    expose: ({ api }) => ({ lists: api.lists() }),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, part, key) =>
      part === 'card'
        ? api.itemProps(key, handlers?.(key))
        : api.listProps(key),
  });
  const host = document.createElement('uni-board');
  const root = document.createElement('div');
  root.setAttribute(
    'style',
    `display: flex; flex-direction: ${axis === 'vertical' ? 'row' : 'column'}; gap: 20px`,
  );
  const columns = new Map<string, HTMLElement>();
  const cards = new Map<string, HTMLElement>();
  for (const [list, keys] of Object.entries(start)) {
    const column = document.createElement('div');
    column.id = `column-${list}`;
    column.setAttribute(
      'style',
      columnStyle ??
        (axis === 'vertical'
          ? 'display: flex; flex-direction: column; width: 100px; min-height: 200px'
          : 'display: flex; flex-direction: row; height: 60px; min-width: 300px'),
    );
    for (const key of keys) {
      const card = document.createElement('div');
      card.id = `card-${key}`;
      card.tabIndex = 0;
      card.textContent = `Card ${key.toUpperCase()}`;
      card.setAttribute('style', 'width: 40px; height: 40px; flex: none');
      column.append(card);
      cards.set(key, card);
    }
    root.append(column);
    columns.set(list, column);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(board, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  for (const [list, column] of columns)
    binder.attachItem('column', list, column);
  for (const [key, card] of cards) binder.attachItem('card', key, card);
  const render = () => {
    for (const [list, keys] of Object.entries(instance.getState().lists)) {
      const column = columns.get(list)!;
      keys.forEach((key, index) => {
        const card = cards.get(key)!;
        if (column.children[index] !== card) {
          column.insertBefore(card, column.children[index] ?? null);
        }
      });
    }
  };
  const unsubscribe = instance.subscribe(() => queueMicrotask(render));
  instance.start();
  binder.start();
  stops.push(() => {
    unsubscribe();
    binder.stop();
    instance.stop();
  });
  const shown = () =>
    Object.fromEntries(
      [...columns].map(([list, column]) => [
        list,
        [...column.children].map((node) => node.id.slice(5)),
      ]),
    );
  let revision = 0;
  const rerender = () => {
    instance.setProps({ revision: ++revision });
    instance.sync();
  };
  return {
    instance,
    root,
    columns,
    cards,
    changes,
    messages,
    shown,
    rerender,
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
    pointerId: 9,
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

describe('createTransfer with the keyboard', () => {
  it('moves an item along its list and across to the next, and drops it once', async () => {
    const { instance, cards, changes, messages, shown, columns } = mount();
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    expect(instance.api.isMoving('a')).toBe(true);
    expect(a.hasAttribute('data-moving')).toBe(true);
    expect(columns.get('todo')!.hasAttribute('data-drop-target')).toBe(true);
    key(a, 'ArrowDown');
    expect(instance.getState().lists.todo).toEqual(['b', 'a']);
    key(a, 'ArrowRight');
    expect(instance.getState().lists).toEqual({
      todo: ['b'],
      doing: ['c', 'a'],
      done: [],
    });
    expect(columns.get('doing')!.hasAttribute('data-drop-target')).toBe(true);
    expect(columns.get('todo')!.hasAttribute('data-drop-target')).toBe(false);
    await nextTask();
    expect(shown().doing).toEqual(['c', 'a']);
    // Moving the node dropped focus; it is back on the card.
    expect(document.activeElement).toBe(a);
    key(a, 'Enter');
    expect(changes).toHaveLength(1);
    expect(changes[0]!.lists).toEqual({
      todo: ['b'],
      doing: ['c', 'a'],
      done: [],
    });
    expect(changes[0]!.change).toMatchObject({
      reason: 'drag',
      source: 'keyboard',
    });
    expect(changes[0]!.move).toEqual({
      key: 'a',
      from: 'todo',
      to: 'doing',
      index: 1,
      moved: [{ key: 'a', from: 'todo' }],
    });
    expect(a.hasAttribute('data-moving')).toBe(false);
    expect(columns.get('doing')!.hasAttribute('data-drop-target')).toBe(false);
    expect(messages.map((message) => transferMessage(message))).toEqual([
      'Picked up Card A, todo, position 1 of 2.',
      'Card A, todo, position 2 of 2.',
      'Card A, doing, position 2 of 2.',
      'Dropped Card A in doing, position 2 of 2.',
    ]);
  });

  it('goes to the ends with Home and End, and puts the item back on Escape', () => {
    const { instance, cards, changes, messages } = mount({
      lists: { todo: ['a', 'b', 'c'], done: [] },
    });
    const a = cards.get('a')!;
    a.focus();
    key(a, ' ');
    key(a, 'End');
    expect(instance.getState().lists.todo).toEqual(['b', 'c', 'a']);
    key(a, 'Home');
    expect(instance.getState().lists.todo).toEqual(['a', 'b', 'c']);
    key(a, 'ArrowRight');
    expect(instance.getState().lists.done).toEqual(['a']);
    key(a, 'Escape');
    expect(instance.getState().lists).toEqual({
      todo: ['a', 'b', 'c'],
      done: [],
    });
    expect(changes).toHaveLength(0);
    expect(messages.at(-1)).toMatchObject({ type: 'cancel', list: 'todo' });
  });

  it('skips a list that refuses the item', () => {
    const { instance, cards } = mount({
      options: { accepts: (_key, list) => list !== 'doing' },
    });
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowRight');
    expect(instance.getState().lists).toEqual({
      todo: ['b'],
      doing: ['c'],
      done: ['a'],
    });
    // Nothing takes it further right: it stays.
    key(a, 'ArrowRight');
    expect(instance.getState().lists.done).toEqual(['a']);
    // Back left past "doing", at the same place: first.
    key(a, 'ArrowLeft');
    expect(instance.getState().lists.todo).toEqual(['a', 'b']);
  });

  it('moves a group as one block, gathered where the item is', () => {
    const { instance, cards, changes } = mount({
      lists: { todo: ['a', 'x', 'b'], doing: ['c'], done: [] },
      options: { group: (each) => (each === 'a' ? ['a', 'b'] : [each]) },
    });
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    expect(instance.getState().lists.todo).toEqual(['a', 'b', 'x']);
    key(a, 'ArrowRight');
    expect(instance.getState().lists).toEqual({
      todo: ['x'],
      doing: ['a', 'b', 'c'],
      done: [],
    });
    key(a, 'Enter');
    expect(changes[0]!.move.moved).toEqual([
      { key: 'a', from: 'todo' },
      { key: 'b', from: 'todo' },
    ]);
  });

  it('puts the item back when Tab moves focus on', () => {
    const { instance, cards, changes } = mount();
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowRight');
    key(a, 'Tab');
    expect(instance.api.isMoving('a')).toBe(false);
    expect(instance.getState().lists.todo).toEqual(['a', 'b']);
    expect(changes).toHaveLength(0);
  });

  it('runs lists of items left to right, stacked, with axis horizontal', () => {
    const { instance, cards } = mount({ axis: 'horizontal' });
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowRight');
    expect(instance.getState().lists.todo).toEqual(['b', 'a']);
    key(a, 'ArrowDown');
    expect(instance.getState().lists.doing).toEqual(['c', 'a']);
    key(a, 'ArrowUp');
    expect(instance.getState().lists.todo).toEqual(['b', 'a']);
  });

  it('reads the reading direction from the list, not from an item with its own', () => {
    const { instance, cards, columns } = mount();
    const a = cards.get('a')!;
    a.dir = 'rtl';
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowRight');
    expect(instance.getState().lists).toEqual({
      todo: ['b'],
      doing: ['a', 'c'],
      done: [],
    });
    key(a, 'Escape');
    // A list right to left swaps Left and Right, whatever its item says.
    a.dir = 'ltr';
    columns.get('todo')!.dir = 'rtl';
    key(a, 'Enter');
    key(a, 'ArrowLeft');
    expect(instance.getState().lists.doing).toEqual(['a', 'c']);
    key(a, 'Escape');
  });

  it('follows the screen along lists laid out in reverse, with isReversed', () => {
    const { instance, cards } = mount({
      columnStyle:
        'display: flex; flex-direction: column-reverse; width: 100px; min-height: 200px',
      options: { isReversed: () => true },
    });
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    // Up shows it higher: a later place.
    key(a, 'ArrowUp');
    expect(instance.getState().lists.todo).toEqual(['b', 'a']);
    key(a, 'ArrowDown');
    expect(instance.getState().lists.todo).toEqual(['a', 'b']);
    // Across, it still goes to the next list.
    key(a, 'ArrowRight');
    expect(instance.getState().lists.doing).toEqual(['a', 'c']);
    key(a, 'Escape');
  });

  it('says a cancelled drop put the item back', () => {
    const { instance, cards, changes, messages } = mount({ isRefused: true });
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowRight');
    key(a, 'Enter');
    expect(changes).toHaveLength(1);
    expect(instance.getState().lists.todo).toEqual(['a', 'b']);
    expect(messages.at(-1)).toMatchObject({ type: 'cancel', list: 'todo' });
  });
});

describe('createTransfer with a pointer', () => {
  it('drags a copy into another list, the item showing where it drops', async () => {
    const { instance, cards, columns, changes } = mount();
    const a = cards.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    expect(document.activeElement).toBe(a);
    const done = columns.get('done')!.getBoundingClientRect();
    const target = { x: done.left + 20, y: done.top + 10 };
    pointer('pointermove', { x: start.x + 10, y: start.y });
    const copy = document.querySelector<HTMLElement>('[data-drag-preview]')!;
    expect(copy.textContent).toBe('Card A');
    expect(copy.hasAttribute('data-dragging')).toBe(false);
    pointer('pointermove', target);
    expect(instance.getState().lists).toEqual({
      todo: ['b'],
      doing: ['c'],
      done: ['a'],
    });
    expect(instance.api.isDragging('a')).toBe(true);
    expect(columns.get('done')!.hasAttribute('data-drop-target')).toBe(true);
    expect(copy.style.translate).toBe(
      `${target.x - start.x}px ${target.y - start.y}px`,
    );
    await nextTask();
    pointer('pointerup', target);
    expect(copy.isConnected).toBe(false);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.change).toMatchObject({
      reason: 'drag',
      source: 'mouse',
    });
    expect(changes[0]!.move).toMatchObject({
      from: 'todo',
      to: 'done',
      index: 0,
    });
    await nextTask();
    // Focus followed the card into its new list.
    expect(document.activeElement).toBe(a);
  });

  it('keeps dragging the first pen’s item when a second presses another', () => {
    const { instance, cards, columns, changes } = mount();
    const a = cards.get('a')!;
    const c = cards.get('c')!;
    const pen = (pointerId: number, isPrimary: boolean) => ({
      pointerId,
      pointerType: 'pen',
      isPrimary,
    });
    const start = centerOf(a);
    const done = columns.get('done')!.getBoundingClientRect();
    const target = { x: done.left + 20, y: done.top + 10 };
    pointer('pointerdown', start, pen(1, true), a);
    pointer('pointerdown', centerOf(c), pen(2, false), c);
    pointer('pointermove', { x: start.x + 10, y: start.y }, pen(1, true));
    pointer('pointermove', target, pen(1, true));
    expect(instance.api.isDragging('a')).toBe(true);
    expect(instance.api.isDragging('c')).toBe(false);
    pointer('pointerup', target, pen(1, true));
    expect(changes).toHaveLength(1);
    expect(changes[0]!.move).toMatchObject({ key: 'a', to: 'done' });
  });

  it('places the item among a list’s items by the pointer, and puts it back on Escape', () => {
    const { instance, cards, changes } = mount({
      lists: { todo: ['a'], doing: ['c', 'd', 'e'], done: [] },
    });
    const a = cards.get('a')!;
    const d = cards.get('d')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    const below = centerOf(d);
    pointer('pointermove', { x: start.x + 10, y: start.y });
    pointer('pointermove', { x: below.x, y: below.y + 5 });
    expect(instance.getState().lists.doing).toEqual(['c', 'd', 'a', 'e']);
    key(a, 'Escape');
    expect(document.querySelector('[data-drag-preview]')).toBeNull();
    expect(instance.getState().lists).toEqual({
      todo: ['a'],
      doing: ['c', 'd', 'e'],
      done: [],
    });
    expect(changes).toHaveLength(0);
  });

  it('stops mid-drag without a word, leaving nothing picked up', () => {
    const { instance, cards, columns, changes, messages } = mount();
    const a = cards.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    const done = columns.get('done')!.getBoundingClientRect();
    pointer('pointermove', { x: start.x + 10, y: start.y });
    pointer('pointermove', { x: done.left + 20, y: done.top + 10 });
    expect(instance.getState().lists.done).toEqual(['a']);
    instance.stop();
    expect(messages.map((message) => message.type)).toEqual(['grab', 'move']);
    expect(document.querySelector('[data-drag-preview]')).toBeNull();
    expect(instance.getState().lists).toEqual({
      todo: ['a', 'b'],
      doing: ['c'],
      done: [],
    });
    expect(changes).toEqual([]);
  });

  it('places the item by the screen in lists laid out in reverse', () => {
    const { instance, cards } = mount({
      lists: { todo: ['a'], doing: ['c', 'd', 'e'], done: [] },
      columnStyle:
        'display: flex; flex-direction: column-reverse; width: 100px; min-height: 200px',
      options: { isReversed: () => true },
    });
    const a = cards.get('a')!;
    const d = cards.get('d')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x + 10, y: start.y });
    // Above d's middle: after d, which shows above it.
    const above = { x: centerOf(d).x, y: centerOf(d).y - 5 };
    pointer('pointermove', above);
    expect(instance.getState().lists.doing).toEqual(['c', 'd', 'a', 'e']);
    pointer('pointerup', above);
  });

  it('keeps the keys that move focus, select or press from the cards while it drags', () => {
    const pressed: string[] = [];
    const { instance, cards, columns } = mount({
      handlers: (each) =>
        ({
          keydown: (event: KeyboardEvent) =>
            pressed.push(`${each}:${event.key}`),
        }) as DomHandlers,
    });
    const a = cards.get('a')!;
    const start = centerOf(a);
    const done = columns.get('done')!.getBoundingClientRect();
    const target = { x: done.left + 20, y: done.top + 10 };
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x + 10, y: start.y });
    pointer('pointermove', target);
    for (const name of ['ArrowLeft', 'ArrowDown', 'Home', 'PageDown', ' ']) {
      expect(key(a, name).defaultPrevented).toBe(true);
    }
    expect(key(a, 'x').defaultPrevented).toBe(false);
    expect(pressed).toEqual(['a:x']);
    expect(instance.getState().lists.done).toEqual(['a']);
    pointer('pointerup', target);
  });

  it('takes the nearest list when the pointer is between them', () => {
    const { instance, cards, columns } = mount();
    const a = cards.get('a')!;
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    const doing = columns.get('doing')!.getBoundingClientRect();
    pointer('pointermove', { x: start.x + 10, y: start.y });
    // In the gap, nearer to "doing".
    pointer('pointermove', { x: doing.left - 4, y: doing.top + 60 });
    expect(instance.getState().lists.doing).toEqual(['c', 'a']);
    pointer('pointerup', { x: doing.left - 4, y: doing.top + 60 });
  });
});

describe('createTransfer from code and over changes', () => {
  it('moves an item at once with move()', () => {
    const { instance, changes, messages } = mount();
    expect(instance.api.move('b', 'done', 0)).toBe(true);
    expect(changes[0]!.lists).toEqual({
      todo: ['a'],
      doing: ['c'],
      done: ['b'],
    });
    expect(changes[0]!.change).toMatchObject({ reason: 'action' });
    expect(messages.at(-1)).toMatchObject({ type: 'drop', list: 'done' });
    expect(instance.api.move('b', 'done', 0)).toBe(false);
    expect(instance.api.move('missing', 'done', 0)).toBe(false);
  });

  it('keeps focus on a button in the item that moves it with move()', async () => {
    const { instance, cards, shown, rerender } = mount();
    const button = document.createElement('button');
    cards.get('a')!.append(button);
    button.addEventListener('click', () => {
      instance.api.move('a', 'done', 0);
      // The owner renders the new lists.
      rerender();
    });
    button.focus();
    button.click();
    await nextTask();
    expect(shown().done).toEqual(['a']);
    expect(document.activeElement).toBe(button);
  });

  it('keeps the moving item’s place as other items change, and ends when it goes', () => {
    let lists: TransferLists = {
      todo: ['a', 'b'],
      doing: ['c', 'd'],
      done: [],
    };
    const { instance, cards, rerender } = mount({
      lists,
      options: { lists: () => lists },
    });
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    // Across, at the same place: second.
    key(a, 'ArrowRight');
    expect(instance.getState().lists.doing).toEqual(['c', 'a', 'd']);
    lists = { todo: ['a', 'b'], doing: ['d'], done: [] };
    rerender();
    expect(instance.getState().lists.doing).toEqual(['a', 'd']);
    lists = { todo: ['b'], doing: ['d'], done: [] };
    rerender();
    expect(instance.api.isMoving('a')).toBe(false);
  });

  it('keeps a moved item after the same item when one comes in before it', () => {
    let lists: TransferLists = { todo: ['a', 'b', 'c'], doing: [], done: [] };
    const { instance, cards, rerender } = mount({
      lists: { todo: ['x', 'a', 'b', 'c'], doing: [], done: [] },
      options: { lists: () => lists },
    });
    const a = cards.get('a')!;
    a.focus();
    key(a, 'Enter');
    key(a, 'ArrowDown');
    expect(instance.getState().lists.todo).toEqual(['b', 'a', 'c']);
    lists = { todo: ['x', 'a', 'b', 'c'], doing: [], done: [] };
    rerender();
    // Still after b, where it was moved to.
    expect(instance.getState().lists.todo).toEqual(['x', 'b', 'a', 'c']);
  });

  it('ends the drag and takes its copy away when the item goes', () => {
    let lists: TransferLists = { todo: ['a', 'b'], doing: ['c'], done: [] };
    const { instance, cards, columns, changes, messages, rerender } = mount({
      lists,
      options: { lists: () => lists },
    });
    const a = cards.get('a')!;
    const start = centerOf(a);
    const done = columns.get('done')!.getBoundingClientRect();
    const target = { x: done.left + 20, y: done.top + 10 };
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x + 10, y: start.y });
    pointer('pointermove', target);
    expect(document.querySelector('[data-drag-preview]')).not.toBeNull();
    lists = { todo: ['b'], doing: ['c'], done: [] };
    rerender();
    expect(instance.api.isDragging('a')).toBe(false);
    expect(document.querySelector('[data-drag-preview]')).toBeNull();
    pointer('pointerup', target);
    expect(changes).toEqual([]);
    expect(messages.map((message) => message.type)).not.toContain('cancel');
  });

  it('ends the drag and takes its copy away when the list it moved to goes', () => {
    let lists: TransferLists = { todo: ['a', 'b'], doing: ['c'], done: [] };
    const { instance, cards, columns, changes, rerender } = mount({
      lists,
      options: { lists: () => lists },
    });
    const a = cards.get('a')!;
    const start = centerOf(a);
    const done = columns.get('done')!.getBoundingClientRect();
    const target = { x: done.left + 20, y: done.top + 10 };
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x + 10, y: start.y });
    pointer('pointermove', target);
    expect(instance.getState().lists.done).toEqual(['a']);
    lists = { todo: ['a', 'b'], doing: ['c'] };
    rerender();
    expect(instance.api.isDragging('a')).toBe(false);
    expect(document.querySelector('[data-drag-preview]')).toBeNull();
    pointer('pointerup', target);
    expect(changes).toEqual([]);
  });
});
