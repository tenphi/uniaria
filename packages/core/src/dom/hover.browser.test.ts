import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createInstance, defineBehavior, prop } from '../runtime';
import { createHostBinder } from './host-binder';
import { createHover, createItemHover } from './hover';
import { createItemPress } from './press';
import { mergePartProps } from './types';

const hoverable = defineBehavior({
  name: 'hoverable',
  parts: ['root'],
  props: { isDisabled: prop(false) },
  setup(ctx) {
    return createHover(ctx, { part: 'root', isDisabled: ctx.props.isDisabled });
  },
  expose: ({ api }) => ({ isHovered: api.isHovered() }),
  connect: ({ api }) => ({
    root: {
      attrs: { 'data-hovered': api.isHovered() ? '' : undefined },
      on: api.handlers,
    },
  }),
});

function mount(props: { isDisabled?: boolean } = {}) {
  const host = document.createElement('div');
  host.innerHTML =
    '<div data-uni="hoverable" style="height: 40px">Hover <b>me</b></div>' +
    '<div id="outside" style="height: 40px">Outside</div>';
  document.body.append(host);
  const root = host.querySelector<HTMLElement>('[data-uni="hoverable"]')!;
  const outside = host.querySelector<HTMLElement>('#outside')!;
  const instance = createInstance(hoverable, { props });
  const binder = createHostBinder(instance, host);
  binder.attach('root', root);
  instance.start();
  binder.start();
  const isHovered = () => instance.getState().isHovered;
  return { root, outside, instance, isHovered };
}

function enter(target: Element, pointerType = 'mouse') {
  target.dispatchEvent(new PointerEvent('pointerenter', { pointerType }));
}

function over(target: Element) {
  target.dispatchEvent(
    new PointerEvent('pointerover', { pointerType: 'mouse', bubbles: true }),
  );
}

function leave(target: Element, pointerType = 'mouse') {
  target.dispatchEvent(new PointerEvent('pointerleave', { pointerType }));
}

let x = 0;

/** A move that did move the pointer: a resting one stays where it was. */
function move(target: Element, pointerType = 'mouse') {
  target.dispatchEvent(
    new PointerEvent('pointermove', {
      pointerType,
      bubbles: true,
      screenX: ++x,
      movementX: 1,
    }),
  );
}

function touch(target: Element) {
  target.dispatchEvent(
    new PointerEvent('pointerover', { pointerType: 'touch', bubbles: true }),
  );
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('createHover', () => {
  it('ignores touch, and the mouse enter iOS emulates after a tap', () => {
    const { root, isHovered } = mount();
    // A second back, so the real clock is past the window once restored.
    let now = performance.now() - 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);

    enter(root, 'touch');
    expect(isHovered()).toBe(false);

    root.dispatchEvent(
      new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }),
    );
    now += 100;
    enter(root);
    expect(isHovered()).toBe(false);

    now += 400;
    enter(root);
    expect(isHovered()).toBe(true);
  });

  it('hovers for pen as well as mouse', () => {
    const { root, isHovered } = mount();
    enter(root, 'pen');
    expect(isHovered()).toBe(true);
  });

  it('never starts while disabled, and ends when disabled', () => {
    const { root, instance, isHovered } = mount({ isDisabled: true });
    enter(root);
    expect(isHovered()).toBe(false);

    instance.setProps({ isDisabled: false });
    instance.sync();
    enter(root);
    expect(isHovered()).toBe(true);
    expect(root.hasAttribute('data-hovered')).toBe(true);

    instance.setProps({ isDisabled: true });
    instance.sync();
    expect(isHovered()).toBe(false);
    expect(root.hasAttribute('data-hovered')).toBe(false);
  });

  it('ends when the pointer is over something outside without a leave', () => {
    const { root, outside, isHovered } = mount();
    enter(root);
    over(root.querySelector('b')!);
    expect(isHovered()).toBe(true);

    over(outside);
    expect(isHovered()).toBe(false);
  });

  it('ends when the instance stops', () => {
    const { root, instance, isHovered } = mount();
    enter(root);
    instance.stop();
    expect(isHovered()).toBe(false);
  });

  it('comes back as the mouse moves on after a tap on the part itself', () => {
    const { root, isHovered } = mount();
    enter(root);
    touch(root);
    leave(root, 'touch');
    expect(isHovered()).toBe(false);
    move(root);
    expect(isHovered()).toBe(true);
    leave(root);
    expect(isHovered()).toBe(false);
  });

  it('comes back as the mouse moves on after a touch elsewhere', () => {
    const { root, outside, isHovered } = mount();
    enter(root);
    touch(outside);
    expect(isHovered()).toBe(false);
    move(root, 'touch');
    expect(isHovered()).toBe(false);
    move(root);
    expect(isHovered()).toBe(true);
    over(outside);
    move(root);
    expect(isHovered()).toBe(false);
  });

  // Last: real pointer moves leave the mouse where they end.
  it('follows a real mouse in and out, through child elements', async () => {
    const { root, outside, isHovered } = mount();
    await userEvent.hover(root.querySelector('b')!);
    expect(isHovered()).toBe(true);
    await userEvent.hover(root);
    expect(isHovered()).toBe(true);
    await userEvent.hover(outside);
    expect(isHovered()).toBe(false);
  });
});

/** Items hovered and pressed in one list. */
const hoverableItems = defineBehavior({
  name: 'hoverable-items',
  parts: ['root'],
  itemParts: ['item'],
  props: { disabledKey: prop<string | undefined>(undefined) },
  setup(ctx) {
    const isDisabled = (key: string) => key === ctx.props.disabledKey();
    const press = createItemPress(ctx, { part: 'item', isDisabled });
    const hover = createItemHover(ctx, {
      part: 'item',
      isDisabled,
      presses: [press],
    });
    return { press, hover, writes: [] as string[] };
  },
  expose: ({ api }) => ({ hovered: api.hover.hoveredKey() }),
  connect: () => ({ root: { attrs: {} } }),
  connectItem({ api }, _part, key) {
    api.writes.push(key);
    return mergePartProps(api.hover.itemProps(key), api.press.itemProps(key));
  },
});

function mountItems() {
  const host = document.createElement('div');
  host.innerHTML = ['a', 'b', 'c']
    .map((key) => `<div data-element="Item" data-key="${key}">${key}</div>`)
    .join('');
  document.body.append(host);
  const instance = createInstance(hoverableItems);
  const binder = createHostBinder(instance, host);
  const item = (key: string) =>
    host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
  for (const key of 'abc') binder.attachItem('item', key, item(key));
  instance.start();
  binder.start();
  const hovered = () => instance.getState().hovered;
  return { instance, binder, item, hovered };
}

describe('createItemHover', () => {
  it('hovers one item at a time, and writes only the items it changes', () => {
    const { instance, item, hovered } = mountItems();
    const { writes } = instance.api;
    enter(item('a'));
    expect(hovered()).toBe('a');
    expect(item('a').dataset.hovered).toBe('');
    writes.length = 0;
    leave(item('a'));
    enter(item('b'), 'pen');
    expect(item('a').dataset.hovered).toBeUndefined();
    expect(item('b').dataset.hovered).toBe('');
    expect(new Set(writes)).toEqual(new Set(['a', 'b']));
  });

  it('ignores touch, and an item that is disabled', () => {
    const { instance, item, hovered } = mountItems();
    enter(item('a'), 'touch');
    expect(hovered()).toBe(null);
    enter(item('a'));
    instance.setProps({ disabledKey: 'a' });
    instance.sync();
    expect(hovered()).toBe(null);
    enter(item('a'));
    expect(hovered()).toBe(null);
  });

  it('comes back as the mouse moves on after a tap on the item itself', () => {
    const { item, hovered } = mountItems();
    enter(item('a'));
    touch(item('a'));
    leave(item('a'), 'touch');
    expect(hovered()).toBe(null);
    move(item('a'));
    expect(hovered()).toBe('a');
    leave(item('a'));
    expect(hovered()).toBe(null);
  });

  it('ends with a touch elsewhere, until the mouse moves on', () => {
    const { instance, item, hovered } = mountItems();
    enter(item('a'));
    over(item('b'));
    expect(hovered()).toBe('a');
    touch(item('a'));
    expect(hovered()).toBe('a');
    touch(item('b'));
    expect(hovered()).toBe(null);
    move(item('a'), 'touch');
    expect(hovered()).toBe(null);
    move(item('a'));
    expect(hovered()).toBe('a');
    // Only while nothing else is hovered since.
    touch(item('c'));
    enter(item('b'));
    move(item('a'));
    expect(hovered()).toBe('b');
    touch(item('c'));
    instance.stop();
    move(item('b'));
    expect(hovered()).toBe(null);
  });

  it('ends when the item unmounts under a resting pointer', () => {
    const { binder, item, hovered } = mountItems();
    enter(item('a'));
    binder.attachItem('item', 'a', null);
    expect(hovered()).toBe(null);
  });

  it('hovers nothing a pressing pointer crosses', () => {
    const { item, hovered } = mountItems();
    enter(item('a'));
    item('a').dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
      }),
    );
    leave(item('a'));
    enter(item('b'));
    expect(hovered()).toBe(null);
    enter(item('a'));
    expect(hovered()).toBe('a');
    document.dispatchEvent(
      new PointerEvent('pointerup', { button: 0, pointerId: 1 }),
    );
    leave(item('a'));
    enter(item('b'));
    expect(hovered()).toBe('b');
  });
});
