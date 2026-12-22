import { afterEach, describe, expect, it } from 'vitest';

import { createInstance, defineBehavior } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createMove, moveMessage } from './move';
import type { MoveDraft, MoveMessage, MoveOptions, MovePoint } from './move';
import type { DomHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

interface MountOptions {
  readonly positions?: Record<string, MovePoint>;
  readonly options?: Partial<MoveOptions>;
  readonly hasHandles?: boolean;
  /** Other handlers for each item, passed to `itemProps()`. */
  readonly handlers?: (key: string) => DomHandlers;
  /** The board's own style, in place of a plain 300 × 200 box. */
  readonly rootStyle?: string;
}

/** A board of 40 px cards placed at their positions. */
function mount({
  positions: start = { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } },
  options = {},
  hasHandles = false,
  handlers,
  rootStyle = 'position: relative; width: 300px; height: 200px',
}: MountOptions = {}) {
  let positions = { ...start };
  const changes: {
    positions: Readonly<Record<string, MovePoint>>;
    change: ChangeOptions;
  }[] = [];
  const messages: MoveMessage[] = [];
  const board = defineBehavior({
    name: 'board',
    parts: ['root'],
    itemParts: ['item', 'handle'],
    props: {},
    setup(ctx) {
      return createMove(ctx, {
        item: 'item',
        ...(hasHandles ? { handle: 'handle' } : {}),
        positions: () => positions,
        onMove: (next, change) => {
          changes.push({ positions: next, change });
          positions = { ...next };
        },
        message: (message) => {
          messages.push(message);
          return '';
        },
        ...options,
      });
    },
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
    connectItem: ({ api }, part, key) =>
      part === 'item'
        ? api.itemProps(key, handlers?.(key))
        : api.handleProps(key),
  });
  const host = document.createElement('uni-board');
  const root = document.createElement('div');
  root.setAttribute('style', rootStyle);
  const items = new Map<string, HTMLElement>();
  for (const [key, at] of Object.entries(start)) {
    const item = document.createElement('div');
    item.tabIndex = 0;
    item.textContent = `Card ${key.toUpperCase()}`;
    item.setAttribute(
      'style',
      `position: absolute; left: ${at.x}px; top: ${at.y}px; width: 40px; height: 40px`,
    );
    if (hasHandles) {
      const handle = document.createElement('span');
      handle.textContent = '⠿';
      item.append(handle);
    }
    root.append(item);
    items.set(key, item);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(board, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  for (const [key, item] of items) {
    binder.attachItem('item', key, item);
    const handle = item.querySelector('span');
    if (handle) binder.attachItem('handle', key, handle);
  }
  instance.start();
  binder.start();
  const stop = () => {
    binder.stop();
    instance.stop();
  };
  stops.push(stop);
  const restart = () => {
    instance.start();
    binder.start();
  };
  const offset = (key: string) => {
    const style = items.get(key)!.style;
    return [
      style.getPropertyValue('--move-x'),
      style.getPropertyValue('--move-y'),
    ];
  };
  return {
    instance,
    root,
    items,
    changes,
    messages,
    offset,
    stop,
    restart,
    positions: () => positions,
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

/** Presses `element`, then moves the pointer by each offset in turn. */
function dragBy(element: Element, ...offsets: [number, number][]) {
  const start = centerOf(element);
  pointer('pointerdown', start, {}, element);
  let last = start;
  for (const [x, y] of offsets) {
    last = { x: start.x + x, y: start.y + y };
    pointer('pointermove', last);
  }
  return {
    drop: () => pointer('pointerup', last, {}, element),
    escape: () => key(element, 'Escape'),
  };
}

describe('createMove with a pointer', () => {
  it('drags through a draft offset and asks for the positions once, on the grid', () => {
    const { items, changes, messages, offset, instance } = mount({
      options: { step: () => 10 },
    });
    const a = items.get('a')!;
    const drag = dragBy(a, [2, 1]);
    expect(a.hasAttribute('data-dragging')).toBe(false);
    pointer('pointermove', { x: centerOf(a).x + 23, y: centerOf(a).y + 17 });
    expect(a.hasAttribute('data-dragging')).toBe(true);
    expect(offset('a')).toEqual(['23px', '17px']);
    expect(offset('b')).toEqual(['', '']);
    expect((instance.api as { draft(): MoveDraft }).draft()).toMatchObject({
      keys: ['a'],
      dx: 23,
      dy: 17,
    });
    expect(changes).toHaveLength(0);
    drag.drop();
    expect(changes).toHaveLength(1);
    expect(changes[0]!.positions).toEqual({
      a: { x: 20, y: 20 },
      b: { x: 100, y: 0 },
    });
    expect(changes[0]!.change).toMatchObject({ reason: 'drag' });
    expect(a.hasAttribute('data-dragging')).toBe(false);
    expect(offset('a')).toEqual(['', '']);
    expect(messages).toEqual([
      { keys: ['a'], label: 'Card A', at: { x: 20, y: 20 } },
    ]);
  });

  it('puts the items back on Escape', () => {
    const { items, changes, offset } = mount();
    const drag = dragBy(items.get('a')!, [30, 30]);
    expect(offset('a')).toEqual(['30px', '30px']);
    drag.escape();
    expect(offset('a')).toEqual(['', '']);
    drag.drop();
    expect(changes).toHaveLength(0);
  });

  it('drags the group, and keeps it inside its bounds', () => {
    const { items, changes, offset } = mount({
      options: {
        group: () => ['a', 'b'],
        bounds: () => ({ minX: 0, minY: 0, maxX: 150, maxY: 100 }),
      },
    });
    const drag = dragBy(items.get('a')!, [80, -20]);
    // b can go 50 further right; neither can go up.
    expect(offset('a')).toEqual(['50px', '0px']);
    expect(offset('b')).toEqual(['50px', '0px']);
    drag.drop();
    expect(changes[0]!.positions).toEqual({
      a: { x: 50, y: 0 },
      b: { x: 150, y: 0 },
    });
  });

  it('leaves disabled items out of a group, and starts no drag on one', () => {
    const { items, changes, offset } = mount({
      options: { group: () => ['a', 'b'], isDisabled: (each) => each === 'b' },
    });
    dragBy(items.get('a')!, [20, 0]).drop();
    expect(changes[0]!.positions).toEqual({
      a: { x: 20, y: 0 },
      b: { x: 100, y: 0 },
    });
    const drag = dragBy(items.get('b')!, [20, 0]);
    expect(offset('b')).toEqual(['', '']);
    drag.drop();
    expect(changes).toHaveLength(1);
  });

  it('keeps up with the pointer on a zoomed canvas, and snaps with guides', () => {
    const guide = { x1: 50, y1: 0, x2: 50, y2: 200 };
    const { items, changes, instance } = mount({
      options: {
        scale: () => 2,
        snap: ({ dx, dy }) =>
          Math.abs(dx - 50) < 8 ? { dx: 50, dy, guides: [guide] } : { dx, dy },
      },
    });
    const drag = dragBy(items.get('a')!, [40, 20], [94, 20]);
    expect((instance.api as { draft(): MoveDraft }).draft()).toEqual({
      keys: ['a'],
      dx: 50,
      dy: 10,
      guides: [guide],
    });
    drag.drop();
    expect(changes[0]!.positions.a).toEqual({ x: 50, y: 10 });
  });

  it('tells onDraftChange about the start, each step and the end', () => {
    const drafts: (MoveDraft | null)[] = [];
    const { items } = mount({
      options: { onDraftChange: (draft) => drafts.push(draft) },
    });
    dragBy(items.get('a')!, [10, 0], [20, 0]).drop();
    expect(drafts.map((draft) => draft && draft.dx)).toEqual([0, 10, 20, null]);
  });

  it('drags by a handle, which takes touch-action in the item’s place', () => {
    const { items, changes } = mount({ hasHandles: true });
    const a = items.get('a')!;
    const handle = a.querySelector('span')!;
    expect(handle.style.touchAction).toBe('none');
    expect(a.style.touchAction).toBe('');
    dragBy(a, [30, 0]).drop();
    expect(changes).toHaveLength(0);
    dragBy(handle, [30, 0]).drop();
    expect(changes[0]!.positions.a).toEqual({ x: 30, y: 0 });
  });

  it('gives items touch-action unless they have their own, and drags with touch', () => {
    const { items, changes } = mount();
    const a = items.get('a')!;
    expect(a.style.touchAction).toBe('none');
    const start = centerOf(a);
    pointer('pointerdown', start, { pointerType: 'touch' }, a);
    pointer(
      'pointermove',
      { x: start.x, y: start.y + 30 },
      { pointerType: 'touch' },
    );
    pointer(
      'pointerup',
      { x: start.x, y: start.y + 30 },
      { pointerType: 'touch' },
      a,
    );
    expect(changes[0]!.positions.a).toEqual({ x: 0, y: 30 });
  });

  it('puts the items back when the instance stops mid-drag', () => {
    const { items, changes, offset, stop, restart, instance } = mount();
    const drag = dragBy(items.get('a')!, [30, 0]);
    stop();
    expect((instance.api as { draft(): MoveDraft | null }).draft()).toBe(null);
    drag.drop();
    expect(changes).toHaveLength(0);
    // Started again, as Vue's <KeepAlive> does, nothing is left of the drag.
    restart();
    expect(offset('a')).toEqual(['', '']);
    expect(items.get('a')!.hasAttribute('data-dragging')).toBe(false);
  });
});

const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) =>
      left ? requestAnimationFrame(() => step(left - 1)) : resolve();
    step(count);
  });

describe('createMove with two pointers', () => {
  const touch = (id: number, isPrimary: boolean) => ({
    pointerId: id,
    pointerType: 'touch',
    isPrimary,
  });

  it('keeps dragging the item the first finger holds when a second lands on another', () => {
    const { items, changes, offset } = mount();
    const a = items.get('a')!;
    const b = items.get('b')!;
    const start = centerOf(a);
    pointer('pointerdown', start, touch(1, true), a);
    pointer('pointerdown', centerOf(b), touch(2, false), b);
    pointer('pointermove', { x: start.x + 2, y: start.y }, touch(1, true));
    pointer('pointermove', { x: start.x + 30, y: start.y }, touch(1, true));
    expect(offset('a')).toEqual(['30px', '0px']);
    expect(offset('b')).toEqual(['', '']);
    pointer('pointerup', { x: start.x + 30, y: start.y }, touch(1, true), a);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.positions).toEqual({
      a: { x: 30, y: 0 },
      b: { x: 100, y: 0 },
    });
  });
});

describe('createMove near a scroller edge', () => {
  it('scrolls the board while the pointer holds near its edge, and keeps the card under it', async () => {
    const { root, items, offset, changes } = mount({
      positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 600 } },
      rootStyle:
        'position: relative; width: 300px; height: 120px; overflow: auto',
    });
    const a = items.get('a')!;
    const start = centerOf(a);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    await frames(8);
    const scrolled = root.scrollTop;
    expect(scrolled).toBeGreaterThan(20);
    // The card moved by the pointer's offset and by how far the board went.
    expect(offset('a')).toEqual(['0px', `${bottom - start.y + scrolled}px`]);
    pointer('pointerup', { x: start.x, y: bottom }, {}, a);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.positions.a).toEqual({
      x: 0,
      y: bottom - start.y + scrolled,
    });
  });

  it('scrolls for the item the pointer holds when its group’s first has no element', async () => {
    const { root, items, offset } = mount({
      positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 600 } },
      rootStyle:
        'position: relative; width: 300px; height: 120px; overflow: auto',
      // Selected first, but not on the board.
      options: { group: (key) => ['gone', key] },
    });
    root.scrollTop = 0;
    const a = items.get('a')!;
    const start = centerOf(a);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointerdown', start, {}, a);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    await frames(8);
    const scrolled = root.scrollTop;
    expect(scrolled).toBeGreaterThan(20);
    expect(offset('a')).toEqual(['0px', `${bottom - start.y + scrolled}px`]);
    pointer('pointerup', { x: start.x, y: bottom }, {}, a);
  });

  it('scrolls nothing with autoScroll: false', async () => {
    const { root, items } = mount({
      positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 600 } },
      rootStyle:
        'position: relative; width: 300px; height: 120px; overflow: auto',
      options: { autoScroll: false },
    });
    // Firefox gives a scroller made where another just was that one's
    // scroll.
    root.scrollTop = 0;
    const a = items.get('a')!;
    const start = centerOf(a);
    dragBy(a, [0, 10], [0, root.getBoundingClientRect().bottom - 4 - start.y]);
    await frames(5);
    expect(root.scrollTop).toBe(0);
  });
});

describe('createMove with the keyboard', () => {
  it('nudges with Alt and an arrow, a large step with Shift too', () => {
    const { items, changes, messages } = mount({
      options: { step: () => 5 },
    });
    const a = items.get('a')!;
    key(a, 'ArrowRight', { altKey: true });
    key(a, 'ArrowDown', { altKey: true, shiftKey: true });
    expect(changes.map((each) => each.positions.a)).toEqual([
      { x: 5, y: 0 },
      { x: 5, y: 50 },
    ]);
    expect(changes[0]!.change).toMatchObject({
      reason: 'step',
      source: 'keyboard',
    });
    expect(messages.at(-1)).toEqual({
      keys: ['a'],
      label: 'Card A',
      at: { x: 5, y: 50 },
    });
  });

  it('leaves plain arrows to the item’s other handlers, and text fields alone', () => {
    const seen: string[] = [];
    const { items, changes } = mount({
      handlers: () => ({ keydown: (event) => seen.push(event.key) }),
    });
    const a = items.get('a')!;
    expect(key(a, 'ArrowRight').defaultPrevented).toBe(false);
    key(a, 'ArrowLeft', { altKey: true });
    expect(seen).toEqual(['ArrowRight']);
    const field = document.createElement('input');
    a.append(field);
    expect(key(field, 'ArrowLeft', { altKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(changes).toHaveLength(1);
  });

  it('nudges a group inside its bounds, and says nothing when nothing moved', () => {
    const { items, changes, messages } = mount({
      options: {
        group: () => ['a', 'b'],
        bounds: () => ({ minX: 0, minY: 0, maxX: 200, maxY: 200 }),
      },
    });
    key(items.get('a')!, 'ArrowUp', { altKey: true });
    expect(changes).toHaveLength(0);
    key(items.get('a')!, 'ArrowRight', { altKey: true });
    expect(changes[0]!.positions).toEqual({
      a: { x: 1, y: 0 },
      b: { x: 101, y: 0 },
    });
    expect(messages.at(-1)).toMatchObject({ keys: ['a', 'b'] });
    expect(moveMessage(messages.at(-1)!)).toBe('2 items moved to 1, 0.');
  });

  it('nudges only the items of a group that have a position', () => {
    const { items, changes, positions, messages } = mount({
      // Still selected after it was deleted.
      options: { group: (key) => ['gone', key] },
    });
    key(items.get('a')!, 'ArrowRight', { altKey: true });
    expect(changes).toHaveLength(1);
    expect(positions()).toEqual({ a: { x: 1, y: 0 }, b: { x: 100, y: 0 } });
    expect(messages).toEqual([
      { keys: ['a'], label: 'Card A', at: { x: 1, y: 0 } },
    ]);
  });

  it('lands on whole units with a step of 0, as with none', () => {
    const { items, changes } = mount({ options: { step: () => 0 } });
    const a = items.get('a')!;
    dragBy(a, [23, 17]).drop();
    key(a, 'ArrowRight', { altKey: true });
    expect(changes.map((each) => each.positions.a)).toEqual([
      { x: 23, y: 17 },
      { x: 24, y: 17 },
    ]);
  });

  it('stops a group nudged into a bound as a whole, keeping its gaps', () => {
    const { items, changes, positions } = mount({
      options: {
        group: () => ['a', 'b'],
        bounds: () => ({ minX: 0, minY: 0, maxX: 150, maxY: 150 }),
      },
    });
    const a = items.get('a')!;
    for (let press = 0; press < 8; press++) {
      key(a, 'ArrowRight', { altKey: true, shiftKey: true });
    }
    expect(positions()).toEqual({ a: { x: 50, y: 0 }, b: { x: 150, y: 0 } });
    // Five nudges of ten moved it; the rest found it at the bound.
    expect(changes).toHaveLength(5);
  });
});

describe('createMove from code', () => {
  it('moves where asked, inside the bounds, with the reason action', () => {
    const { instance, changes, positions } = mount({
      options: {
        step: () => 10,
        bounds: () => ({ minX: 0, minY: 0, maxX: 120, maxY: 120 }),
      },
    });
    const api = instance.api as unknown as {
      moveTo(key: string, point: MovePoint): boolean;
      moveBy(keys: string[], dx: number, dy: number): boolean;
    };
    expect(api.moveTo('a', { x: 13, y: 7 })).toBe(true);
    expect(positions().a).toEqual({ x: 13, y: 7 });
    expect(changes[0]!.change).toMatchObject({ reason: 'action' });
    expect(api.moveBy(['a', 'b'], 50, 0)).toBe(true);
    expect(positions()).toEqual({ a: { x: 63, y: 7 }, b: { x: 120, y: 0 } });
    expect(api.moveBy(['b'], 10, 0)).toBe(false);
  });

  it('reports a cancelled change as not taken, and says nothing', () => {
    const { instance, messages } = mount({
      options: { onMove: (_positions, change) => change.cancel() },
    });
    const api = instance.api as unknown as {
      moveTo(key: string, point: MovePoint): boolean;
    };
    expect(api.moveTo('a', { x: 10, y: 10 })).toBe(false);
    expect(messages).toHaveLength(0);
  });
});
