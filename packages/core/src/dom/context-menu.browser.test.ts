import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createInstance, defineBehavior, event, prop } from '../runtime';
import { createBinder } from './binder';
import { createContextMenu, createItemContextMenu } from './context-menu';
import type { ContextMenuEvent } from './context-menu';
import { createPress } from './press';
import type { PressEvent } from './press';
import { mergeHandlers } from './types';

/** A part with a context menu and a press, as a list row or a file has. */
const target = defineBehavior({
  name: 'target',
  parts: ['root'],
  props: { isDisabled: prop(false) },
  events: {
    contextMenu: event<ContextMenuEvent>(),
    press: event<PressEvent>(),
    pressEnd: event<PressEvent>(),
  },
  setup(ctx) {
    const menu = createContextMenu(ctx, {
      part: 'root',
      isDisabled: ctx.props.isDisabled,
      onContextMenu: (detail) => ctx.emit('contextMenu', detail),
    });
    const press = createPress(ctx, {
      part: 'root',
      isDisabled: () => false,
      onPress: (detail) => ctx.emit('press', detail),
      onPressEnd: (detail) => ctx.emit('pressEnd', detail),
    });
    return { handlers: mergeHandlers(menu.handlers, press.handlers) };
  },
  expose: () => ({}),
  connect: ({ api }) => ({ root: { attrs: {}, on: api.handlers } }),
});

/** Rows with a context menu each, by key. */
const rows = defineBehavior({
  name: 'rows',
  parts: ['root'],
  itemParts: ['row'],
  props: {},
  events: { contextMenu: event<{ key: string; event: ContextMenuEvent }>() },
  setup(ctx) {
    return createItemContextMenu(ctx, {
      element: (key) => ctx.itemElement('row', key) as HTMLElement | null,
      isDisabled: (key) => key === 'locked',
      onContextMenu: (key, detail) =>
        ctx.emit('contextMenu', { key, event: detail }),
    });
  },
  expose: () => ({}),
  connect: () => ({ root: { attrs: {} } }),
  connectItem: ({ api }, _part, key) => ({ attrs: {}, on: api.handlers(key) }),
});

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** A started target, its listeners delegated from the document. */
function mount(props: Record<string, unknown> = {}) {
  const element = document.createElement('div');
  element.textContent = 'Report.pdf';
  element.style.cssText = 'width: 200px; height: 40px';
  document.body.append(element);
  const menus: ContextMenuEvent[] = [];
  const presses: PressEvent[] = [];
  const pressEnds: PressEvent[] = [];
  const instance = createInstance(target, {
    props: {
      onContextMenu: (detail: ContextMenuEvent) => menus.push(detail),
      onPress: (detail: PressEvent) => presses.push(detail),
      onPressEnd: (detail: PressEvent) => pressEnds.push(detail),
      ...props,
    },
  });
  const binder = createBinder(instance, { host: document.body });
  binder.attach('root', element);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  return { element, instance, menus, presses, pressEnds };
}

/** Whether the browser would show its own menu for the next `contextmenu`. */
function watchDefault() {
  const seen: boolean[] = [];
  const listener = (event: Event) => seen.push(event.defaultPrevented);
  window.addEventListener('contextmenu', listener);
  stops.push(() => window.removeEventListener('contextmenu', listener));
  return seen;
}

const platform = (name: string, touchPoints = 0) => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(name);
  vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(touchPoints);
};

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

const touch = (
  element: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  x: number,
  y: number,
) =>
  element.dispatchEvent(
    new PointerEvent(type, {
      pointerType: 'touch',
      pointerId: 7,
      isPrimary: true,
      button: type === 'pointermove' ? -1 : 0,
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );

describe('createContextMenu', () => {
  it('reports a right click where it was, and keeps the browser’s menu shut', async () => {
    const { element, menus } = mount();
    const prevented = watchDefault();
    await userEvent.click(element, {
      button: 'right',
      position: { x: 30, y: 10 },
    });
    expect(menus).toHaveLength(1);
    expect(menus[0]).toMatchObject({ target: element, pointerType: 'mouse' });
    expect(menus[0]!.x).toBeCloseTo(30, 0);
    expect(menus[0]!.y).toBeCloseTo(10, 0);
    expect(prevented).toEqual([true]);
  });

  it('leaves the browser’s menu alone while disabled', async () => {
    const { element, menus } = mount({ isDisabled: true });
    const prevented = watchDefault();
    await userEvent.click(element, { button: 'right' });
    expect(menus).toHaveLength(0);
    expect(prevented).toEqual([false]);
  });

  it('says a menu key asked, from the middle of the element', () => {
    const { element, menus } = mount();
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'F10',
        shiftKey: true,
        bubbles: true,
      }),
    );
    element.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    expect(menus).toHaveLength(1);
    expect(menus[0]).toMatchObject({ pointerType: 'keyboard', x: 100, y: 20 });
  });

  it('from a key on an element inside, says its middle, as a row’s', () => {
    const { element, menus } = mount();
    element.style.position = 'relative';
    const row = document.createElement('div');
    row.tabIndex = -1;
    row.style.cssText =
      'position: absolute; left: 20px; top: 10px; width: 60px; height: 20px';
    element.append(row);
    row.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true }),
    );
    const asked = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    row.dispatchEvent(asked);
    expect(menus).toHaveLength(1);
    expect(menus[0]).toMatchObject({
      target: element,
      pointerType: 'keyboard',
      x: 50,
      y: 20,
      event: asked,
    });
  });

  it('gives the DOM event that asked', async () => {
    const { element, menus } = mount();
    const seen: Event[] = [];
    element.addEventListener('contextmenu', (event) => seen.push(event));
    await userEvent.click(element, { button: 'right' });
    expect(menus).toHaveLength(1);
    expect(menus[0]!.event).toBe(seen[0]);
    expect(menus[0]!.event.type).toBe('contextmenu');
  });

  it('opens on Control+Enter on a Mac when the browser sends no contextmenu', async () => {
    platform('MacIntel');
    const { element, menus, presses } = mount();
    element.focus();
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(menus).toHaveLength(0);
    await vi.waitFor(() => expect(menus).toHaveLength(1));
    expect(menus[0]).toMatchObject({ pointerType: 'keyboard', x: 100, y: 20 });
    expect(presses).toHaveLength(0);
  });

  it('opens once on Control+Enter when the browser sends contextmenu too', async () => {
    platform('MacIntel');
    const { element, menus } = mount();
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    element.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
    );
    await wait(50);
    expect(menus).toHaveLength(1);
    expect(menus[0]!.pointerType).toBe('keyboard');
  });

  it('leaves Control+Enter on a Mac to a handler that took it', async () => {
    platform('MacIntel');
    const { element, menus } = mount();
    // A message field that sends on Control+Enter.
    const field = document.createElement('textarea');
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.ctrlKey) event.preventDefault();
    });
    element.append(field);
    field.focus();
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    await wait(50);
    expect(menus).toHaveLength(0);
    // A handler that runs after this one, too.
    window.addEventListener('keydown', (event) => event.preventDefault(), {
      once: true,
    });
    element.focus();
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    await wait(50);
    expect(menus).toHaveLength(0);
  });

  it('ignores Control+Enter off a Mac', async () => {
    platform('Win32');
    const { element, menus } = mount();
    element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        ctrlKey: true,
        bubbles: true,
      }),
    );
    await wait(50);
    expect(menus).toHaveLength(0);
  });

  it('opens on a long touch on iOS, and the release doesn’t press', async () => {
    platform('iPhone', 5);
    const { element, menus, presses, pressEnds } = mount();
    const rect = element.getBoundingClientRect();
    touch(element, 'pointerdown', rect.left + 50, rect.top + 15);
    await wait(300);
    expect(menus).toHaveLength(0);
    await vi.waitFor(() => expect(menus).toHaveLength(1), { timeout: 2000 });
    // The press ended as the menu opened, before the finger lifts.
    expect(pressEnds).toHaveLength(1);
    expect(menus[0]).toMatchObject({ pointerType: 'touch' });
    expect(menus[0]!.x).toBeCloseTo(50, 0);
    expect(menus[0]!.y).toBeCloseTo(15, 0);
    touch(element, 'pointerup', rect.left + 50, rect.top + 15);
    const click = new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      detail: 1,
    });
    element.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    await wait(150);
    expect(presses).toHaveLength(0);
    // The next tap presses as usual.
    element.click();
    expect(presses).toHaveLength(1);
  });

  it('gives up a touch that drags or lifts before the delay on iOS', async () => {
    platform('iPhone', 5);
    const { element, menus } = mount();
    const rect = element.getBoundingClientRect();
    touch(element, 'pointerdown', rect.left + 50, rect.top + 15);
    touch(element, 'pointermove', rect.left + 70, rect.top + 15);
    await wait(650);
    expect(menus).toHaveLength(0);
    touch(element, 'pointerup', rect.left + 70, rect.top + 15);
    touch(element, 'pointerdown', rect.left + 50, rect.top + 15);
    await wait(200);
    touch(element, 'pointerup', rect.left + 50, rect.top + 15);
    await wait(450);
    expect(menus).toHaveLength(0);
  });

  it('starts no hold in a text field, or on a pointerdown taken first', async () => {
    platform('iPhone', 5);
    const { element, menus } = mount();
    const field = document.createElement('input');
    const handle = document.createElement('span');
    handle.textContent = '⋮';
    handle.addEventListener('pointerdown', (event) => event.preventDefault());
    element.append(field, handle);
    for (const inner of [field, handle]) {
      const rect = inner.getBoundingClientRect();
      touch(inner, 'pointerdown', rect.left + 2, rect.top + 2);
      await wait(650);
      touch(inner, 'pointerup', rect.left + 2, rect.top + 2);
    }
    expect(menus).toHaveLength(0);
  });

  it('waits for the browser’s own contextmenu after a long touch off iOS', async () => {
    platform('Linux armv8l', 5);
    const { element, menus } = mount();
    const rect = element.getBoundingClientRect();
    touch(element, 'pointerdown', rect.left + 50, rect.top + 15);
    await wait(650);
    expect(menus).toHaveLength(0);
    touch(element, 'pointerup', rect.left + 50, rect.top + 15);
  });

  it('leaves a contextmenu a nested element took to it', async () => {
    const { element, menus } = mount();
    const inner = document.createElement('span');
    inner.textContent = 'Owner';
    element.append(inner);
    inner.addEventListener('contextmenu', (event) => event.preventDefault());
    await userEvent.click(inner, { button: 'right' });
    expect(menus).toHaveLength(0);
  });
});

describe('createItemContextMenu', () => {
  it('reports the item whose menu was asked for, and skips a disabled one', async () => {
    const list = document.createElement('ul');
    list.innerHTML = `
      <li data-key="draft">Draft</li>
      <li data-key="locked">Locked</li>`;
    document.body.append(list);
    const opened: string[] = [];
    const instance = createInstance(rows, {
      props: {
        onContextMenu: (detail: { key: string }) => opened.push(detail.key),
      },
    });
    const binder = createBinder(instance, { host: document.body });
    binder.attach('root', list);
    for (const row of list.querySelectorAll<HTMLElement>('li')) {
      binder.attachItem('row', row.dataset.key!, row);
    }
    instance.start();
    binder.start();
    stops.push(() => {
      binder.stop();
      instance.stop();
    });
    const prevented = watchDefault();
    await userEvent.click(list.querySelector('[data-key="draft"]')!, {
      button: 'right',
    });
    await userEvent.click(list.querySelector('[data-key="locked"]')!, {
      button: 'right',
    });
    expect(opened).toEqual(['draft']);
    expect(prevented).toEqual([true, false]);
  });
});
