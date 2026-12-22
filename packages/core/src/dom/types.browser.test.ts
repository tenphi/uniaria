import { describe, expect, it, vi } from 'vitest';

import { createInstance, defineBehavior } from '../runtime';
import {
  followItems,
  mergeHandlers,
  mergePartProps,
  partEffect,
  partHandlers,
} from './types';

function probe() {
  const calls: string[] = [];
  const definition = defineBehavior({
    name: 'probe',
    parts: ['root'],
    props: {},
    setup(ctx) {
      partEffect(ctx, 'root', (element) => {
        calls.push(`run ${element.id}`);
        return () => calls.push(`clean ${element.id}`);
      });
      return {};
    },
    expose: () => ({}),
    connect: () => ({ root: { attrs: {} } }),
  });
  return { instance: createInstance(definition), calls };
}

function element(id: string): HTMLElement {
  const div = document.createElement('div');
  div.id = id;
  return div;
}

describe('partEffect', () => {
  it('runs with the part element while started, and again for a new one', () => {
    const { instance, calls } = probe();
    const a = element('a');
    const b = element('b');

    instance.attach('root', a);
    expect(calls).toEqual([]);
    instance.start();
    expect(calls).toEqual(['run a']);

    instance.attach('root', b);
    instance.attach('root', null);
    instance.attach('root', a);
    expect(calls).toEqual(['run a', 'clean a', 'run b', 'clean b', 'run a']);

    instance.stop();
    instance.attach('root', b);
    expect(calls.slice(5)).toEqual(['clean a']);
    instance.start();
    expect(calls.slice(6)).toEqual(['run b']);
  });

  it('waits for a part that arrives after start', () => {
    const { instance, calls } = probe();
    instance.start();
    expect(calls).toEqual([]);
    instance.attach('root', element('late'));
    expect(calls).toEqual(['run late']);
  });
});

describe('mergeHandlers', () => {
  it('runs every handler for an event type, in order', () => {
    const order: string[] = [];
    const first = vi.fn(() => order.push('first'));
    const second = vi.fn(() => order.push('second'));
    const merged = mergeHandlers(
      { click: first },
      { click: second, keydown: second },
    );
    const event = new PointerEvent('click');
    merged.click!(event);
    expect(order).toEqual(['first', 'second']);
    expect(first).toHaveBeenCalledWith(event);
    expect(merged.keydown).toBe(second);
  });

  it("passes an item's key on, and keeps a single set as it is", () => {
    const keys: string[] = [];
    const click = (_event: Event, key: string) => keys.push(key);
    const on = { click };
    const props = mergePartProps({ on }, { attrs: { id: 'a' }, on });
    props.on!.click!(new PointerEvent('click'), 'a');
    expect(keys).toEqual(['a', 'a']);
    expect(mergePartProps({ on }, { attrs: {} }).on).toBe(on);
    partHandlers(on).click!(new PointerEvent('click'));
    expect(keys).toEqual(['a', 'a', '']);
  });
});

describe('mergePartProps', () => {
  const event = new PointerEvent('click');

  it('makes one set of the same handlers, however often it runs', () => {
    const [first, second, third] = [vi.fn(), vi.fn(), vi.fn()].map((click) => ({
      click,
    }));
    const merge = (id: string) =>
      mergePartProps(
        { on: first! },
        { attrs: { id } },
        { on: second! },
        { on: third! },
      );
    expect(merge('b').on).toBe(merge('a').on);
    merge('a').on!.click!(event);
    for (const { click } of [first!, second!, third!]) {
      expect(click).toHaveBeenCalledTimes(1);
    }
  });

  it('names the item, and keeps the keys of two apart', () => {
    const keys: string[] = [];
    const on = { click: (_event: Event, key: string) => void keys.push(key) };
    const item = (key: string) => ({ key, attrs: {}, on });
    const own = { attrs: {}, on: { click: () => void keys.push('own') } };
    expect(mergePartProps(own)).not.toHaveProperty('key');
    const one = mergePartProps(own, item('a'));
    expect(one.key).toBe('a');
    one.on!.click!(event, one.key);
    const two = mergePartProps(item('a'), item('b'));
    two.on!.click!(event, two.key);
    expect(keys).toEqual(['own', 'a', 'a', 'b']);
  });
});

describe('followItems', () => {
  it('writes only the items a value gains or loses', () => {
    const definition = defineBehavior({
      name: 'followed',
      parts: ['root'],
      itemParts: ['item'],
      props: {},
      setup(ctx) {
        const current = ctx.state<string | null>(null);
        const chosen = ctx.state<readonly string[]>([]);
        followItems(ctx, current.get);
        followItems(ctx, chosen.get);
        return { current, chosen, written: [] as string[] };
      },
      expose: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
      connectItem({ api }, _part, key) {
        api.written.push(key);
        return { attrs: {} };
      },
    });
    const instance = createInstance(definition);
    instance.start();
    const { current, chosen, written } = instance.api;
    const changed = (change: () => void) => {
      for (const key of 'abcd') instance.connectItem('item', key);
      written.length = 0;
      change();
      for (const key of 'abcd') instance.connectItem('item', key);
      return written.join('');
    };
    expect(changed(() => current.set('b'))).toBe('b');
    expect(changed(() => current.set('c'))).toBe('bc');
    expect(changed(() => current.set(null))).toBe('c');
    expect(changed(() => chosen.set(['a', 'b']))).toBe('ab');
    expect(changed(() => chosen.set(['b', 'a', 'd']))).toBe('d');
  });
});
