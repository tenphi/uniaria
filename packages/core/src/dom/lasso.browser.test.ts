import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { commands } from 'vitest/browser';

import { createInstance, defineBehavior } from '../runtime';
import { createHostBinder } from './host-binder';
import { createLasso } from './lasso';
import type { LassoOptions } from './lasso';

/** Real mouse input, from the commands `@uniaria/testing` registers. */
const mouse = commands as unknown as {
  uniPointerDown(selector: string, button: 'left'): Promise<void>;
  uniPointerMove(selector: string, where: 'center' | 'outside'): Promise<void>;
  uniPointerUp(button: 'left'): Promise<void>;
};
let isHeld = false;

const stops: (() => void)[] = [];
afterEach(async () => {
  if (isHeld) await mouse.uniPointerUp('left');
  isHeld = false;
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f'];

/**
 * A 300 × 200 surface with six 40 px items in two rows, 20 px from its
 * corner and 60 px apart: a at (20, 20), b at (80, 20) … d at (20, 80).
 */
function mount(options: Partial<LassoOptions> = {}, surfaceStyle = '') {
  let selected: string[] = ['f'];
  const selections: string[][] = [];
  const board = defineBehavior({
    name: 'board',
    parts: ['surface', 'lasso'],
    itemParts: ['item'],
    props: {},
    setup(ctx) {
      return createLasso(ctx, {
        surface: 'surface',
        item: 'item',
        keys: () => KEYS,
        selectedKeys: () => selected,
        onSelect: (keys) => {
          selections.push(keys);
          selected = keys;
        },
        ...options,
      });
    },
    expose: ({ api }) => ({ isDrawing: api.isDrawing() }),
    connect: ({ api }) => ({
      surface: { attrs: {}, on: api.handlers },
      lasso: { attrs: {}, style: api.style() },
    }),
    connectItem: ({ api }, _part, key) => ({
      attrs: { 'data-lasso': api.isTouched(key) ? '' : undefined },
    }),
  });
  const host = document.createElement('uni-board');
  const surface = document.createElement('div');
  surface.id = 'surface';
  surface.setAttribute(
    'style',
    `position: relative; width: 300px; height: 200px; margin: 20px; ${surfaceStyle}`,
  );
  const items = new Map<string, HTMLElement>();
  KEYS.forEach((key, index) => {
    const item = document.createElement('div');
    item.id = `item-${key}`;
    item.setAttribute(
      'style',
      `position: absolute; width: 40px; height: 40px; left: ${20 + (index % 3) * 60}px; top: ${20 + Math.floor(index / 3) * 60}px`,
    );
    surface.append(item);
    items.set(key, item);
  });
  const lasso = document.createElement('div');
  surface.append(lasso);
  host.append(surface);
  document.body.append(host);
  const instance = createInstance(board, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('surface', surface);
  binder.attach('lasso', lasso);
  for (const [key, item] of items) binder.attachItem('item', key, item);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const box = surface.getBoundingClientRect();
  /** A client point from surface coordinates. */
  const at = (x: number, y: number) => ({ x: box.left + x, y: box.top + y });
  const touched = () =>
    KEYS.filter((key) => items.get(key)!.hasAttribute('data-lasso'));
  return { instance, surface, lasso, items, at, touched, selections };
}

function pointer(
  type: string,
  point: { x: number; y: number },
  init: PointerEventInit = {},
  on: EventTarget = document,
) {
  const event = new PointerEvent(type, {
    pointerId: 4,
    pointerType: 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
    cancelable: true,
    clientX: point.x,
    clientY: point.y,
    ...init,
  });
  on.dispatchEvent(event);
  return event;
}

describe('createLasso', () => {
  it('draws a rectangle, marks what it touches and selects on release', () => {
    const { surface, lasso, at, touched, selections, instance } = mount();
    pointer('pointerdown', at(5, 5), {}, surface);
    pointer('pointermove', at(6, 6));
    expect(instance.getState().isDrawing).toBe(false);
    pointer('pointermove', at(90, 30));
    expect(instance.getState().isDrawing).toBe(true);
    expect(touched()).toEqual(['a', 'b']);
    expect(lasso.style.left).toBe('5px');
    expect(lasso.style.width).toBe('85px');
    expect(lasso.style.height).toBe('25px');
    expect(lasso.style.display).toBe('');
    pointer('pointermove', at(30, 90));
    expect(touched()).toEqual(['a', 'd']);
    pointer('pointerup', at(30, 90));
    expect(selections).toEqual([['a', 'd']]);
    expect(touched()).toEqual([]);
    expect(lasso.style.display).toBe('none');
    expect(instance.getState().isDrawing).toBe(false);
  });

  it('adds to the selection with Shift', () => {
    const { surface, at, touched, selections } = mount();
    pointer('pointerdown', at(5, 5), { shiftKey: true }, surface);
    pointer('pointermove', at(50, 50), { shiftKey: true });
    expect(touched()).toEqual(['a', 'f']);
    pointer('pointerup', at(50, 50));
    expect(selections).toEqual([['f', 'a']]);
  });

  it('lets go without selecting on Escape', () => {
    const { surface, at, touched, selections } = mount();
    pointer('pointerdown', at(5, 5), {}, surface);
    pointer('pointermove', at(150, 150));
    expect(touched()).toEqual(KEYS);
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    surface.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(touched()).toEqual([]);
    pointer('pointerup', at(150, 150));
    expect(selections).toEqual([]);
  });

  it('leaves a press on an item alone, and touch', () => {
    const { surface, items, at, selections } = mount();
    const onItem = pointer('pointerdown', at(30, 30), {}, items.get('a'));
    expect(onItem.defaultPrevented).toBe(false);
    pointer('pointermove', at(150, 150));
    pointer('pointerup', at(150, 150));
    const touch = pointer(
      'pointerdown',
      at(5, 5),
      { pointerType: 'touch' },
      surface,
    );
    expect(touch.defaultPrevented).toBe(false);
    pointer('pointermove', at(150, 150), { pointerType: 'touch' });
    pointer('pointerup', at(150, 150), { pointerType: 'touch' });
    expect(selections).toEqual([]);
    expect(surface.style.touchAction).toBe('');
  });

  it('skips items that cannot be selected', () => {
    const { surface, at, selections } = mount({
      isSelectable: (key) => key !== 'b',
    });
    pointer('pointerdown', at(5, 5), {}, surface);
    pointer('pointermove', at(150, 50));
    pointer('pointerup', at(150, 50));
    expect(selections).toEqual([['a', 'c']]);
  });

  it('keeps the boxes right while the surface scrolls', () => {
    const { surface, lasso, at, touched } = mount(
      {},
      'overflow: auto; height: 100px',
    );
    // Taller content, so the surface scrolls.
    const spacer = document.createElement('div');
    spacer.setAttribute('style', 'height: 400px');
    surface.append(spacer);
    pointer('pointerdown', at(5, 5), {}, surface);
    pointer('pointermove', at(50, 50));
    expect(touched()).toEqual(['a']);
    surface.scrollTop = 60;
    surface.dispatchEvent(new Event('scroll'));
    // The pointer stayed; the content moved up 60 px under it.
    expect(touched()).toEqual(['a', 'd']);
    expect(lasso.style.height).toBe('105px');
    pointer('pointerup', at(50, 50));
  });

  it('follows a scroll of what is around the surface, under a pointer at rest', async () => {
    onTestFinished(() => {
      document.body.removeAttribute('style');
      window.scrollTo(0, 0);
    });
    // The page scrolls the surface: the wheel, the keyboard or a script.
    document.body.style.height = '3000px';
    window.scrollTo(0, 0);
    const { surface, lasso, at, touched } = mount();
    pointer('pointerdown', at(5, 5), {}, surface);
    pointer('pointermove', at(50, 50));
    expect(touched()).toEqual(['a']);
    window.scrollTo(0, 60);
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    // The pointer stayed; the surface moved up 60 px under it.
    expect(touched()).toEqual(['a', 'd']);
    expect(lasso.style.height).toBe('105px');
    pointer('pointerup', at(50, 50));
  });

  it('announces the selection when asked', async () => {
    const { surface, at } = mount({
      message: (count) => `${count} selected`,
    });
    pointer('pointerdown', at(5, 5), {}, surface);
    pointer('pointermove', at(150, 50));
    pointer('pointerup', at(150, 50));
    await expect.poll(() => document.body.textContent).toContain('3 selected');
  });

  it('draws with a real mouse and prevents the click after', async () => {
    const { selections } = mount({}, 'height: 300px');
    const clicks: boolean[] = [];
    document.addEventListener('click', (event) =>
      clicks.push(event.defaultPrevented),
    );
    // From the surface's empty center (150, 150) to f's (160, 100).
    await mouse.uniPointerDown('#surface', 'left');
    isHeld = true;
    await mouse.uniPointerMove('#item-f', 'center');
    await mouse.uniPointerUp('left');
    isHeld = false;
    expect(selections).toEqual([['f']]);
    await expect.poll(() => clicks).toEqual([true]);
  });

  it('scrolls the surface near its edge, and the rectangle grows with it', async () => {
    const { surface, lasso, at, touched } = mount(
      {},
      'height: 120px; overflow: auto',
    );
    const filler = document.createElement('div');
    filler.setAttribute(
      'style',
      'position: absolute; left: 0; top: 0; width: 1px; height: 600px',
    );
    surface.append(filler);
    pointer('pointerdown', at(5, 5), {}, surface);
    pointer('pointermove', at(10, 10));
    pointer('pointermove', at(150, 116));
    await new Promise<void>((resolve) => {
      let left = 6;
      const step = () => (--left ? requestAnimationFrame(step) : resolve());
      requestAnimationFrame(step);
    });
    const scrolled = surface.scrollTop;
    expect(scrolled).toBeGreaterThan(10);
    expect(lasso.style.top).toBe('5px');
    expect(lasso.style.height).toBe(`${111 + scrolled}px`);
    // It reached the second row below the first one.
    expect(touched()).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    pointer('pointerup', at(150, 116));
  });
});
