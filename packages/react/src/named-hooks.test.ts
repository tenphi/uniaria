import { defineBehavior } from '@uniaria/core';
import { select } from '@uniaria/core/select';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { namedHook } from './named-hooks';

/** Each component's entry has a hook and a state hook named after it. */
const ENTRIES = {
  button: () => import('./button'),
  'toggle-button': () => import('./toggle-button'),
  field: () => import('./field'),
  fieldset: () => import('./fieldset'),
  'text-input': () => import('./text-input'),
  'text-field': () => import('./text-field'),
  'number-input': () => import('./number-input'),
  'number-field': () => import('./number-field'),
  'one-time-code-field': () => import('./one-time-code-field'),
  checkbox: () => import('./checkbox'),
  'checkbox-group': () => import('./checkbox-group'),
  switch: () => import('./switch'),
  radio: () => import('./radio'),
  'radio-group': () => import('./radio-group'),
  'color-area': () => import('./color-area'),
  'color-channel-field': () => import('./color-channel-field'),
  'color-field': () => import('./color-field'),
  'color-picker': () => import('./color-picker'),
  'color-slider': () => import('./color-slider'),
  'color-swatch-group': () => import('./color-swatch-group'),
  rating: () => import('./rating'),
  dialog: () => import('./dialog'),
  drawer: () => import('./drawer'),
  popover: () => import('./popover'),
  tooltip: () => import('./tooltip'),
  listbox: () => import('./listbox'),
  select: () => import('./select'),
  autocomplete: () => import('./autocomplete'),
  combobox: () => import('./combobox'),
  form: () => import('./form'),
  tabs: () => import('./tabs'),
  disclosure: () => import('./disclosure'),
  'disclosure-group': () => import('./disclosure-group'),
  slider: () => import('./slider'),
  splitter: () => import('./splitter'),
  toolbar: () => import('./toolbar'),
  'menu-list': () => import('./menu-list'),
  menu: () => import('./menu'),
  'command-list': () => import('./command-list'),
  'command-palette': () => import('./command-palette'),
  'tag-group': () => import('./tag-group'),
  'toast-region': () => import('./toast-region'),
  'file-field': () => import('./file-field'),
  progress: () => import('./progress'),
  meter: () => import('./meter'),
  calendar: () => import('./calendar'),
  'date-input': () => import('./date-input'),
  'date-field': () => import('./date-field'),
  'time-input': () => import('./time-input'),
  'time-field': () => import('./time-field'),
  'date-picker': () => import('./date-picker'),
  'tag-field': () => import('./tag-field'),
  tree: () => import('./tree'),
};

const pascal = (subpath: string) =>
  subpath.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase());

/** What rendering a component that calls `useIt` warns about. */
function warningsOf(useIt: () => unknown): string {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  function It() {
    useIt();
    return null;
  }
  renderToString(createElement(It));
  const warnings = warn.mock.calls.join('\n');
  warn.mockRestore();
  return warnings;
}

describe('named hooks', () => {
  it.each(Object.entries(ENTRIES))(
    '%s has use<Name> and use<Name>State',
    async (subpath, load) => {
      const entry: Record<string, unknown> = await load();
      const name = pascal(subpath);
      expect(entry[`use${name}`]).toBeTypeOf('function');
      expect(entry[`use${name}State`]).toBeTypeOf('function');
      // Named for React DevTools; the state hook is useBehaviorState itself.
      expect((entry[`use${name}`] as { name: string }).name).toBe(`use${name}`);
      expect(Object.keys(entry).sort()).toEqual(
        [`use${name}`, `use${name}State`].sort(),
      );
    },
  );

  it.each(Object.entries(ENTRIES))(
    '%s has the halves of the adapter it needs',
    async (subpath, load) => {
      const entry = (await load()) as unknown as Record<string, () => unknown>;
      expect(warningsOf(entry[`use${pascal(subpath)}`]!)).not.toContain(
        'leaves out',
      );
    },
  );

  it('warns about a half it leaves out', () => {
    expect(warningsOf(namedHook('Select', select))).toContain(
      'select: its hook leaves out',
    );
    // A component another one names as its owner answers for it in the DOM.
    const board = defineBehavior({
      name: 'board',
      parts: ['root'],
      props: {},
      setup: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    expect(warningsOf(namedHook('Board', board))).toBe('');
    defineBehavior({
      name: 'badge',
      parts: ['root'],
      props: {},
      owner: { definition: board, attribute: 'board' },
      setup: () => ({}),
      connect: () => ({ root: { attrs: {} } }),
    });
    expect(warningsOf(namedHook('Board', board))).toContain(
      'board: its hook leaves out',
    );
  });
});
