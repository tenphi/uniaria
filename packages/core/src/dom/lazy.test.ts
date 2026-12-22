import { describe, expect, it, vi } from 'vitest';

import { lazy, lazyHandlers } from './lazy';
import type { DomHandlers, InteractionContext } from './types';

const ctx = { batch: (run: () => void) => run() } as InteractionContext;

describe('lazy', () => {
  it('makes the value once, when it is first needed', () => {
    const make = vi.fn(() => ({ size: 1 }));
    const value = lazy(make);
    expect(value.made()).toBeUndefined();
    expect(make).not.toHaveBeenCalled();
    expect(value.get()).toBe(value.get());
    expect(value.made()).toBe(value.get());
    expect(make).toHaveBeenCalledTimes(1);
  });
});

describe('lazyHandlers', () => {
  const click = new Event('click') as PointerEvent;

  it('makes the handlers with the first event', () => {
    const onClick = vi.fn();
    const made = lazy((): DomHandlers => ({ click: onClick }));
    const handlers = lazyHandlers(['click'])(ctx, made.get);
    expect(Object.keys(handlers)).toEqual(['click']);
    expect(made.made()).toBeUndefined();
    handlers.click!(click);
    expect(onClick.mock.calls[0]![0]).toBe(click);
  });

  it('throws in development for a type nothing would listen for', () => {
    const handlers = lazyHandlers(['click'])(ctx, () => ({
      click: () => undefined,
      keydown: () => undefined,
    }));
    expect(() => handlers.click!(click)).toThrow('doesn\'t list "keydown"');
  });
});
