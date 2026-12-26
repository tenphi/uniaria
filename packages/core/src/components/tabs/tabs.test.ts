import { describe, expect, it } from 'vitest';

import { changeOf } from '../../dom';
import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import { tabs } from './tabs';

const MANAGERS = [{ key: 'npm' }, { key: 'pnpm' }, { key: 'yarn' }];

const install = (props: Record<string, unknown> = {}) =>
  createInstance(tabs, { props: { items: MANAGERS, ...props } as never });

describe('the tab shown', () => {
  it('is the value while it names an enabled tab, else the first enabled one', () => {
    expect(install().getState().selectedKey).toBe('npm');
    expect(install({ defaultValue: 'yarn' }).getState().selectedKey).toBe(
      'yarn',
    );
    const disabled = install({ value: 'npm', disabledKeys: ['npm'] });
    expect(disabled.getState()).toMatchObject({
      value: 'npm',
      selectedKey: 'pnpm',
    });
    expect(install({ value: 'bun' }).getState().selectedKey).toBe('npm');
  });

  it('is the first tab with every tab disabled, and none without tabs', () => {
    expect(
      install({ disabledKeys: ['npm', 'pnpm', 'yarn'] }).getState().selectedKey,
    ).toBe('npm');
    expect(install({ items: [] }).getState().selectedKey).toBe(null);
  });

  it('is never reported when derived', () => {
    const changes: unknown[] = [];
    const instance = install({
      value: 'yarn',
      onValueChange: (value: unknown) => changes.push(value),
    });
    instance.setProps({
      items: MANAGERS.slice(0, 2),
      value: 'yarn',
      onValueChange: (value: unknown) => changes.push(value),
    } as never);
    instance.sync();
    expect(instance.getState()).toMatchObject({
      value: 'yarn',
      selectedKey: 'npm',
    });
    expect(changes).toEqual([]);
  });
});

describe('choosing a tab', () => {
  it('commits uncontrolled, and reports the reason', () => {
    const details: ChangeDetails[] = [];
    const instance = install({
      onValueChange: (_value: unknown, change: ChangeDetails) =>
        details.push(change),
    });
    instance.batch(() =>
      instance.api.select('pnpm', changeOf('navigation', undefined)),
    );
    expect(instance.getState().value).toBe('pnpm');
    expect(details.map(({ reason }) => reason)).toEqual(['navigation']);
  });

  it('only requests a controlled value', () => {
    const changes: unknown[] = [];
    const instance = install({
      value: 'npm',
      onValueChange: (value: unknown) => changes.push(value),
    });
    expect(instance.batch(() => instance.api.select('yarn', {}))).toBe(false);
    expect(changes).toEqual(['yarn']);
    expect(instance.getState().selectedKey).toBe('npm');
  });

  it('reports nothing for the tab shown, and refuses a disabled one', () => {
    const changes: unknown[] = [];
    const instance = install({
      disabledKeys: ['yarn'],
      onValueChange: (value: unknown) => changes.push(value),
    });
    expect(instance.batch(() => instance.api.select('npm', {}))).toBe(true);
    expect(instance.batch(() => instance.api.select('yarn', {}))).toBe(false);
    expect(changes).toEqual([]);
    const disabled = install({ isDisabled: true });
    expect(disabled.batch(() => disabled.api.select('pnpm', {}))).toBe(false);
  });
});

describe('part props', () => {
  it('names the list by labelledBy without a label part', () => {
    const instance = install({ labelledBy: 'docs-heading', listId: 'pm' });
    const { list, label } = instance.connect();
    expect(list.attrs).toMatchObject({
      id: 'pm',
      role: 'tablist',
      tabindex: '-1',
      'aria-orientation': 'horizontal',
      'aria-labelledby': 'docs-heading',
      'data-orientation': 'horizontal',
    });
    expect(label.attrs.id).toBe(instance.ids.label);
  });

  it('makes item ids from the list id and the encoded key', () => {
    const instance = install({
      items: [{ key: 'yarn berry' }],
      listId: 'pm',
    });
    expect(instance.connectItem('tab', 'yarn berry').attrs.id).toBe(
      'pm-tab-yarn%20berry',
    );
    expect(instance.connectItem('panel', 'yarn berry').attrs.id).toBe(
      'pm-panel-yarn%20berry',
    );
  });

  it('shows one panel, the shown tab is the tab stop, and no reference points at nothing', () => {
    const instance = install({ defaultValue: 'pnpm' });
    const tab = (key: string) => instance.connectItem('tab', key).attrs;
    const panel = (key: string) => instance.connectItem('panel', key).attrs;
    expect(tab('pnpm')).toMatchObject({
      role: 'tab',
      'aria-selected': 'true',
      tabindex: '0',
      'data-selected': '',
    });
    expect(tab('npm')).toMatchObject({
      'aria-selected': 'false',
      tabindex: '-1',
    });
    // Without elements, neither refers to the other.
    expect(tab('pnpm')['aria-controls']).toBeUndefined();
    expect(panel('pnpm')['aria-labelledby']).toBeUndefined();
    expect(panel('pnpm')).toMatchObject({
      role: 'tabpanel',
      tabindex: '0',
      hidden: undefined,
    });
    expect(panel('npm')).toMatchObject({ hidden: '', tabindex: undefined });
  });

  it('leaves a panel alone while its key is no tab', () => {
    const instance = install({ items: [] });
    expect(instance.connectItem('panel', 'npm').attrs).toEqual({
      'data-element': 'Panel',
    });
  });

  it('disables every tab and marks every part when Tabs is disabled', () => {
    const instance = install({ isDisabled: true });
    expect(instance.connect().root.attrs['data-disabled']).toBe('');
    expect(instance.connectItem('tab', 'npm').attrs).toMatchObject({
      'aria-disabled': 'true',
      tabindex: '-1',
      'data-disabled': '',
    });
    expect(instance.connectItem('panel', 'npm').attrs).toMatchObject({
      hidden: undefined,
      'data-disabled': '',
    });
    expect(instance.getState().focusedKey).toBe(null);
  });
});

describe('link tabs', () => {
  const ROUTES = [
    { key: 'npm', href: '/install/npm' },
    { key: 'pnpm', href: '/install/pnpm' },
    { key: 'yarn' },
  ];

  it('writes an item href on its tab, with data-link and no type', () => {
    const instance = install({ items: ROUTES });
    const link = instance.connectItem('tab', 'npm').attrs;
    expect(link).toMatchObject({
      role: 'tab',
      href: '/install/npm',
      'data-link': '',
    });
    // Not even `undefined`, which would remove one of the consumer's.
    expect('type' in link).toBe(false);
    const plain = instance.connectItem('tab', 'yarn').attrs;
    expect('href' in plain).toBe(false);
    expect(plain['data-link']).toBeUndefined();
  });

  it('removes the href of a disabled link tab', () => {
    const instance = install({ items: ROUTES, disabledKeys: ['pnpm'] });
    expect(instance.connectItem('tab', 'pnpm').attrs).toMatchObject({
      href: undefined,
      'aria-disabled': 'true',
      'data-link': '',
    });
  });

  it('reads the address through getHref', () => {
    const instance = install({
      items: [{ key: 'npm', path: '/npm' }],
      getHref: (item: { path: string }) => item.path,
    });
    expect(instance.connectItem('tab', 'npm').attrs.href).toBe('/npm');
  });
});

describe('find in page', () => {
  it('hides panels plainly until a panel tells whether the browser can find', () => {
    const instance = install({ isFindable: true });
    expect(instance.connectItem('panel', 'pnpm').attrs.hidden).toBe('');
    expect(instance.connectItem('panel', 'npm').attrs.hidden).toBeUndefined();
  });
});

describe('the selection indicator', () => {
  it('writes no variables before measuring, and no direction before a change', () => {
    const { root, list } = install().connect();
    expect(list.attrs['data-measured']).toBeUndefined();
    expect(list.attrs['data-activation-direction']).toBe('none');
    expect(root.attrs['data-activation-direction']).toBe('none');
    expect(list.style).toEqual({
      '--tabs-indicator-start': undefined,
      '--tabs-indicator-end': undefined,
      '--tabs-indicator-top': undefined,
      '--tabs-indicator-bottom': undefined,
      '--tabs-indicator-width': undefined,
      '--tabs-indicator-height': undefined,
    });
  });
});
