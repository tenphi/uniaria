import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import { disclosureGroup } from '../disclosure-group/disclosure-group';
import { disclosure } from './disclosure';

type Change = readonly [string, unknown, string];

/** A group and a disclosure per value, linked, with every change recorded. */
function faq(
  groupProps: Record<string, unknown> = {},
  values: readonly string[] = ['shipping', 'returns', 'billing'],
) {
  const log: Change[] = [];
  const group = createInstance(disclosureGroup, {
    props: {
      ...groupProps,
      onValueChange: (value: unknown, change: ChangeDetails) =>
        log.push(['group', value, change.reason]),
    } as never,
  });
  group.start();
  const items = values.map((value) => {
    const item = createInstance(disclosure, {
      props: {
        value,
        onExpandedChange: (isExpanded: boolean, change: ChangeDetails) =>
          log.push([value, isExpanded, change.reason]),
      } as never,
    });
    item.link(group);
    item.sync();
    item.start();
    return item;
  });
  const expanded = () =>
    items
      .filter((item) => item.getState().isExpanded)
      .map((item) => item.getState().value);
  return { group, items, log, expanded };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('on its own', () => {
  it('expands and collapses through its actions, reporting each', () => {
    const changes: unknown[] = [];
    const instance = createInstance(disclosure, {
      props: {
        onExpandedChange: (isExpanded: boolean, change: ChangeDetails) =>
          changes.push([isExpanded, change.reason]),
      } as never,
    });
    instance.actions.expand();
    expect(instance.getState().isExpanded).toBe(true);
    instance.actions.expand();
    instance.actions.collapse();
    expect(instance.getState().isExpanded).toBe(false);
    expect(changes).toEqual([
      [true, 'action'],
      [false, 'action'],
    ]);
  });

  it('only requests a controlled change, and nothing while disabled', () => {
    const changes: unknown[] = [];
    const onExpandedChange = (isExpanded: boolean) => changes.push(isExpanded);
    const controlled = createInstance(disclosure, {
      props: { isExpanded: false, onExpandedChange } as never,
    });
    controlled.actions.expand();
    expect(controlled.getState().isExpanded).toBe(false);
    expect(changes).toEqual([true]);

    const disabled = createInstance(disclosure, {
      props: {
        defaultExpanded: true,
        isDisabled: true,
        onExpandedChange,
      } as never,
    });
    disabled.actions.collapse();
    expect(disabled.getState()).toMatchObject({
      isExpanded: true,
      isDisabled: true,
    });
    expect(changes).toEqual([true]);
  });

  it('points the trigger and the panel at each other', () => {
    const instance = createInstance(disclosure, {
      props: { triggerId: 'shipping', panelRole: 'region' } as never,
    });
    const { trigger, panel } = instance.connect();
    expect(trigger.attrs).toMatchObject({
      id: 'shipping',
      'aria-expanded': 'false',
      'aria-controls': instance.ids.panel,
    });
    expect(panel.attrs).toMatchObject({
      id: instance.ids.panel,
      role: 'region',
      'aria-labelledby': 'shipping',
    });
  });

  it('is on its own without a value, even linked to a group', () => {
    const group = createInstance(disclosureGroup);
    const item = createInstance(disclosure);
    item.link(group);
    item.sync();
    item.actions.expand();
    expect(item.getState().isExpanded).toBe(true);
    expect(group.getState().value).toEqual([]);
  });
});

describe('in a group', () => {
  it('reports the group’s change, then each disclosure it changed', () => {
    const { items, log, expanded, group } = faq({ defaultValue: ['shipping'] });
    expect(expanded()).toEqual(['shipping']);
    items[1]!.actions.expand();
    expect(expanded()).toEqual(['returns']);
    expect(group.getState().value).toEqual(['returns']);
    expect(log).toEqual([
      ['group', ['returns'], 'action'],
      ['shipping', false, 'action'],
      ['returns', true, 'action'],
    ]);
  });

  it('reports the disclosure that collapsed before the one that expanded, wherever each sits', () => {
    const { items, log } = faq({ defaultValue: ['billing'] });
    items[0]!.actions.expand();
    expect(log).toEqual([
      ['group', ['shipping'], 'action'],
      ['billing', false, 'action'],
      ['shipping', true, 'action'],
    ]);
  });

  it('keeps the others expanded with allowsMultipleExpanded', () => {
    const { items, log, expanded } = faq({
      allowsMultipleExpanded: true,
      defaultValue: ['shipping'],
    });
    items[2]!.actions.expand();
    expect(expanded()).toEqual(['shipping', 'billing']);
    items[0]!.actions.collapse();
    expect(expanded()).toEqual(['billing']);
    expect(log).toEqual([
      ['group', ['shipping', 'billing'], 'action'],
      ['billing', true, 'action'],
      ['group', ['billing'], 'action'],
      ['shipping', false, 'action'],
    ]);
  });

  it('only requests a controlled value, and nothing reports the value set', () => {
    const { group, items, log, expanded } = faq({ value: ['shipping'] });
    items[1]!.actions.expand();
    expect(expanded()).toEqual(['shipping']);
    // Each disclosure reports what it asks for, as a controlled one does.
    const requested = [
      ['group', ['returns'], 'action'],
      ['shipping', false, 'action'],
      ['returns', true, 'action'],
    ];
    expect(log).toEqual(requested);

    group.setProps({ ...group.getProps(), value: ['returns'] } as never);
    group.sync();
    expect(expanded()).toEqual(['returns']);
    expect(log).toEqual(requested);
  });

  it('reports no disclosure when the group’s change is cancelled', () => {
    const log: unknown[] = [];
    const group = createInstance(disclosureGroup, {
      props: {
        onValueChange: (_value: unknown, change: ChangeDetails) =>
          change.cancel(),
      } as never,
    });
    const item = createInstance(disclosure, {
      props: {
        value: 'shipping',
        onExpandedChange: (isExpanded: boolean) => log.push(isExpanded),
      } as never,
    });
    item.link(group);
    item.sync();
    item.start();
    item.actions.expand();
    expect(item.getState().isExpanded).toBe(false);
    expect(log).toEqual([]);
  });

  it('disables every disclosure while the group is disabled', () => {
    const { group, items, log } = faq({
      isDisabled: true,
      defaultValue: ['shipping'],
    });
    expect(items.map((item) => item.getState().isDisabled)).toEqual([
      true,
      true,
      true,
    ]);
    expect(items[0]!.connect().trigger.attrs.disabled).toBe('');
    items[1]!.actions.expand();
    expect(log).toEqual([]);

    group.setProps({ ...group.getProps(), isDisabled: false } as never);
    expect(items[0]!.connect().trigger.attrs.disabled).toBeUndefined();
  });

  it('keeps the expanded one with isCollapsible: false, refusing every way to collapse it', () => {
    const { group, items, log, expanded } = faq({
      isCollapsible: false,
      defaultValue: ['returns'],
    });
    const [shipping, returns] = items;
    const trigger = () => returns!.connect().trigger.attrs;
    expect(trigger()['aria-disabled']).toBe('true');
    expect(trigger().disabled).toBeUndefined();
    expect(trigger()['data-disabled']).toBeUndefined();
    expect(trigger().tabindex).toBe('0');
    expect(returns!.getState().isDisabled).toBe(false);
    expect(shipping!.connect().trigger.attrs['aria-disabled']).toBeUndefined();

    returns!.actions.collapse();
    expect(returns!.api.setExpanded(false, { reason: 'action' })).toBe(false);
    expect(log).toEqual([]);
    expect(expanded()).toEqual(['returns']);

    // Another one replaces it, and is kept in its place.
    shipping!.actions.expand();
    expect(expanded()).toEqual(['shipping']);
    expect(trigger()['aria-disabled']).toBeUndefined();
    expect(shipping!.connect().trigger.attrs['aria-disabled']).toBe('true');

    // Not with several expanded, nor once collapsible again.
    group.setProps({
      ...group.getProps(),
      allowsMultipleExpanded: true,
    } as never);
    group.sync();
    expect(shipping!.connect().trigger.attrs['aria-disabled']).toBeUndefined();
    shipping!.actions.collapse();
    expect(expanded()).toEqual([]);
  });

  it('expands none by itself with isCollapsible: false', () => {
    const { items, log, expanded } = faq({ isCollapsible: false });
    expect(expanded()).toEqual([]);
    expect(log).toEqual([]);
    expect(
      items.map((item) => item.connect().trigger.attrs['aria-disabled']),
    ).toEqual([undefined, undefined, undefined]);
  });

  it('lets a disabled group or disclosure win over keeping one expanded', () => {
    const { group, items } = faq({
      isCollapsible: false,
      isDisabled: true,
      defaultValue: ['returns'],
    });
    const trigger = () => items[1]!.connect().trigger.attrs;
    expect(trigger().disabled).toBe('');
    expect(trigger()['aria-disabled']).toBeUndefined();
    expect(trigger()['data-disabled']).toBe('');

    group.setProps({ ...group.getProps(), isDisabled: false } as never);
    group.sync();
    expect(trigger().disabled).toBeUndefined();
    expect(trigger()['aria-disabled']).toBe('true');
  });

  it('shows the panel of an expanded one before it starts: the first render and server HTML', () => {
    // React's and Vue's context link the group after setup, on the first
    // render, before anything starts.
    const group = createInstance(disclosureGroup, {
      props: { defaultValue: ['shipping'] } as never,
    });
    const [shipping, returns] = ['shipping', 'returns'].map((value) => {
      const item = createInstance(disclosure, { props: { value } as never });
      item.link(group);
      return item;
    });
    const panel = shipping!.connect().panel;
    expect(shipping!.connect().trigger.attrs['aria-expanded']).toBe('true');
    expect(panel.attrs.hidden).toBeUndefined();
    expect(panel.attrs['aria-hidden']).toBeUndefined();
    expect(panel.style?.['--panel-height']).toBe('auto');
    expect(shipping!.getState()).toMatchObject({ isExpanded: true });
    const closed = returns!.connect().panel;
    expect(closed.attrs.hidden).toBe('');
    expect(closed.style?.['--panel-height']).toBe('0px');

    // Started, it stays shown.
    group.start();
    shipping!.start();
    expect(shipping!.connect().panel.attrs.hidden).toBeUndefined();
    expect(shipping!.connect().panel.style?.['--panel-height']).toBe('auto');
  });

  it('warns about isExpanded on a disclosure in a group', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const group = createInstance(disclosureGroup);
    const item = createInstance(disclosure, {
      props: { value: 'shipping', defaultExpanded: true } as never,
    });
    item.link(group);
    item.sync();
    item.start();
    expect(item.getState().isExpanded).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('isExpanded is unused in a group'),
    );
  });

  it('warns about a controlled value with several keys in single mode', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const group = createInstance(disclosureGroup, {
      props: { value: ['shipping', 'returns'] } as never,
    });
    group.start();
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('allowsMultipleExpanded'),
    );
  });
});
