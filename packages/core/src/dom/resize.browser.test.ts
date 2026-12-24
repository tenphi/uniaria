import { afterEach, describe, expect, it } from 'vitest';

import { createInstance, defineBehavior } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createItemPress } from './press';
import { createResize } from './resize';
import type {
  Resize,
  ResizeBox,
  ResizeDraft,
  ResizeHandle,
  ResizeMessage,
  ResizeOptions,
} from './resize';
import type { DomHandlers } from './types';
import { mergeHandlers } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const BOUNDS = { left: 0, top: 0, right: 400, bottom: 300 };

/** Where each handle sits on its box, 10 px square. */
const PLACES: Readonly<Record<ResizeHandle, string>> = {
  n: 'left: calc(50% - 5px); top: -5px',
  s: 'left: calc(50% - 5px); bottom: -5px',
  e: 'top: calc(50% - 5px); right: -5px',
  w: 'top: calc(50% - 5px); left: -5px',
  ne: 'top: -5px; right: -5px',
  nw: 'top: -5px; left: -5px',
  se: 'bottom: -5px; right: -5px',
  sw: 'bottom: -5px; left: -5px',
  move: 'top: -20px; left: calc(50% - 5px)',
};

interface MountOptions {
  readonly boxes?: Record<string, ResizeBox>;
  readonly handles?: readonly ResizeHandle[];
  readonly options?: Partial<ResizeOptions>;
  /** Other handlers for each box, passed to `itemProps()`. */
  readonly handlers?: (key: string) => DomHandlers;
  /** The frame's own style, in place of a plain 400 × 300 box. */
  readonly rootStyle?: string;
  /** Boxes pressed with `createItemPress`, as in a list that selects. */
  readonly hasPress?: boolean;
  /**
   * The frame's `pointerdown` calls `draw()` for every press, as the docs
   * say, rather than only for one on the frame itself.
   */
  readonly drawsOnEveryPress?: boolean;
}

/** A frame of boxes placed by their custom properties, with handles. */
function mount({
  boxes: start = {
    a: { x: 20, y: 20, width: 100, height: 60 },
    b: { x: 200, y: 150, width: 80, height: 80 },
  },
  handles = ['n', 'e', 's', 'w', 'se', 'nw'],
  options = {},
  handlers,
  rootStyle = 'position: relative; width: 400px; height: 300px',
  hasPress = false,
  drawsOnEveryPress = false,
}: MountOptions = {}) {
  const presses: string[] = [];
  const changes: {
    boxes: Readonly<Record<string, ResizeBox>>;
    change: ChangeOptions;
  }[] = [];
  const messages: ResizeMessage[] = [];
  const keyOf = (key: string, handle: ResizeHandle) =>
    options.handleKey?.(key, handle) ?? `${key}:${handle}`;
  const handleOf = new Map<string, [string, ResizeHandle]>();
  for (const key of Object.keys(start)) {
    for (const handle of handles)
      handleOf.set(keyOf(key, handle), [key, handle]);
  }
  const root = document.createElement('div');
  const frame = defineBehavior({
    name: 'frame',
    parts: ['root'],
    itemParts: ['box', 'handle'],
    props: {},
    setup(ctx) {
      const boxes = ctx.state<Readonly<Record<string, ResizeBox>>>({
        ...start,
      });
      const resize = createResize(ctx, {
        item: 'box',
        handle: 'handle',
        boxes: () => boxes.get(),
        onResize: (next, change) => {
          changes.push({ boxes: next, change });
          boxes.set({ ...next });
        },
        message: (message) => {
          messages.push(message);
          return '';
        },
        ...options,
      });
      const press = hasPress
        ? createItemPress(ctx, {
            part: 'box',
            onPress: (each) => presses.push(each),
          })
        : null;
      return {
        resize,
        press,
        setBoxes: (next: Record<string, ResizeBox>) => boxes.set(next),
      };
    },
    expose: () => ({}),
    connect: ({ api }) => ({
      root: {
        attrs: {},
        on: {
          // A press on empty space draws a box.
          pointerdown: (event: PointerEvent) => {
            if (!drawsOnEveryPress && event.target !== root) return;
            const area = root.getBoundingClientRect();
            api.resize.draw(
              event,
              'drawn',
              { x: event.clientX - area.left, y: event.clientY - area.top },
              root,
            );
          },
        },
      },
    }),
    connectItem: ({ api }, part, key) => {
      if (part === 'box') {
        return api.resize.itemProps(
          key,
          mergeHandlers(api.press?.handlers ?? {}, handlers?.(key) ?? {}),
        );
      }
      const [box, handle] = handleOf.get(key)!;
      return api.resize.handleProps(box, handle);
    },
  });
  const host = document.createElement('uni-frame');
  root.setAttribute('style', rootStyle);
  const elements = new Map<string, HTMLElement>();
  const handleElements = new Map<string, HTMLElement>();
  for (const [key] of Object.entries(start)) {
    const box = document.createElement('div');
    box.tabIndex = 0;
    box.textContent = `Box ${key.toUpperCase()}`;
    box.setAttribute(
      'style',
      'position: absolute; left: var(--resize-x); top: var(--resize-y); width: var(--resize-width); height: var(--resize-height)',
    );
    for (const handle of handles) {
      const node = document.createElement('div');
      node.setAttribute('aria-label', `Resize ${handle}`);
      node.setAttribute(
        'style',
        `position: absolute; width: 10px; height: 10px; ${PLACES[handle]}`,
      );
      box.append(node);
      handleElements.set(keyOf(key, handle), node);
    }
    root.append(box);
    elements.set(key, box);
  }
  host.append(root);
  document.body.append(host);
  const instance = createInstance(frame, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  for (const [key, box] of elements) binder.attachItem('box', key, box);
  for (const [key, node] of handleElements) {
    binder.attachItem('handle', key, node);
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
  const api = instance.api as unknown as {
    resize: Resize;
    setBoxes(next: Record<string, ResizeBox>): void;
  };
  /** A box's placement, as the binder wrote it. */
  const placed = (key: string) => {
    const style = elements.get(key)!.style;
    return ['x', 'y', 'width', 'height'].map((side) =>
      style.getPropertyValue(`--resize-${side}`),
    );
  };
  return {
    api,
    root,
    box: (key: string) => elements.get(key)!,
    handle: (key: string, handle: ResizeHandle) =>
      handleElements.get(keyOf(key, handle))!,
    changes,
    messages,
    presses,
    placed,
    stop,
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

/** Presses `element`, then moves the pointer by each offset in turn. */
function dragBy(
  element: Element,
  offsets: [number, number][],
  init: PointerEventInit = {},
) {
  const start = centerOf(element);
  pointer('pointerdown', start, {}, element);
  let last = start;
  for (const [x, y] of offsets) {
    last = { x: start.x + x, y: start.y + y };
    pointer('pointermove', last, init);
  }
  return {
    drop: () => pointer('pointerup', last, init, element),
    escape: () => key(element, 'Escape'),
  };
}

const sliderOf = (node: Element) =>
  Object.fromEntries(
    [
      'role',
      'tabindex',
      'aria-roledescription',
      'aria-orientation',
      'aria-valuenow',
      'aria-valuemin',
      'aria-valuemax',
      'aria-valuetext',
      'data-handle',
    ].map((name) => [name, node.getAttribute(name)]),
  );

describe('createResize placement and handles', () => {
  it('places each box by its custom properties, and makes edge and corner handles sliders', () => {
    const { box, handle, placed } = mount({
      options: { bounds: () => BOUNDS, min: () => ({ width: 40, height: 30 }) },
    });
    expect(placed('a')).toEqual(['20px', '20px', '100px', '60px']);
    const rect = box('a').getBoundingClientRect();
    expect([rect.width, rect.height]).toEqual([100, 60]);
    expect(sliderOf(handle('a', 'e'))).toEqual({
      role: 'slider',
      tabindex: '0',
      'aria-roledescription': 'resize handle',
      'aria-orientation': 'horizontal',
      'aria-valuenow': '100',
      'aria-valuemin': '40',
      'aria-valuemax': '380',
      'aria-valuetext': '100 by 60',
      'data-handle': 'e',
    });
    expect(sliderOf(handle('a', 'n'))).toMatchObject({
      'aria-orientation': 'vertical',
      'aria-valuenow': '60',
      'aria-valuemin': '30',
      // The top edge can go up 20 px.
      'aria-valuemax': '80',
    });
    // Not as they move, for VoiceOver's "more" (#530): the bottom edge doesn't
    // say it is vertical, and the left one does.
    expect(sliderOf(handle('a', 's'))).toMatchObject({
      'aria-orientation': null,
      'aria-valuenow': '60',
    });
    expect(sliderOf(handle('a', 'w'))).toMatchObject({
      'aria-orientation': 'vertical',
      'aria-valuenow': '100',
    });
    // A corner has no orientation; its value is the width.
    expect(sliderOf(handle('a', 'se'))).toMatchObject({
      'aria-orientation': null,
      'aria-valuenow': '100',
      'aria-valuemax': '380',
    });
  });

  it('leaves the largest value out without a limit, and takes the value text and role description given', () => {
    const { handle } = mount({
      options: {
        valueText: (each) => `${each.width} × ${each.height} px`,
        roleDescription: () => 'poignée',
      },
    });
    expect(sliderOf(handle('a', 'e'))).toMatchObject({
      'aria-roledescription': 'poignée',
      'aria-valuemin': '1',
      'aria-valuemax': null,
      'aria-valuetext': '100 × 60 px',
    });
  });

  it('gives a move handle no slider, and finds handles by the keys handleKey makes', () => {
    const { handle, changes } = mount({
      handles: ['move', 'e'],
      options: { handleKey: (key, each) => `${key}-${each}` },
    });
    expect(sliderOf(handle('a', 'move'))).toMatchObject({
      role: null,
      tabindex: null,
      'data-handle': 'move',
    });
    key(handle('a', 'e'), 'ArrowRight');
    expect(changes[0]!.boxes.a!.width).toBe(101);
    // The handle shows the new value, so its key was the one invalidated.
    expect(handle('a', 'e').getAttribute('aria-valuenow')).toBe('101');
  });
});

describe('createResize with a pointer', () => {
  it('drags a handle through a draft and asks for the boxes once, on the grid', () => {
    const { api, box, handle, placed, changes, messages } = mount({
      options: { step: () => 10 },
    });
    const a = box('a');
    const se = handle('a', 'se');
    const start = centerOf(se);
    const drag = dragBy(se, [[2, 1]]);
    expect(a.hasAttribute('data-dragging')).toBe(false);
    pointer('pointermove', { x: start.x + 33, y: start.y + 27 });
    expect(a.getAttribute('data-dragging')).toBe('se');
    expect(se.hasAttribute('data-dragging')).toBe(true);
    expect(placed('a')).toEqual(['20px', '20px', '133px', '87px']);
    expect(api.resize.draft()).toMatchObject({
      key: 'a',
      handle: 'se',
      box: { x: 20, y: 20, width: 133, height: 87 },
    });
    expect(api.resize.box('a')).toEqual({
      x: 20,
      y: 20,
      width: 133,
      height: 87,
    });
    // The slider keeps the committed value until the drop.
    expect(se.getAttribute('aria-valuenow')).toBe('100');
    expect(changes).toHaveLength(0);
    drag.drop();
    // The right and bottom edges land on the 10 px grid.
    expect(changes).toEqual([
      {
        boxes: {
          a: { x: 20, y: 20, width: 130, height: 90 },
          b: { x: 200, y: 150, width: 80, height: 80 },
        },
        change: expect.objectContaining({ reason: 'drag' }),
      },
    ]);
    expect(placed('a')).toEqual(['20px', '20px', '130px', '90px']);
    expect(a.hasAttribute('data-dragging')).toBe(false);
    expect(se.hasAttribute('data-dragging')).toBe(false);
    expect(se.getAttribute('aria-valuenow')).toBe('130');
    expect(se.getAttribute('aria-valuetext')).toBe('130 by 90');
    // The focused slider speaks the new size.
    expect(se.ownerDocument.activeElement).toBe(se);
    expect(messages).toEqual([]);
  });

  it('keeps the anchored edges when a top-left handle drags', () => {
    const { handle, changes } = mount();
    dragBy(handle('a', 'nw'), [[-15, 10]]).drop();
    expect(changes[0]!.boxes.a).toEqual({
      x: 5,
      y: 30,
      width: 115,
      height: 50,
    });
  });

  it('puts the box back on Escape', () => {
    const { handle, placed, changes } = mount();
    const drag = dragBy(handle('a', 'e'), [[30, 0]]);
    expect(placed('a')[2]).toBe('130px');
    drag.escape();
    expect(placed('a')).toEqual(['20px', '20px', '100px', '60px']);
    drag.drop();
    expect(changes).toHaveLength(0);
  });

  it('moves the box by a press on it, and says where it went', () => {
    const { box, placed, changes, messages } = mount({
      options: { step: () => 10 },
    });
    const a = box('a');
    const start = centerOf(a);
    const drag = dragBy(a, [[47, 12]]);
    expect(a.getAttribute('data-dragging')).toBe('move');
    expect(placed('a')).toEqual(['67px', '32px', '100px', '60px']);
    drag.drop();
    expect(changes[0]!.boxes.a).toEqual({
      x: 70,
      y: 30,
      width: 100,
      height: 60,
    });
    expect(messages).toEqual([
      {
        key: 'a',
        label: 'Box A',
        handle: 'move',
        box: { x: 70, y: 30, width: 100, height: 60 },
      },
    ]);
    // A press that doesn't move changes nothing.
    pointer('pointerdown', start, {}, a);
    pointer('pointerup', start, {}, a);
    expect(changes).toHaveLength(1);
  });

  it('ends a box press without pressing when a drag moves or resizes the box', () => {
    const { box, handle, changes, presses } = mount({ hasPress: true });
    const a = box('a');
    const click = (target: Element) =>
      target.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
      );
    // A press that doesn't move still presses.
    const start = centerOf(a);
    pointer('pointerdown', start, {}, a);
    pointer('pointerup', start, {}, a);
    click(a);
    expect(presses).toEqual(['a']);
    dragBy(a, [[30, 0]]).drop();
    click(a);
    expect(changes).toHaveLength(1);
    const e = handle('a', 'e');
    dragBy(e, [[30, 0]]).drop();
    click(e);
    expect(changes).toHaveLength(2);
    expect(presses).toEqual(['a']);
  });

  it('moves nothing when allowsMove says no, and leaves the box its touch scrolling', () => {
    const { box, handle, changes } = mount({
      options: { allowsMove: () => false },
    });
    expect(box('a').style.touchAction).toBe('');
    expect(handle('a', 'se').style.touchAction).toBe('none');
    dragBy(box('a'), [[40, 0]]).drop();
    expect(changes).toHaveLength(0);
    dragBy(handle('a', 'e'), [[40, 0]]).drop();
    expect(changes[0]!.boxes.a!.width).toBe(140);
  });

  it('gives handles and moving boxes touch-action, and drags with touch', () => {
    const { box, handle, changes } = mount();
    expect(box('a').style.touchAction).toBe('none');
    const s = handle('a', 's');
    expect(s.style.touchAction).toBe('none');
    const start = centerOf(s);
    const touch = { pointerType: 'touch' };
    pointer('pointerdown', start, touch, s);
    pointer('pointermove', { x: start.x, y: start.y + 30 }, touch);
    pointer('pointerup', { x: start.x, y: start.y + 30 }, touch, s);
    expect(changes[0]!.boxes.a!.height).toBe(90);
  });

  it('keeps the ratio with Shift on a corner, or always with aspect()', () => {
    const { handle, changes, placed } = mount();
    const drag = dragBy(handle('a', 'se'), [[50, 0]], { shiftKey: true });
    expect(placed('a')).toEqual(['20px', '20px', '150px', '90px']);
    drag.drop();
    expect(changes[0]!.boxes.a).toEqual({
      x: 20,
      y: 20,
      width: 150,
      height: 90,
    });

    const ratio = mount({ options: { aspect: () => 2 } });
    // The right edge sets the height, which grows about the middle.
    dragBy(ratio.handle('a', 'e'), [[40, 0]]).drop();
    expect(ratio.changes[0]!.boxes.a).toEqual({
      x: 20,
      y: 15,
      width: 140,
      height: 70,
    });
  });

  it('holds the draft and the drop inside the limits, and keeps up on a zoomed surface', () => {
    const { handle, changes, placed } = mount({
      options: {
        bounds: () => BOUNDS,
        min: () => ({ width: 40, height: 30 }),
      },
    });
    const drag = dragBy(handle('a', 'se'), [[600, 600]]);
    expect(placed('a')).toEqual(['20px', '20px', '380px', '280px']);
    drag.drop();
    expect(changes[0]!.boxes.a).toEqual({
      x: 20,
      y: 20,
      width: 380,
      height: 280,
    });
    dragBy(handle('a', 'nw'), [[600, 600]]).drop();
    expect(changes[1]!.boxes.a).toEqual({
      x: 360,
      y: 270,
      width: 40,
      height: 30,
    });

    const zoomed = mount({ options: { scale: () => 2 } });
    dragBy(zoomed.handle('a', 'se'), [[40, 20]]).drop();
    expect(zoomed.changes[0]!.boxes.a).toEqual({
      x: 20,
      y: 20,
      width: 120,
      height: 70,
    });
  });

  it('snaps with guides, and tells onDraftChange about the start, each step and the end', () => {
    const guide = { x1: 150, y1: 0, x2: 150, y2: 300 };
    const drafts: (ResizeDraft | null)[] = [];
    const { api, handle, changes } = mount({
      options: {
        snap: (each) => ({ ...each, width: 130, guides: [guide] }),
        onDraftChange: (draft) => drafts.push(draft),
      },
    });
    const drag = dragBy(handle('a', 'e'), [[23, 0]]);
    expect(api.resize.draft()).toEqual({
      key: 'a',
      handle: 'e',
      box: { x: 20, y: 20, width: 130, height: 60 },
      guides: [guide],
    });
    drag.drop();
    expect(changes[0]!.boxes.a!.width).toBe(130);
    expect(drafts.map((draft) => draft?.box.width ?? null)).toEqual([
      100,
      130,
      null,
    ]);
  });

  it('brings back no box that went mid-drag', () => {
    const { api, box, changes } = mount();
    const drag = dragBy(box('a'), [[30, 0]]);
    expect(api.resize.draft()).toMatchObject({ key: 'a', handle: 'move' });
    // Another person deletes it.
    api.setBoxes({ b: api.resize.box('b')! });
    drag.drop();
    expect(changes).toEqual([]);
  });

  it('starts nothing on a disabled box', () => {
    const { box, handle, changes } = mount({
      options: { isDisabled: (each) => each === 'a' },
    });
    const e = handle('a', 'e');
    expect(e.getAttribute('aria-disabled')).toBe('true');
    expect(e.hasAttribute('data-disabled')).toBe(true);
    dragBy(e, [[30, 0]]).drop();
    dragBy(box('a'), [[30, 0]]).drop();
    expect(key(e, 'ArrowRight').defaultPrevented).toBe(false);
    expect(changes).toHaveLength(0);
    expect(handle('b', 'e').hasAttribute('aria-disabled')).toBe(false);
  });

  it('puts the box back when the instance stops mid-drag', () => {
    const { api, handle, box, placed, changes, stop, restart } = mount();
    const drag = dragBy(handle('a', 'e'), [[30, 0]]);
    stop();
    expect(api.resize.draft()).toBe(null);
    drag.drop();
    expect(changes).toHaveLength(0);
    restart();
    expect(placed('a')).toEqual(['20px', '20px', '100px', '60px']);
    expect(box('a').hasAttribute('data-dragging')).toBe(false);
  });
});

describe('createResize with two pointers', () => {
  const touch = (id: number, isPrimary: boolean) => ({
    pointerId: id,
    pointerType: 'touch',
    isPrimary,
  });

  it('keeps resizing the box the first finger holds when a second lands on another', () => {
    const { api, handle, changes } = mount();
    const se = handle('a', 'se');
    const nw = handle('b', 'nw');
    const start = centerOf(se);
    pointer('pointerdown', start, touch(1, true), se);
    pointer('pointerdown', centerOf(nw), touch(2, false), nw);
    pointer('pointermove', { x: start.x + 2, y: start.y }, touch(1, true));
    pointer('pointermove', { x: start.x + 20, y: start.y }, touch(1, true));
    expect(api.resize.draft()).toMatchObject({ key: 'a', handle: 'se' });
    pointer('pointerup', { x: start.x + 20, y: start.y }, touch(1, true), se);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.boxes).toEqual({
      a: { x: 20, y: 20, width: 120, height: 60 },
      b: { x: 200, y: 150, width: 80, height: 80 },
    });
  });
});

describe('createResize drawing a box', () => {
  it('pulls a new box out of a press on empty space, and asks for it on the grid', () => {
    const { api, root, changes, messages } = mount({
      options: { step: () => 10 },
    });
    const area = root.getBoundingClientRect();
    const at = { x: area.left + 300, y: area.top + 200 };
    pointer('pointerdown', at, {}, root);
    pointer('pointermove', { x: at.x - 43, y: at.y - 27 });
    expect(api.resize.draft()).toMatchObject({
      key: 'drawn',
      handle: 'nw',
      box: { x: 257, y: 173, width: 43, height: 27 },
    });
    expect(api.resize.box('drawn')).toEqual({
      x: 257,
      y: 173,
      width: 43,
      height: 27,
    });
    pointer('pointerup', { x: at.x - 43, y: at.y - 27 }, {}, root);
    expect(changes[0]!.boxes.drawn).toEqual({
      x: 260,
      y: 170,
      width: 40,
      height: 30,
    });
    expect(changes[0]!.change).toMatchObject({ reason: 'drag' });
    expect(messages).toEqual([
      {
        key: 'drawn',
        label: 'drawn',
        handle: 'nw',
        box: { x: 260, y: 170, width: 40, height: 30 },
      },
    ]);
  });

  it('leaves a box or handle drag that bubbles to a surface drawing on every press', () => {
    const { api, root, box, handle, changes } = mount({
      drawsOnEveryPress: true,
    });
    const moved = dragBy(box('a'), [[30, 0]]);
    expect(api.resize.draft()).toMatchObject({ key: 'a', handle: 'move' });
    moved.drop();
    const resized = dragBy(handle('b', 'e'), [[20, 0]]);
    expect(api.resize.draft()).toMatchObject({ key: 'b', handle: 'e' });
    resized.drop();
    expect(changes.map((each) => Object.keys(each.boxes))).toEqual([
      ['a', 'b'],
      ['a', 'b'],
    ]);
    expect(changes[0]!.boxes.a).toEqual({
      x: 50,
      y: 20,
      width: 100,
      height: 60,
    });
    expect(changes[1]!.boxes.b!.width).toBe(100);
    // A press on empty space still draws.
    const area = root.getBoundingClientRect();
    const at = { x: area.left + 300, y: area.top + 20 };
    pointer('pointerdown', at, {}, root);
    pointer('pointermove', { x: at.x + 40, y: at.y + 30 });
    pointer('pointerup', { x: at.x + 40, y: at.y + 30 }, {}, root);
    expect(changes[2]!.boxes.drawn).toEqual({
      x: 300,
      y: 20,
      width: 40,
      height: 30,
    });
  });

  it('leaves a press the box took to it even when the event cannot be prevented', () => {
    const { api, box } = mount({ drawsOnEveryPress: true });
    const a = box('a');
    const start = centerOf(a);
    pointer('pointerdown', start, { cancelable: false }, a);
    pointer('pointermove', { x: start.x + 30, y: start.y });
    expect(api.resize.draft()).toMatchObject({ key: 'a', handle: 'move' });
    pointer('pointerup', { x: start.x + 30, y: start.y }, {}, a);
  });

  it('keeps a drawn box square with Shift, and draws nothing for a press that does not move', () => {
    const { root, changes } = mount();
    const area = root.getBoundingClientRect();
    const at = { x: area.left + 300, y: area.top + 200 };
    pointer('pointerdown', at, {}, root);
    pointer('pointerup', at, {}, root);
    expect(changes).toHaveLength(0);
    pointer('pointerdown', at, {}, root);
    pointer('pointermove', { x: at.x + 40, y: at.y + 20 }, { shiftKey: true });
    pointer(
      'pointerup',
      { x: at.x + 40, y: at.y + 20 },
      { shiftKey: true },
      root,
    );
    expect(changes[0]!.boxes.drawn).toEqual({
      x: 300,
      y: 200,
      width: 40,
      height: 40,
    });
  });
});

const frames = (count: number) =>
  new Promise<void>((resolve) => {
    const step = (left: number) =>
      left ? requestAnimationFrame(() => step(left - 1)) : resolve();
    step(count);
  });

describe('createResize near a scroller edge', () => {
  it('scrolls the frame while the pointer holds near its edge, and keeps the edge under it', async () => {
    const { root, handle, placed, changes } = mount({
      boxes: {
        a: { x: 20, y: 20, width: 100, height: 40 },
        b: { x: 20, y: 600, width: 100, height: 40 },
      },
      rootStyle:
        'position: relative; width: 400px; height: 120px; overflow: auto',
    });
    root.scrollTop = 0;
    const s = handle('a', 's');
    const start = centerOf(s);
    const bottom = root.getBoundingClientRect().bottom - 4;
    pointer('pointerdown', start, {}, s);
    pointer('pointermove', { x: start.x, y: start.y + 10 });
    pointer('pointermove', { x: start.x, y: bottom });
    await frames(8);
    const scrolled = root.scrollTop;
    expect(scrolled).toBeGreaterThan(20);
    const height = 40 + bottom - start.y + scrolled;
    expect(placed('a')[3]).toBe(`${height}px`);
    pointer('pointerup', { x: start.x, y: bottom }, {}, s);
    expect(changes[0]!.boxes.a!.height).toBe(height);
  });

  it('keeps a box drawn on a surface that scrolls itself under the pointer', async () => {
    const { api, root, changes } = mount({
      boxes: {
        a: { x: 20, y: 20, width: 100, height: 40 },
        b: { x: 20, y: 600, width: 100, height: 40 },
      },
      rootStyle:
        'position: relative; width: 400px; height: 120px; overflow: auto',
    });
    root.scrollTop = 0;
    const area = root.getBoundingClientRect();
    const at = { x: area.left + 300, y: area.top + 10 };
    const bottom = area.bottom - 4;
    pointer('pointerdown', at, {}, root);
    pointer('pointermove', { x: at.x + 20, y: at.y + 10 });
    pointer('pointermove', { x: at.x + 20, y: bottom });
    await frames(8);
    const scrolled = root.scrollTop;
    expect(scrolled).toBeGreaterThan(20);
    const height = bottom - at.y + scrolled;
    expect(api.resize.draft()!.box.height).toBe(height);
    pointer('pointerup', { x: at.x + 20, y: bottom }, {}, root);
    expect(changes[0]!.boxes.drawn!.height).toBe(height);
  });
});

describe('createResize with the keyboard', () => {
  it('moves an edge handle along its own axis, a large step with Shift', () => {
    const { handle, changes, messages } = mount();
    const e = handle('a', 'e');
    expect(key(e, 'ArrowRight').defaultPrevented).toBe(true);
    expect(changes[0]!.boxes.a!.width).toBe(101);
    expect(changes[0]!.change).toMatchObject({ reason: 'step' });
    key(e, 'ArrowLeft', { shiftKey: true });
    expect(changes[1]!.boxes.a!.width).toBe(91);
    expect(key(e, 'ArrowUp').defaultPrevented).toBe(false);
    key(handle('a', 's'), 'ArrowDown');
    expect(changes[2]!.boxes.a!.height).toBe(61);
    expect(changes).toHaveLength(3);
    // The focused slider speaks for itself.
    expect(messages).toEqual([]);
  });

  it('takes the keys VoiceOver sends for "more" and "less" on each edge', () => {
    const { handle, api } = mount();
    const size = () => {
      const { width, height } = api.resize.box('a')!;
      return [width, height];
    };
    // WebKit goes by what the handle says of itself (#530).
    for (const [edge, wider, higher] of [
      ['n', 0, 1],
      ['e', 1, 0],
      ['s', 0, 1],
      ['w', 1, 0],
    ] as const) {
      const node = handle('a', edge);
      const isVertical = node.getAttribute('aria-orientation') === 'vertical';
      const [more, less] = isVertical
        ? ['ArrowUp', 'ArrowDown']
        : ['ArrowRight', 'ArrowLeft'];
      const [width, height] = size() as [number, number];
      expect(key(node, more!).defaultPrevented, edge).toBe(true);
      expect(size(), `${edge}: more`).toEqual([width + wider, height + higher]);
      key(node, less!);
      expect(size(), `${edge}: less`).toEqual([width, height]);
    }
    // The other two edges leave the other arrows alone.
    expect(key(handle('a', 'n'), 'ArrowRight').defaultPrevented).toBe(false);
    expect(key(handle('a', 'e'), 'ArrowDown').defaultPrevented).toBe(false);
  });

  it('moves a corner on both axes, keeping the opposite edges', () => {
    const { handle, changes } = mount();
    key(handle('a', 'nw'), 'ArrowLeft');
    key(handle('a', 'nw'), 'ArrowUp');
    expect(changes[1]!.boxes.a).toEqual({
      x: 19,
      y: 19,
      width: 101,
      height: 61,
    });
  });

  it('lands an edge a key moves on the grid', () => {
    const { handle, changes } = mount({
      boxes: { a: { x: 20, y: 20, width: 103, height: 60 } },
      options: { step: () => 10 },
    });
    // The right edge goes from 123 to 130, the nearest line a step on.
    key(handle('a', 'e'), 'ArrowRight');
    expect(changes[0]!.boxes.a!.width).toBe(110);
  });

  it('takes an edge to the smallest and largest size with Home and End, and a large step with the Page keys', () => {
    const { handle, changes } = mount({
      options: {
        bounds: () => BOUNDS,
        min: () => ({ width: 40, height: 30 }),
      },
    });
    const e = handle('a', 'e');
    key(e, 'Home');
    expect(changes[0]!.boxes.a!.width).toBe(40);
    key(e, 'End');
    expect(changes[1]!.boxes.a!.width).toBe(380);
    key(e, 'PageDown');
    expect(changes[2]!.boxes.a!.width).toBe(370);
    key(e, 'PageUp');
    expect(changes[3]!.boxes.a!.width).toBe(380);
    // Page Up takes a top edge up and a bottom edge too.
    key(handle('a', 'n'), 'PageUp');
    expect(changes[4]!.boxes.a).toMatchObject({ y: 10, height: 70 });
    key(handle('a', 's'), 'PageUp');
    expect(changes[5]!.boxes.a).toMatchObject({ y: 10, height: 60 });
    // A corner leaves them alone.
    expect(key(handle('a', 'se'), 'Home').defaultPrevented).toBe(false);
  });

  it('leaves End alone without a largest size', () => {
    const { handle, changes } = mount();
    expect(key(handle('a', 'e'), 'End').defaultPrevented).toBe(false);
    expect(changes).toHaveLength(0);
  });

  it('moves the box with Alt and an arrow, and leaves plain arrows to its other handlers', () => {
    const seen: string[] = [];
    const { box, handle, changes, messages } = mount({
      handlers: () => ({
        keydown: (event) => seen.push((event as KeyboardEvent).key),
      }),
    });
    const a = box('a');
    key(a, 'ArrowRight', { altKey: true });
    key(a, 'ArrowDown', { altKey: true, shiftKey: true });
    expect(changes.map((each) => each.boxes.a)).toEqual([
      { x: 21, y: 20, width: 100, height: 60 },
      { x: 21, y: 30, width: 100, height: 60 },
    ]);
    expect(messages.map((each) => each.handle)).toEqual(['move', 'move']);
    expect(seen).toEqual([]);
    key(a, 'ArrowRight');
    expect(seen).toEqual(['ArrowRight']);
    // Alt with an arrow on a handle is neither the handle's nor the box's.
    key(handle('a', 'e'), 'ArrowRight', { altKey: true });
    expect(changes).toHaveLength(2);
  });

  it('leaves the box in place with Alt and an arrow when it does not move', () => {
    const { box, changes } = mount({ options: { allowsMove: () => false } });
    expect(key(box('a'), 'ArrowRight', { altKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(changes).toHaveLength(0);
  });
});

describe('createResize from code', () => {
  it('sets a box inside the limits, or moves a handle off the grid, with the reason action', () => {
    const { api, changes, messages, handle } = mount({
      options: { bounds: () => BOUNDS, step: () => 10 },
    });
    expect(
      api.resize.resizeTo('a', { x: 390, y: -10, width: 500, height: 50 }),
    ).toBe(true);
    expect(changes[0]!.boxes.a).toEqual({ x: 0, y: 0, width: 400, height: 50 });
    expect(changes[0]!.change).toMatchObject({ reason: 'action' });
    expect(api.resize.resizeBy('a', 'e', -15, 0)).toBe(true);
    expect(changes[1]!.boxes.a!.width).toBe(385);
    expect(messages.map((each) => each.box.width)).toEqual([400, 385]);
    expect(handle('a', 'e').getAttribute('aria-valuenow')).toBe('385');
    // The same box again changes nothing.
    expect(api.resize.resizeBy('a', 'e', 0, 0)).toBe(false);
    // A box that only changes place is announced as moved.
    api.resize.resizeTo('a', { x: 10, y: 10, width: 385, height: 50 });
    expect(messages.at(-1)!.handle).toBe('move');
  });

  it('keeps aspect() in a box set from code, the size that changed more leading', () => {
    const { api, changes } = mount({
      options: { aspect: () => 2, bounds: () => BOUNDS },
    });
    // Box A is 100 by 60: the height changed more, so it leads.
    expect(
      api.resize.resizeTo('a', { x: 0, y: 0, width: 100, height: 100 }),
    ).toBe(true);
    expect(changes[0]!.boxes.a).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 100,
    });
    api.resize.resizeTo('a', { x: 0, y: 0, width: 300, height: 100 });
    expect(changes[1]!.boxes.a).toEqual({
      x: 0,
      y: 0,
      width: 300,
      height: 150,
    });
    // At most 400 wide inside the bounds, so 200 high, and moved inside.
    api.resize.resizeTo('a', { x: 50, y: 250, width: 1000, height: 150 });
    expect(changes[2]!.boxes.a).toEqual({
      x: 0,
      y: 100,
      width: 400,
      height: 200,
    });
  });

  it('reports a cancelled change as not taken, and says nothing', () => {
    const { api, messages } = mount({
      options: { onResize: (_boxes, change) => change.cancel() },
    });
    expect(api.resize.resizeBy('a', 'se', 10, 10)).toBe(false);
    expect(messages).toEqual([]);
  });

  it('follows boxes changed from outside on the handles', () => {
    const { api, handle, placed } = mount();
    api.setBoxes({
      a: { x: 0, y: 0, width: 50, height: 50 },
      b: { x: 200, y: 150, width: 80, height: 80 },
    });
    expect(placed('a')).toEqual(['0px', '0px', '50px', '50px']);
    expect(handle('a', 'e').getAttribute('aria-valuenow')).toBe('50');
    expect(handle('b', 'e').getAttribute('aria-valuenow')).toBe('80');
  });
});
