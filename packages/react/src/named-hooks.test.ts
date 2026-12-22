import { describe, expect, it } from 'vitest';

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
  checkbox: () => import('./checkbox'),
  'checkbox-group': () => import('./checkbox-group'),
  switch: () => import('./switch'),
  radio: () => import('./radio'),
  'radio-group': () => import('./radio-group'),
  dialog: () => import('./dialog'),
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
  'tag-group': () => import('./tag-group'),
  'toast-region': () => import('./toast-region'),
  'tag-field': () => import('./tag-field'),
  tree: () => import('./tree'),
};

const pascal = (subpath: string) =>
  subpath.replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase());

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
});
