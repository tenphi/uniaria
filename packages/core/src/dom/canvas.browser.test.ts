import { afterEach, describe, expect, it } from 'vitest';

import { bindable, createInstance, defineBehavior } from '../runtime';
import type { ChangeOptions } from '../runtime';
import { createHostBinder } from './host-binder';
import { createViewport } from './canvas';
import type { CanvasView, Viewport, ViewportOptions } from './canvas';
import { modalityTrackerFor } from './modality';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

interface MountOptions {
  readonly view?: CanvasView;
  readonly options?: Partial<ViewportOptions>;
  /** The surface's own inline style, added to the board's. */
  readonly surfaceStyle?: string;
}

/**
 * A 400 × 300 board with a 2 px border, its view uncontrolled. Its world
 * holds a button near the origin, one far off screen, a box that scrolls
 * and a text field, placed in canvas units.
 */
function mount({ view, options = {}, surfaceStyle = '' }: MountOptions = {}) {
  const changes: { view: CanvasView; change: ChangeOptions }[] = [];
  const messages: number[] = [];
  let isRefusing = false;
  const definition = defineBehavior({
    name: 'board',
    parts: ['root', 'world'],
    props: { view: bindable<CanvasView | undefined>(view) },
    setup(ctx) {
      return createViewport(ctx, {
        surface: 'root',
        world: 'world',
        view: () => ctx.props.view.get(),
        onViewChange: (next, change) => {
          changes.push({ view: next, change });
          if (isRefusing) return change.cancel();
          ctx.props.view.set(next, change);
        },
        message: (zoom) => {
          messages.push(zoom);
          return '';
        },
        ...options,
      });
    },
    expose: () => ({}),
    connect: ({ api }) => ({
      root: api.surfaceProps(),
      world: api.worldProps(),
    }),
  });
  const host = document.createElement('uni-board');
  const surface = document.createElement('div');
  surface.tabIndex = 0;
  surface.setAttribute(
    'style',
    `position: relative; width: 400px; height: 300px; overflow: hidden; border: 2px solid; margin: 10px; ${surfaceStyle}`,
  );
  const world = document.createElement('div');
  world.setAttribute('style', 'position: absolute; left: 0; top: 0');
  const place = (element: HTMLElement, x: number, y: number, size = 40) => {
    element.setAttribute(
      'style',
      `position: absolute; left: ${x}px; top: ${y}px; width: ${size}px; height: ${size}px; margin: 0; padding: 0; border: 0; box-sizing: border-box`,
    );
    world.append(element);
    return element;
  };
  const near = place(document.createElement('button'), 50, 50);
  near.textContent = 'Near';
  const far = place(document.createElement('button'), 1000, 800);
  far.textContent = 'Far';
  const scroller = place(document.createElement('div'), 150, 50, 80);
  scroller.style.overflow = 'auto';
  const tall = document.createElement('div');
  tall.style.height = '400px';
  scroller.append(tall);
  const field = place(document.createElement('input'), 50, 150);
  const item = place(document.createElement('div'), 250, 150);
  surface.append(world);
  host.append(surface);
  document.body.append(host);
  const instance = createInstance(definition, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('root', surface);
  binder.attach('world', world);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const api = instance.api as unknown as Viewport;
  /** A point on the surface, from its padding box's top left, on screen. */
  const at = (x: number, y: number) => {
    const box = surface.getBoundingClientRect();
    return { x: box.left + 2 + x, y: box.top + 2 + y };
  };
  return {
    instance,
    api,
    surface,
    world,
    near,
    far,
    scroller,
    field,
    item,
    changes,
    messages,
    at,
    refuse: () => (isRefusing = true),
    view: () => api.view(),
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

function keyUp(target: EventTarget, name: string) {
  target.dispatchEvent(
    new KeyboardEvent('keyup', { key: name, bubbles: true, composed: true }),
  );
}

function pointer(
  type: string,
  point: { x: number; y: number },
  on: EventTarget = document,
  init: PointerEventInit = {},
) {
  const event = new PointerEvent(type, {
    pointerId: 3,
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

function wheel(target: Element, init: WheelEventInit) {
  const event = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function click(target: Element) {
  const event = new MouseEvent('click', {
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  target.dispatchEvent(event);
  return event;
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
/** Past the wait a scroll of the surface takes to count as done. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 200));

/** The world's offset and scale, however the engine writes the transform. */
function placed(world: HTMLElement) {
  const matrix = new DOMMatrixReadOnly(world.style.transform);
  return { x: matrix.e, y: matrix.f, zoom: matrix.a };
}

describe('createViewport placement and conversions', () => {
  it('moves the world with one transform, and converts points both ways', () => {
    const { api, world, near, at } = mount({
      view: { x: 30, y: -20, zoom: 2 },
    });
    expect(placed(world)).toEqual({ x: 30, y: -20, zoom: 2 });
    expect(world.style.transformOrigin).toMatch(/^0px 0px/);
    expect(world.style.getPropertyValue('--canvas-zoom')).toBe('2');
    // The origin is the surface's padding box, inside its border.
    const point = at(130, 80);
    expect(api.toCanvas(point.x, point.y)).toEqual({ x: 50, y: 50 });
    expect(api.toScreen({ x: 50, y: 50 })).toEqual(point);
    expect(api.rectOf(near)).toEqual({
      left: 50,
      top: 50,
      right: 90,
      bottom: 90,
    });
    expect(api.visible()).toEqual({
      left: -15,
      top: 10,
      right: 185,
      bottom: 160,
    });
  });

  it('starts at the origin at 100% without a view, and gives the surface touch-action', () => {
    const { api, world, surface } = mount();
    expect(api.view()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(placed(world)).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(surface.style.touchAction).toBe('none');
  });

  it('keeps a touch-action the consumer set inline', () => {
    const { surface } = mount({ surfaceStyle: 'touch-action: pan-y' });
    expect(surface.style.touchAction).toBe('pan-y');
  });
});

describe('createViewport from code', () => {
  it('pans, zooms at a point and within bounds, and reports action', () => {
    const { api, at, changes } = mount();
    expect(api.panBy(10, 20)).toBe(true);
    expect(api.view()).toEqual({ x: 10, y: 20, zoom: 1 });
    expect(changes[0]!.change).toMatchObject({ reason: 'action' });
    // The canvas point under the screen point stays there.
    const point = at(110, 120);
    const before = api.toCanvas(point.x, point.y);
    expect(api.zoomTo(2, point)).toBe(true);
    expect(api.toCanvas(point.x, point.y)).toEqual(before);
    expect(api.zoomBy(100)).toBe(true);
    expect(api.view().zoom).toBe(4);
    // Already at the largest zoom: nothing to ask for.
    expect(api.zoomBy(2)).toBe(false);
    expect(api.setView({ x: 0, y: 0, zoom: 0.01 })).toBe(true);
    expect(api.view()).toEqual({ x: 0, y: 0, zoom: 0.1 });
    expect(api.setView({ x: Number.NaN, y: 0, zoom: 1 })).toBe(false);
  });

  it('zooms at the middle of the surface by default', () => {
    const { api } = mount();
    api.zoomTo(2);
    expect(api.view()).toEqual({ x: -200, y: -150, zoom: 2 });
  });

  it('fits a box in the middle, no further in than maxZoom, and reveals one the least', () => {
    const { api } = mount();
    // 400 × 300 less 32 px each side is 336 × 236: a 168 × 118 box fits at 2.
    expect(
      api.fit(
        { left: 0, top: 0, right: 168, bottom: 118 },
        { padding: 32, maxZoom: 4 },
      ),
    ).toBe(true);
    expect(api.view()).toEqual({ x: 32, y: 32, zoom: 2 });
    api.fit({ left: 0, top: 0, right: 10, bottom: 10 });
    expect(api.view().zoom).toBe(1);
    api.setView({ x: 0, y: 0, zoom: 1 });
    // Off to the right and below: it lands 24 px inside the far edges.
    expect(api.reveal({ left: 1000, top: 800, right: 1040, bottom: 840 })).toBe(
      true,
    );
    expect(api.view()).toEqual({ x: -664, y: -564, zoom: 1 });
    // Already in view.
    expect(api.reveal({ left: 700, top: 600, right: 710, bottom: 610 })).toBe(
      false,
    );
  });

  it('returns false and keeps the view when the change is cancelled', () => {
    const { api, refuse, world } = mount();
    refuse();
    expect(api.panBy(10, 10)).toBe(false);
    expect(api.view()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(placed(world)).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});

describe('createViewport with the wheel', () => {
  it('pans by the wheel, in lines and across with Shift, and keeps the page still', () => {
    const { surface, near, view, changes } = mount();
    const event = wheel(near, { deltaX: 10, deltaY: 30 });
    expect(event.defaultPrevented).toBe(true);
    expect(view()).toEqual({ x: -10, y: -30, zoom: 1 });
    expect(changes[0]!.change).toMatchObject({ reason: 'scroll', event });
    wheel(surface, { deltaY: 2, deltaMode: 1 });
    expect(view()).toEqual({ x: -10, y: -62, zoom: 1 });
    wheel(surface, { deltaY: 20, shiftKey: true });
    expect(view()).toEqual({ x: -30, y: -62, zoom: 1 });
  });

  it('zooms at the pointer with Ctrl or ⌘, as a trackpad pinch does', () => {
    const { api, surface, at, view } = mount();
    const point = at(100, 100);
    const before = api.toCanvas(point.x, point.y);
    wheel(surface, {
      deltaY: -50,
      ctrlKey: true,
      clientX: point.x,
      clientY: point.y,
    });
    expect(view().zoom).toBeCloseTo(Math.exp(0.5));
    const after = api.toCanvas(point.x, point.y);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    wheel(surface, { deltaY: 500, metaKey: true });
    // One turn zooms out by e^0.5 at most.
    expect(view().zoom).toBeCloseTo(1);
  });

  it('leaves a wheel to a box inside that can still scroll that way', () => {
    const { scroller, view } = mount();
    const inner = scroller.firstElementChild!;
    expect(wheel(inner, { deltaY: 30 }).defaultPrevented).toBe(false);
    expect(view()).toEqual({ x: 0, y: 0, zoom: 1 });
    // At its top, it can't scroll up: the canvas pans.
    expect(wheel(inner, { deltaY: -30 }).defaultPrevented).toBe(true);
    expect(view().y).toBe(30);
    scroller.scrollTop = scroller.scrollHeight;
    expect(wheel(inner, { deltaY: 30 }).defaultPrevented).toBe(true);
    expect(view().y).toBe(0);
    // Ctrl zooms the canvas wherever the pointer is.
    expect(wheel(inner, { deltaY: -10, ctrlKey: true }).defaultPrevented).toBe(
      true,
    );
  });
});

describe('createViewport with a pointer', () => {
  it('pans from a press on empty space once it moves 3 px, and prevents the click after', async () => {
    const { surface, world, at, view, changes } = mount();
    const down = pointer('pointerdown', at(300, 250), surface);
    expect(down.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(surface);
    expect(surface.matches(':focus-visible')).toBe(false);
    pointer('pointermove', at(302, 251));
    expect(changes).toEqual([]);
    expect(surface.hasAttribute('data-panning')).toBe(false);
    pointer('pointermove', at(320, 240));
    expect(view()).toEqual({ x: 20, y: -10, zoom: 1 });
    expect(changes.at(-1)!.change.reason).toBe('drag');
    expect(surface.hasAttribute('data-panning')).toBe(true);
    pointer('pointermove', at(250, 300));
    expect(view()).toEqual({ x: -50, y: 50, zoom: 1 });
    pointer('pointerup', at(250, 300));
    expect(surface.hasAttribute('data-panning')).toBe(false);
    expect(click(surface).defaultPrevented).toBe(true);
    // A press on the world itself is empty space too; one that stays put
    // clicks.
    await new Promise((resolve) => setTimeout(resolve));
    pointer('pointerdown', at(10, 10), world);
    pointer('pointerup', at(10, 10));
    expect(click(surface).defaultPrevented).toBe(false);
    expect(view()).toEqual({ x: -50, y: 50, zoom: 1 });
  });

  it('leaves a press on an item, or one an item took, unless shouldPan says so', () => {
    const { item, near, at, view } = mount();
    pointer('pointerdown', at(260, 160), item);
    pointer('pointermove', at(300, 200));
    pointer('pointerup', at(300, 200));
    expect(view()).toEqual({ x: 0, y: 0, zoom: 1 });

    const taken = mount({ options: { shouldPan: () => true } });
    taken.near.addEventListener('pointerdown', (event) =>
      event.preventDefault(),
    );
    pointer('pointerdown', taken.at(60, 60), taken.near);
    pointer('pointermove', taken.at(100, 100));
    pointer('pointerup', taken.at(100, 100));
    expect(taken.view()).toEqual({ x: 0, y: 0, zoom: 1 });
    pointer('pointerdown', taken.at(260, 160), taken.item);
    pointer('pointermove', taken.at(300, 200));
    expect(taken.view()).toEqual({ x: 40, y: 40, zoom: 1 });
    expect(near).toBeTruthy();
  });

  it('pans with the middle button from anywhere, before the items hear it, and leaves focus be', () => {
    const { near, at, view } = mount();
    near.focus();
    let wasPrevented: boolean | undefined;
    near.addEventListener('pointerdown', (event) => {
      wasPrevented = event.defaultPrevented;
    });
    pointer('pointerdown', at(60, 60), near, { button: 1, buttons: 4 });
    expect(wasPrevented).toBe(true);
    pointer('pointermove', at(100, 80), document, { buttons: 4 });
    expect(view()).toEqual({ x: 40, y: 20, zoom: 1 });
    expect(document.activeElement).toBe(near);
    pointer('pointerup', at(100, 80), document, { button: 1 });
  });

  it('pans from an item while Space is held, and not while a button inside has focus', () => {
    const { surface, near, at, view } = mount();
    surface.focus();
    expect(key(surface, ' ').defaultPrevented).toBe(true);
    expect(surface.hasAttribute('data-panning')).toBe(true);
    pointer('pointerdown', at(60, 60), near);
    pointer('pointermove', at(70, 90));
    expect(view()).toEqual({ x: 10, y: 30, zoom: 1 });
    pointer('pointerup', at(70, 90));
    keyUp(document, ' ');
    expect(surface.hasAttribute('data-panning')).toBe(false);
    // Space presses a focused button, as it would anywhere.
    near.focus();
    expect(key(near, ' ').defaultPrevented).toBe(false);
    expect(surface.hasAttribute('data-panning')).toBe(false);
  });

  it('pinches with two fingers about their middle', () => {
    const { api, surface, at, view } = mount();
    const touch = (
      type: string,
      id: number,
      point: { x: number; y: number },
      on: EventTarget = document,
    ) =>
      pointer(type, point, on, {
        pointerId: id,
        pointerType: 'touch',
        isPrimary: id === 1,
      });
    touch('pointerdown', 1, at(100, 100), surface);
    touch('pointerdown', 2, at(200, 100), surface);
    const middle = at(150, 100);
    const under = api.toCanvas(middle.x, middle.y);
    touch('pointermove', 2, at(300, 100));
    expect(view().zoom).toBeCloseTo(2);
    // The canvas point under the fingers' first middle follows the middle.
    const now = at(200, 100);
    const point = api.toCanvas(now.x, now.y);
    expect(point.x).toBeCloseTo(under.x);
    expect(point.y).toBeCloseTo(under.y);
    // One finger lifts: the other pans on from where it is.
    touch('pointerup', 2, at(300, 100));
    const zoom = view().zoom;
    const { x } = view();
    touch('pointermove', 1, at(130, 100));
    expect(view()).toEqual({ x: x + 30, y: view().y, zoom });
    touch('pointerup', 1, at(130, 100));
    expect(api.isPanning()).toBe(false);
  });

  it('ends a pan on cancel() and when the instance stops', () => {
    const { api, instance, surface, at, view } = mount();
    pointer('pointerdown', at(300, 250), surface);
    pointer('pointermove', at(320, 250));
    expect(api.isPanning()).toBe(true);
    api.cancel();
    expect(api.isPanning()).toBe(false);
    pointer('pointermove', at(380, 250));
    expect(view().x).toBe(20);
    pointer('pointerdown', at(300, 250), surface);
    pointer('pointermove', at(320, 250));
    instance.stop();
    expect(surface.hasAttribute('data-panning')).toBe(false);
    pointer('pointermove', at(380, 250));
    expect(view().x).toBe(40);
  });
});

describe('createViewport with the keyboard', () => {
  it('zooms with + and - at the middle, back to 100% with 0, and announces it', () => {
    const { surface, view, changes, messages } = mount();
    expect(key(surface, '+', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(view()).toEqual({ x: -50, y: -37.5, zoom: 1.25 });
    expect(changes[0]!.change.reason).toBe('step');
    key(surface, '-');
    expect(view().zoom).toBeCloseTo(1);
    key(surface, '=');
    key(surface, '0');
    expect(view()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(messages).toEqual([1.25, 1, 1.25, 1]);
    // At 100% already, 0 says nothing.
    key(surface, '0');
    expect(messages).toHaveLength(4);
  });

  it('announces the zoom asked for, which a view applied later shows only then', () => {
    const asked: CanvasView[] = [];
    const { surface, messages } = mount({
      options: { onViewChange: (next) => void asked.push(next) },
    });
    key(surface, '+', { shiftKey: true });
    expect(asked.map((each) => each.zoom)).toEqual([1.25]);
    expect(messages).toEqual([1.25]);
  });

  it('leaves keys typed into a field and keys with Ctrl or ⌘', () => {
    const { surface, field, view } = mount();
    expect(key(field, '+').defaultPrevented).toBe(false);
    expect(key(surface, '+', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(key(surface, '-', { metaKey: true }).defaultPrevented).toBe(false);
    expect(view()).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it('pans with the arrows while the surface itself has focus', () => {
    const { surface, near, view } = mount();
    expect(key(surface, 'ArrowRight').defaultPrevented).toBe(true);
    expect(view()).toEqual({ x: -40, y: 0, zoom: 1 });
    key(surface, 'ArrowUp', { shiftKey: true });
    expect(view()).toEqual({ x: -40, y: 200, zoom: 1 });
    // On an item, the arrows are the item's.
    expect(key(near, 'ArrowLeft').defaultPrevented).toBe(false);
    expect(view()).toEqual({ x: -40, y: 200, zoom: 1 });
  });
});

describe('createViewport and focus', () => {
  it('pans to an item keyboard focus moves to off screen, but not one a press focused', () => {
    const { far, near, surface, view, changes } = mount();
    const tracker = modalityTrackerFor(surface)!;
    tracker.set('pointer');
    far.focus({ preventScroll: true });
    expect(view()).toEqual({ x: 0, y: 0, zoom: 1 });
    near.focus({ preventScroll: true });
    tracker.set('keyboard');
    far.focus({ preventScroll: true });
    expect(view()).toEqual({ x: -664, y: -564, zoom: 1 });
    expect(changes.at(-1)!.change.reason).toBe('focus');
  });

  it('reveals nothing with revealsFocus false', async () => {
    const { far, surface, view, changes } = mount({
      options: { revealsFocus: () => false },
    });
    modalityTrackerFor(surface)!.set('keyboard');
    far.focus({ preventScroll: true });
    expect(view()).toEqual({ x: 0, y: 0, zoom: 1 });
    // The scroll a plain focus() gives the surface goes back, and pans
    // nothing either.
    far.blur();
    far.focus();
    await expect
      .poll(() => [surface.scrollLeft, surface.scrollTop])
      .toEqual([0, 0]);
    await settled();
    expect(view()).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(changes).toHaveLength(0);
  });

  it('turns a scroll the browser gives the surface into a pan', async () => {
    const { surface, world, view, changes } = mount();
    surface.scrollLeft = 100;
    surface.scrollTop = 50;
    await expect.poll(view).toEqual({ x: -100, y: -50, zoom: 1 });
    expect(surface.scrollLeft).toBe(0);
    expect(surface.scrollTop).toBe(0);
    expect(changes.at(-1)!.change.reason).toBe('scroll');
    expect(placed(world)).toEqual({ x: -100, y: -50, zoom: 1 });
  });

  it('lets a smooth scrollIntoView() finish, then turns it into a pan', async () => {
    const { far, surface, view } = mount();
    far.scrollIntoView({ behavior: 'smooth', block: 'end', inline: 'end' });
    await expect.poll(() => view().x, { timeout: 3000 }).toBeLessThan(-500);
    await expect
      .poll(() => [surface.scrollLeft, surface.scrollTop])
      .toEqual([0, 0]);
    const box = far.getBoundingClientRect();
    const room = surface.getBoundingClientRect();
    expect(box.right).toBeLessThanOrEqual(room.right);
    expect(box.bottom).toBeLessThanOrEqual(room.bottom);
    expect(box.left).toBeGreaterThanOrEqual(room.left);
  });

  it('leaves the far item in view after a plain focus() from the keyboard', async () => {
    const { far, surface } = mount();
    modalityTrackerFor(surface)!.set('keyboard');
    far.focus();
    await frame();
    await frame();
    expect(surface.scrollLeft).toBe(0);
    expect(surface.scrollTop).toBe(0);
    const box = far.getBoundingClientRect();
    const room = surface.getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(room.left);
    expect(box.right).toBeLessThanOrEqual(room.right);
    expect(box.top).toBeGreaterThanOrEqual(room.top);
    expect(box.bottom).toBeLessThanOrEqual(room.bottom);
  });
});
