import { describe, expect, it, vi } from 'vitest';

import type { Ref } from 'react';

import { mergeProps } from './merge-props';

/** A forwarded ref nobody passed, typed as React types one. */
const none = null as Ref<unknown>;

/** A stand-in for an event: what `mergeProps` reads is `defaultPrevented`. */
function fakeEvent() {
  return {
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

describe('mergeProps', () => {
  it('runs the later handler first, then the earlier one', () => {
    const calls: string[] = [];
    const merged = mergeProps(
      { onKeyDown: (_event: unknown) => calls.push('part') },
      { onKeyDown: (_event: unknown) => calls.push('own') },
    );
    merged.onKeyDown(fakeEvent());
    expect(calls).toEqual(['own', 'part']);
  });

  it('skips the earlier handlers once one prevents the default', () => {
    const part = vi.fn();
    const merged = mergeProps(
      { onKeyDown: part },
      {
        onKeyDown: (event: { preventDefault(): void }) =>
          event.preventDefault(),
      },
    );
    merged.onKeyDown(fakeEvent());
    expect(part).not.toHaveBeenCalled();
  });

  it('chains handlers across more than two props, last first', () => {
    const calls: string[] = [];
    const merged = mergeProps(
      { onClick: (_event: unknown) => calls.push('a') },
      { onClick: (_event: unknown) => calls.push('b') },
      { onClick: (_event: unknown) => calls.push('c') },
    );
    merged.onClick(fakeEvent());
    expect(calls).toEqual(['c', 'b', 'a']);
  });

  it('joins class names and merges styles', () => {
    expect(
      mergeProps(
        { className: 'part', style: { color: 'red', '--x': '1' } },
        { className: 'own', style: { color: 'blue' } },
      ),
    ).toEqual({
      className: 'part own',
      style: { color: 'blue', '--x': '1' },
    });
  });

  it('lets a later value win, but never an undefined one', () => {
    expect(
      mergeProps(
        { id: 'part', title: 'Part', 'aria-label': 'Save' },
        { id: 'own', title: undefined },
      ),
    ).toEqual({ id: 'own', title: 'Part', 'aria-label': 'Save' });
  });

  it('keeps a handler that only one side has', () => {
    const part = vi.fn();
    const merged = mergeProps({ onClick: part }, { className: 'own' });
    expect(merged.onClick).toBe(part);
  });

  it('combines refs into one that keeps its identity while both do', () => {
    const part = vi.fn();
    const own = { current: null as unknown };
    const first = mergeProps({ ref: part }, { ref: own });
    const second = mergeProps({ ref: part }, { ref: own });
    expect(first.ref).toBe(second.ref);

    const element = {};
    (first.ref as (value: unknown) => void)(element);
    expect(part).toHaveBeenCalledWith(element);
    expect(own.current).toBe(element);

    (first.ref as (value: unknown) => void)(null);
    expect(part).toHaveBeenLastCalledWith(null);
    expect(own.current).toBe(null);
  });

  it('calls a ref cleanup instead of the ref with null', () => {
    const part = vi.fn();
    const cleanup = vi.fn();
    const own = vi.fn(() => cleanup);
    const { ref } = mergeProps({ ref: part }, { ref: own });

    (ref as (value: unknown) => void)({});
    (ref as (value: unknown) => void)(null);
    expect(cleanup).toHaveBeenCalledOnce();
    expect(own).toHaveBeenCalledOnce();
    expect(part).toHaveBeenLastCalledWith(null);
  });

  it('keeps the same ref when both sides pass it', () => {
    const ref = vi.fn();
    expect(mergeProps({ ref }, { ref }).ref).toBe(ref);
  });

  it('keeps the other ref, unchanged, when one side passes null', () => {
    const callback = vi.fn();
    const object = { current: null as unknown };
    for (const ref of [callback, object]) {
      expect(mergeProps({ ref }, { ref: none }).ref).toBe(ref);
      expect(mergeProps({ ref: none }, { ref }).ref).toBe(ref);
    }
    expect(mergeProps({ ref: none }, { ref: none }).ref).toBe(null);
  });

  it('keeps the cached pair when a null ref sits between them', () => {
    const part = vi.fn();
    const own = { current: null as unknown };
    const pair = mergeProps({ ref: part }, { ref: own }).ref;
    expect(mergeProps({ ref: part }, { ref: none }, { ref: own }).ref).toBe(
      pair,
    );
    expect(mergeProps({ ref: none }, { ref: part }, { ref: own }).ref).toBe(
      pair,
    );
  });
});
