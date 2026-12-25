import { describe, expect, it, vi } from 'vitest';

import { createBaseStyle } from './base-style';
import { mergePartProps } from './types';

describe('mergePartProps', () => {
  it('merges attrs, both styles and properties, later values winning', () => {
    const first = createBaseStyle({ display: 'flex' });
    const last = createBaseStyle({ display: 'grid' });
    const merged = mergePartProps(
      {
        attrs: { tabindex: '-1', role: 'list' },
        style: { '--a': '1' },
        baseStyle: first,
        properties: { value: 'a' },
      },
      { attrs: { role: 'menubar', 'aria-label': undefined } },
      {
        attrs: {},
        style: { '--b': '2' },
        baseStyle: last,
        properties: { checked: true },
      },
    );
    expect(merged).toEqual({
      attrs: { tabindex: '-1', role: 'menubar', 'aria-label': undefined },
      style: { '--a': '1', '--b': '2' },
      baseStyle: last,
      properties: { value: 'a', checked: true },
    });
  });

  it('runs every handler for an event, in argument order', () => {
    const calls: string[] = [];
    const merged = mergePartProps(
      { attrs: {}, on: { keydown: () => calls.push('first') } },
      {
        on: {
          keydown: () => calls.push('second'),
          focusin: () => calls.push('focus'),
        },
      },
    );
    merged.on?.keydown?.({} as KeyboardEvent);
    merged.on?.focusin?.({} as FocusEvent);
    expect(calls).toEqual(['first', 'second', 'focus']);
  });

  it('leaves out what no part has', () => {
    expect(mergePartProps({ attrs: { role: 'grid' } })).toEqual({
      attrs: { role: 'grid' },
    });
    expect(mergePartProps()).toEqual({ attrs: {} });
  });

  it('copies, so the parts are never changed', () => {
    const first = { attrs: { role: 'list' }, on: { click: vi.fn() } };
    mergePartProps(first, {
      attrs: { role: 'menubar' },
      on: { click: vi.fn() },
    });
    expect(first.attrs.role).toBe('list');
  });
});
