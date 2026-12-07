import { describe, expect, it } from 'vitest';

import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import { menuList } from './menu-list';

const VIEW = [
  {
    key: 'sort',
    textValue: 'Sort by',
    selectionMode: 'single',
    items: [
      { key: 'name', textValue: 'Name' },
      { key: 'date', textValue: 'Date' },
    ],
  },
  {
    key: 'show',
    textValue: 'Show',
    selectionMode: 'multiple',
    items: [
      { key: 'hidden', textValue: 'Show hidden files' },
      { key: 'extensions', textValue: 'Show extensions' },
    ],
  },
  { key: 'docs', textValue: 'Docs', href: '/docs' },
  { key: 'rename', textValue: 'Rename', shortcut: 'F2' },
  { key: 'delete', textValue: 'Delete', isDisabled: true },
];

const view = (props: Record<string, unknown> = {}) =>
  createInstance(menuList, { props: { items: VIEW, ...props } as never });

describe('each item is what its group and href make it', () => {
  it('reads radios, checkboxes, links and actions', () => {
    const list = view();
    const roles = Object.fromEntries(
      ['name', 'hidden', 'docs', 'rename', 'delete'].map((key) => [
        key,
        list.connectItem('item', key).attrs.role,
      ]),
    );
    expect(roles).toEqual({
      name: 'menuitemradio',
      hidden: 'menuitemcheckbox',
      docs: 'menuitem',
      rename: 'menuitem',
      delete: 'menuitem',
    });
    expect(list.connectItem('item', 'name').attrs['aria-checked']).toBe(
      'false',
    );
    expect(
      list.connectItem('item', 'rename').attrs['aria-checked'],
    ).toBeUndefined();
    // Its label names it only once rendered, so no reference dangles.
    expect(list.connectItem('group', 'sort').attrs).toMatchObject({
      role: 'group',
      'aria-labelledby': undefined,
    });
  });

  it('writes a link’s href, and none while it is disabled', () => {
    expect(view().connectItem('item', 'docs').attrs.href).toBe('/docs');
    expect(
      view({ disabledKeys: ['docs'] }).connectItem('item', 'docs').attrs.href,
    ).toBeUndefined();
    expect(view().connectItem('item', 'rename').attrs.href).toBeUndefined();
  });

  it('names a shortcut for assistive technology and hides its text', () => {
    const list = view();
    expect(list.connectItem('item', 'rename').attrs['aria-keyshortcuts']).toBe(
      'F2',
    );
    expect(list.connectItem('itemShortcut', 'rename').attrs).toMatchObject({
      'aria-hidden': 'true',
    });
  });

  it('is a menu with every item focusable, disabled ones included', () => {
    const list = view();
    expect(list.connect().root.attrs).toMatchObject({
      role: 'menu',
      'aria-orientation': 'vertical',
    });
    expect(list.connectItem('item', 'delete').attrs['aria-disabled']).toBe(
      'true',
    );
  });
});

describe('running an item', () => {
  it('checks a checkbox and a radio of its group, with their reason', () => {
    const changes: [unknown, ChangeDetails][] = [];
    const actions: string[] = [];
    const list = view({
      defaultValue: ['name'],
      onValueChange: (value: unknown, change: ChangeDetails) =>
        changes.push([value, change]),
      onAction: (key: string) => actions.push(key),
    });
    list.batch(() => list.api.activate('hidden'));
    list.batch(() => list.api.activate('date'));
    expect(list.getState().value).toEqual(['hidden', 'date']);
    list.batch(() => list.api.activate('hidden'));
    expect(list.getState().value).toEqual(['date']);
    expect(changes.map(([, change]) => change.reason)).toEqual([
      'option',
      'option',
      'option',
    ]);
    expect(actions).toEqual(['hidden', 'date', 'hidden']);
  });

  it('keeps a checked radio checked, and keys the menu lacks', () => {
    const changes: unknown[] = [];
    const list = view({
      defaultValue: ['date', 'elsewhere'],
      onValueChange: (value: unknown) => changes.push(value),
    });
    list.batch(() => list.api.activate('date'));
    expect(changes).toEqual([]);
    list.batch(() => list.api.activate('name'));
    expect(list.getState().value).toEqual(['elsewhere', 'name']);
  });

  it('only requests a controlled value', () => {
    const changes: unknown[] = [];
    const list = view({
      value: [],
      onValueChange: (value: unknown) => changes.push(value),
    });
    list.batch(() => list.api.activate('extensions'));
    expect(changes).toEqual([['extensions']]);
    expect(list.getState().value).toEqual([]);
  });

  it('refuses a disabled item, or any item of a disabled list', () => {
    const actions: string[] = [];
    const onAction = (key: string) => actions.push(key);
    const list = view({ onAction });
    expect(list.batch(() => list.api.activate('delete'))).toBe(false);
    const disabled = view({ isDisabled: true, onAction });
    expect(disabled.batch(() => disabled.api.activate('rename'))).toBe(false);
    expect(actions).toEqual([]);
  });

  it('tells its listeners before it reports the action', () => {
    const order: string[] = [];
    const list = view({
      onAction: (key: string) => order.push(`action ${key}`),
    });
    list.api.onRun((ran) =>
      order.push(`ran ${ran.key} ${ran.kind} ${ran.via}`),
    );
    list.batch(() => list.api.activate('rename'));
    list.batch(() => list.api.run('name'));
    expect(order).toEqual([
      'ran rename action press',
      'action rename',
      'ran name radio press',
      'action name',
    ]);
  });
});

it('makes the radios outside groups one set, in the list’s mode', () => {
  const list = createInstance(menuList, {
    props: {
      items: [
        { key: 'small', textValue: 'Small' },
        { key: 'large', textValue: 'Large' },
      ],
      selectionMode: 'single',
      defaultValue: ['small'],
    } as never,
  });
  list.batch(() => list.api.activate('large'));
  expect(list.getState().value).toEqual(['large']);
});
