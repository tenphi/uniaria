import { describe, expect, it } from 'vitest';

import { createInstance } from '../../runtime';
import { toolbarLink } from './link';
import { toolbar } from './toolbar';

const make = (props: Record<string, unknown> = {}) =>
  createInstance(toolbar, { props: props as never });

describe('the root', () => {
  it('is a horizontal toolbar by default, with no tabindex', () => {
    const { attrs } = make().connect().root!;
    expect(attrs).toMatchObject({
      role: 'toolbar',
      'aria-orientation': 'horizontal',
      'data-orientation': 'horizontal',
      'data-uni': 'toolbar',
    });
    expect(attrs).not.toHaveProperty('tabindex');
  });

  it('says a vertical orientation, and reads anything else as horizontal', () => {
    const vertical = make({ orientation: 'vertical' }).connect().root!.attrs;
    expect(vertical['aria-orientation']).toBe('vertical');
    expect(vertical['data-orientation']).toBe('vertical');
    const odd = make({ orientation: 'diagonal' });
    expect(odd.connect().root!.attrs['aria-orientation']).toBe('horizontal');
    expect(odd.getState().orientation).toBe('horizontal');
  });

  it('handles keys and focus on the root', () => {
    const { on } = make().connect().root!;
    expect(Object.keys(on ?? {}).sort()).toEqual([
      'focusin',
      'focusout',
      'keydown',
    ]);
  });
});

describe('a toolbar inside another', () => {
  it('becomes a group of it, through the toolbar link', () => {
    const outer = make();
    const inner = make();
    inner.link(outer, toolbarLink);
    inner.sync();
    expect(inner.connect().root!.attrs.role).toBe('group');
    expect(inner.getState()).toEqual({
      orientation: 'horizontal',
      isNested: true,
    });
    expect(outer.getState().isNested).toBe(false);
  });

  it('is a toolbar again once unlinked, or when its link prop is null', () => {
    const outer = make();
    const inner = make();
    inner.link(outer, toolbarLink);
    inner.sync();
    inner.link(undefined, toolbarLink);
    inner.sync();
    expect(inner.connect().root!.attrs.role).toBe('toolbar');
    const alone = make({ toolbar: null });
    alone.link(outer, toolbarLink);
    alone.sync();
    expect(alone.getState().isNested).toBe(false);
  });

  it('gives the components inside its orientation', () => {
    const outer = make({ orientation: 'vertical' });
    expect(outer.api.orientation()).toBe('vertical');
    expect(outer.api.isNested()).toBe(false);
  });
});

describe('the focus action', () => {
  it('is public, and does nothing before the root attaches', () => {
    const instance = make();
    expect(Object.keys(instance.actions)).toEqual(['focus']);
    expect(() => instance.actions.focus()).not.toThrow();
  });
});
