import { describe, expect, it } from 'vitest';

import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import { tree } from './tree';

const FILES = [
  {
    key: 'docs',
    textValue: 'Docs',
    items: [
      { key: 'guide', textValue: 'Guide' },
      { key: 'api', textValue: 'API' },
    ],
  },
  {
    key: 'src',
    textValue: 'Src',
    items: [
      { key: 'index', textValue: 'Index' },
      { key: 'lib', textValue: 'Lib', items: [] },
    ],
  },
  { key: 'readme', textValue: 'Readme', href: '/readme' },
];

const FILTERS = [
  {
    key: 'fruit',
    textValue: 'Fruit',
    items: [
      { key: 'apple', textValue: 'Apple' },
      { key: 'banana', textValue: 'Banana' },
      { key: 'cherry', textValue: 'Cherry', isDisabled: true },
    ],
  },
  { key: 'leek', textValue: 'Leek' },
];

const files = (props: Record<string, unknown> = {}) =>
  createInstance(tree, { props: { items: FILES, ...props } as never });

const filters = (props: Record<string, unknown> = {}) =>
  createInstance(tree, {
    props: { items: FILTERS, isCheckable: true, ...props } as never,
  });

describe('rows', () => {
  it('are treeitems with their level and place, hidden under a closed branch', () => {
    const files_ = files({ defaultExpandedKeys: ['docs'] });
    expect(files_.connect().root.attrs).toMatchObject({ role: 'tree' });
    expect(files_.connectItem('item', 'api').attrs).toMatchObject({
      role: 'treeitem',
      'aria-level': '2',
      'aria-posinset': '2',
      'aria-setsize': '2',
      hidden: undefined,
    });
    expect(files_.connectItem('item', 'docs').attrs).toMatchObject({
      'aria-expanded': 'true',
      'data-branch': '',
      'data-expanded': '',
    });
    expect(files_.connectItem('item', 'index').attrs.hidden).toBe('');
    // Children not loaded yet: a branch all the same.
    expect(files_.connectItem('item', 'lib').attrs['aria-expanded']).toBe(
      'false',
    );
    expect(files_.connectItem('item', 'guide').style).toEqual({
      '--tree-level': '2',
    });
    expect(files_.getState().visibleKeys).toEqual([
      'docs',
      'guide',
      'api',
      'src',
      'readme',
    ]);
  });

  it('write a link’s href, and none while it is disabled', () => {
    expect(files().connectItem('item', 'readme').attrs).toMatchObject({
      href: '/readme',
      'data-link': '',
    });
    expect(
      files({ disabledKeys: ['readme'] }).connectItem('item', 'readme').attrs
        .href,
    ).toBeUndefined();
  });

  it('read aria-selected only with a selection mode, never on a link', () => {
    expect(
      files().connectItem('item', 'docs').attrs['aria-selected'],
    ).toBeUndefined();
    const selecting = files({ selectionMode: 'single' });
    expect(selecting.connectItem('item', 'docs').attrs['aria-selected']).toBe(
      'false',
    );
    expect(
      selecting.connectItem('item', 'readme').attrs['aria-selected'],
    ).toBeUndefined();
  });

  it('have no tab stop in a disabled tree', () => {
    const disabled = files({ isDisabled: true });
    expect(disabled.connect().root.attrs.tabindex).toBeUndefined();
    expect(disabled.connectItem('item', 'docs').attrs).toMatchObject({
      tabindex: undefined,
      'aria-disabled': 'true',
    });
    expect(disabled.getState().focusedKey).toBeNull();
    expect(files().getState().focusedKey).toBe('docs');
  });
});

describe('pressing a row', () => {
  it('selects, then opens a branch, then reports action, with their reasons', () => {
    const order: string[] = [];
    const files_ = files({
      selectionMode: 'single',
      onValueChange: (_value: unknown, change: ChangeDetails) =>
        order.push(`value ${change.reason}`),
      onExpandedKeysChange: (_keys: unknown, change: ChangeDetails) =>
        order.push(`expanded ${change.reason}`),
      onAction: (key: string) => order.push(`action ${key}`),
    });
    files_.batch(() => files_.api.activate('docs'));
    expect(order).toEqual(['value option', 'expanded trigger', 'action docs']);
    expect(files_.getState()).toMatchObject({
      value: ['docs'],
      expandedKeys: ['docs'],
    });
  });

  it('keeps a branch as it is with shouldExpandOnPress off', () => {
    const files_ = files({ shouldExpandOnPress: false });
    files_.batch(() => files_.api.activate('docs'));
    expect(files_.getState().expandedKeys).toEqual([]);
  });

  it('refuses a link and a disabled row', () => {
    const actions: string[] = [];
    const files_ = files({
      disabledKeys: ['src'],
      onAction: (key: string) => actions.push(key),
    });
    expect(files_.batch(() => files_.api.activate('readme'))).toBe(false);
    expect(files_.batch(() => files_.api.activate('src'))).toBe(false);
    expect(actions).toEqual([]);
  });

  it('checks a row with a checkbox and leaves its branch alone', () => {
    const changes: [unknown, string][] = [];
    const filters_ = filters({
      onValueChange: (value: unknown, change: ChangeDetails) =>
        changes.push([value, change.reason]),
    });
    // Started, so a change rewrites the rows it shows on.
    filters_.start();
    filters_.batch(() => filters_.api.activate('fruit'));
    expect(changes).toEqual([[['apple', 'banana'], 'press']]);
    expect(filters_.getState().expandedKeys).toEqual([]);
    expect(filters_.connectItem('item', 'fruit').attrs).toMatchObject({
      'aria-checked': 'true',
      'data-selected': '',
    });
    filters_.batch(() => filters_.api.activate('apple'));
    expect(filters_.connectItem('item', 'fruit').attrs).toMatchObject({
      'aria-checked': 'mixed',
      'data-indeterminate': '',
    });
    expect(
      filters_.connectItem('item', 'fruit').attrs['aria-selected'],
    ).toBeUndefined();
    filters_.stop();
  });
});

describe('actions', () => {
  it('expand a row’s closed ancestors, and a branch itself', () => {
    const reasons: string[] = [];
    const files_ = files({
      onExpandedKeysChange: (_keys: unknown, change: ChangeDetails) =>
        reasons.push(change.reason),
    });
    files_.actions.expand('index');
    expect(files_.getState().expandedKeys).toEqual(['src']);
    files_.actions.expand('docs');
    expect(files_.getState().expandedKeys).toEqual(['src', 'docs']);
    expect(reasons).toEqual(['action', 'action']);
  });

  it('collapse one branch or all, and expand every loaded branch', () => {
    const files_ = files();
    files_.actions.expandAll();
    // Lib's children aren't loaded, so opening it would start a load.
    expect(files_.getState().expandedKeys).toEqual(['docs', 'src']);
    files_.actions.collapse('docs');
    expect(files_.getState().expandedKeys).toEqual(['src']);
    files_.actions.collapseAll();
    expect(files_.getState().expandedKeys).toEqual([]);
  });
});

describe('the agent bridge', () => {
  it('replaces the checked rows, cascading as a press does', () => {
    const filters_ = filters({ defaultValue: ['leek'] });
    filters_.batch(() => filters_.api.setChecked(['fruit']));
    expect(filters_.getState().value).toEqual(['apple', 'banana']);
    filters_.batch(() => filters_.api.setChecked(['apple', 'leek']));
    expect(filters_.getState().value).toEqual(['apple', 'leek']);
    expect(() => filters_.api.setChecked(['cherry'])).toThrow(/disabled/);
  });

  it('keeps a disabled row checked, and checks by the strategy', () => {
    const filters_ = filters({
      checkStrategy: 'trunk',
      defaultValue: ['cherry'],
    });
    filters_.batch(() => filters_.api.setChecked(['fruit']));
    // Fruit stands for its usable rows only, so Cherry is listed too.
    expect(filters_.getState().value).toEqual(['fruit', 'cherry']);
    filters_.batch(() => filters_.api.setChecked(['leek']));
    expect(filters_.getState().value).toEqual(['cherry', 'leek']);
  });

  it('selects only what a person could', () => {
    const files_ = files({ selectionMode: 'multiple' });
    files_.batch(() => files_.api.setValue(['guide', 'index']));
    expect(files_.getState().value).toEqual(['guide', 'index']);
    expect(() => files_.api.setValue(['readme'])).toThrow(/link/);
    expect(() => files().api.setValue(['docs'])).toThrow(/selects no rows/);
  });
});
