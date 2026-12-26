/**
 * State that is current at once and told later (`shouldTellLater`, #633).
 */

import { describe, expect, it, vi } from 'vitest';

import { defineBehavior } from './define';
import { createInstance } from './instance';
import { bindable } from './schema';

const watched = vi.fn();
const list = defineBehavior({
  name: 'list',
  parts: ['root'],
  props: { value: bindable(0) },
  events: {},
  setup(ctx) {
    const items = ctx.state<readonly string[]>([], { shouldTellLater: true });
    const count = ctx.state(0);
    ctx.watch(items.get, watched);
    return {
      items: items.get,
      count: count.get,
      add: (item: string) => items.set([...items.get(), item]),
      increment: () => count.set(count.get() + 1),
      setValue: (value: number) => ctx.props.value.set(value),
    };
  },
  expose: ({ api, props }) => ({
    items: api.items(),
    count: api.count(),
    value: props.value.get(),
  }),
  connect: ({ api }) => ({
    root: { attrs: { 'data-items': api.items().join(' ') } },
  }),
});

function setup(props: { value?: number; onValueChange?: () => void } = {}) {
  watched.mockClear();
  const instance = createInstance(list, { props });
  instance.start();
  /** What a follower reads each time it is told. */
  const heard: string[] = [];
  instance.subscribe(() => {
    const { items, count } = instance.getState();
    heard.push(`${items.join('')}${count}`);
  });
  return { instance, api: instance.api, heard };
}

describe('state told later', () => {
  it('is current at once, the same object each time, and told once', async () => {
    const { instance, api, heard } = setup();
    for (const item of ['a', 'b', 'c']) {
      api.add(item);
      const state = instance.getState();
      expect(state.items.at(-1)).toBe(item);
      expect(instance.getState()).toBe(state);
    }
    expect(instance.connect().root.attrs!['data-items']).toBe('a b c');
    expect(heard).toEqual([]);
    expect(watched).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(heard).toEqual(['abc0']);
    expect(watched).toHaveBeenCalledTimes(1);
    expect(watched).toHaveBeenCalledWith(['a', 'b', 'c'], []);
  });

  it('is told with another change, which then is all', async () => {
    const { api, heard } = setup();
    api.add('a');
    api.increment();
    expect(heard).toEqual(['a1']);
    await Promise.resolve();
    expect(heard).toEqual(['a1']);
    expect(watched).toHaveBeenCalledTimes(1);
  });

  it('is told once more for what came after that change', async () => {
    const { api, heard } = setup();
    api.add('a');
    api.increment();
    api.add('b');
    await Promise.resolve();
    expect(heard).toEqual(['a1', 'ab1']);
  });

  it('waits past the batch it was set in, unless that changed more', async () => {
    const { instance, api, heard } = setup();
    instance.batch(() => {
      api.add('a');
      api.add('b');
    });
    expect(heard).toEqual([]);
    await Promise.resolve();
    expect(heard).toEqual(['ab0']);
    instance.batch(() => {
      api.increment();
      api.add('c');
    });
    expect(heard).toEqual(['ab0', 'abc1']);
    await Promise.resolve();
    expect(heard).toEqual(['ab0', 'abc1']);
  });

  it('tells nobody once stopped, and what is left at the next start', async () => {
    const { instance, api, heard } = setup();
    api.add('a');
    instance.stop();
    await Promise.resolve();
    expect(heard).toEqual([]);
    expect(watched).not.toHaveBeenCalled();
    expect(instance.getState().items).toEqual(['a']);
    instance.start();
    expect(heard).toEqual(['a0']);
    await Promise.resolve();
    expect(heard).toEqual(['a0']);
  });

  it('is told once when it stops and starts again at once, as in Strict Mode', async () => {
    const { instance, api, heard } = setup();
    api.add('a');
    instance.stop();
    instance.start();
    await Promise.resolve();
    expect(heard).toEqual(['a0']);
  });

  it('is right before a start, as on a server', () => {
    const instance = createInstance(list);
    instance.api.add('a');
    expect(instance.getState().items).toEqual(['a']);
    expect(instance.connect().root.attrs!['data-items']).toBe('a');
  });

  it('leaves a bindable and its change event at once', () => {
    const onValueChange = vi.fn();
    const own = setup({ onValueChange });
    own.api.add('a');
    own.api.setValue(1);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(own.heard).toEqual(['a0']);
    expect(own.instance.getState().value).toBe(1);
    const controlled = setup({ value: 5, onValueChange });
    controlled.api.setValue(6);
    expect(onValueChange).toHaveBeenCalledTimes(2);
    expect(controlled.instance.getState().value).toBe(5);
  });
});
