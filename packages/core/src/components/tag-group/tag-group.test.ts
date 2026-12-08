import { describe, expect, it } from 'vitest';

import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import { tagGroup } from './tag-group';

const FRUIT = [
  { key: 'apple', textValue: 'Apple' },
  { key: 'banana', textValue: 'Banana' },
  { key: 'cherry', textValue: 'Cherry', isDisabled: true },
];

const group = (props: Record<string, unknown> = {}) =>
  createInstance(tagGroup, {
    id: 'fruit',
    props: { items: FRUIT, ...props } as never,
  });

describe('the list and its tags', () => {
  it('is a grid of rows named by their text, with one tab stop', () => {
    const tags = group();
    expect(tags.connect().list.attrs).toMatchObject({
      role: 'grid',
      tabindex: '-1',
    });
    const apple = tags.connectItem('tag', 'apple').attrs;
    expect(apple).toMatchObject({
      role: 'row',
      id: 'fruit-list-tag-apple',
      tabindex: '0',
      'aria-label': 'Apple',
    });
    // Not selectable by default, so nothing says "not selected".
    expect(apple['aria-selected']).toBeUndefined();
    expect(tags.connectItem('tagCell', 'apple').attrs.role).toBe('gridcell');
    // A disabled tag stays focusable and reads as disabled.
    expect(tags.connectItem('tag', 'cherry').attrs).toMatchObject({
      tabindex: '-1',
      'aria-disabled': 'true',
      'data-disabled': '',
    });
  });

  it('writes no aria-invalid or aria-required on the grid', () => {
    const list = group({ isInvalid: true }).connect().list.attrs;
    expect(list['aria-invalid']).toBeUndefined();
    expect(list['aria-required']).toBeUndefined();
    expect(list['data-invalid']).toBe('');
  });

  it('is a group with a tab stop while empty, taking no grid attributes', () => {
    const list = group({
      items: [],
      selectionMode: 'multiple',
      isReadOnly: true,
    }).connect().list.attrs;
    expect(list).toMatchObject({ role: 'group', tabindex: '0' });
    expect(list['aria-multiselectable']).toBeUndefined();
    expect(list['aria-readonly']).toBeUndefined();
  });

  it('gives a disabled group no tab stop and no focusable tag', () => {
    const tags = group({ isDisabled: true });
    expect(tags.connect().list.attrs.tabindex).toBe('-1');
    for (const key of ['apple', 'banana', 'cherry']) {
      expect(tags.connectItem('tag', key).attrs).toMatchObject({
        tabindex: undefined,
        'aria-disabled': 'true',
      });
    }
    expect(tags.getState().focusedKey).toBe(null);
  });

  it('starts the tab stop at the first selected tag', () => {
    const tags = group({
      selectionMode: 'multiple',
      defaultValue: ['banana', 'apple'],
    });
    expect(tags.getState().focusedKey).toBe('apple');
    expect(tags.connectItem('tag', 'banana').attrs['aria-selected']).toBe(
      'true',
    );
  });

  it('hides the remove part until its tag can be removed', () => {
    expect(
      group().connectItem('tagRemove', 'apple').attrs.hidden,
    ).toBeDefined();
    const tags = group({ allowsRemoving: true });
    expect(tags.connectItem('tagRemove', 'apple').attrs).toMatchObject({
      hidden: undefined,
      type: 'button',
      tabindex: '-1',
      'aria-label': 'Remove',
      'aria-labelledby': 'fruit-list-tagRemove-apple fruit-list-tag-apple',
    });
    expect(tags.connectItem('tag', 'apple').attrs['data-removable']).toBe('');
    // A disabled tag, and every tag of a read-only group, can't be removed.
    expect(tags.connectItem('tagRemove', 'cherry').attrs.hidden).toBe('');
    const readOnly = group({ allowsRemoving: true, isReadOnly: true });
    expect(readOnly.connectItem('tagRemove', 'apple').attrs.hidden).toBe('');
  });
});

describe('selection', () => {
  it('toggles in multiple mode, then reports action', () => {
    const changes: [unknown, ChangeDetails][] = [];
    const actions: string[] = [];
    const tags = group({
      selectionMode: 'multiple',
      onValueChange: (value: unknown, change: ChangeDetails) =>
        changes.push([value, change]),
      onAction: (key: string) => actions.push(key),
    });
    tags.batch(() => tags.api.activate('banana', { reason: 'option' }));
    tags.batch(() => tags.api.activate('apple', { reason: 'option' }));
    tags.batch(() => tags.api.activate('banana', { reason: 'option' }));
    expect(tags.getState().value).toEqual(['apple']);
    expect(changes.map(([value]) => value)).toEqual([
      ['banana'],
      ['banana', 'apple'],
      ['apple'],
    ]);
    expect(actions).toEqual(['banana', 'apple', 'banana']);
  });

  it('deselects in single mode unless allowsEmptySelection is off', () => {
    const tags = group({ selectionMode: 'single', defaultValue: ['apple'] });
    tags.batch(() => tags.api.activate('apple', { reason: 'option' }));
    expect(tags.getState().value).toEqual([]);
    const kept = group({
      selectionMode: 'single',
      defaultValue: ['apple'],
      allowsEmptySelection: false,
    });
    kept.batch(() => kept.api.activate('apple', { reason: 'option' }));
    expect(kept.getState().value).toEqual(['apple']);
  });

  it("keeps the agent's clear and an empty setValue from emptying it while allowsEmptySelection is off", () => {
    const { clear } = tagGroup.agent!.actions!;
    for (const selectionMode of ['single', 'multiple']) {
      const kept = group({
        selectionMode,
        defaultValue: ['apple'],
        allowsEmptySelection: false,
      });
      expect(clear!.isShown!(kept.api)).toBe(false);
      expect(kept.batch(() => clear!.run(kept.api, []))).toBe(false);
      expect(
        kept.batch(() => kept.api.setValue([], { reason: 'action' })),
      ).toBe(false);
      expect(kept.getState().value).toEqual(['apple']);
      // Any other selection still takes.
      expect(
        kept.batch(() => kept.api.setValue(['banana'], { reason: 'action' })),
      ).toBe(true);
      expect(kept.getState().value).toEqual(['banana']);
    }
    const tags = group({ selectionMode: 'multiple', defaultValue: ['apple'] });
    expect(clear!.isShown!(tags.api)).toBe(true);
    expect(tags.batch(() => clear!.run(tags.api, []))).toBe(true);
    expect(tags.getState().value).toEqual([]);
  });

  it('refuses a disabled tag, and every tag while read-only', () => {
    const actions: string[] = [];
    const onAction = (key: string) => actions.push(key);
    const tags = group({ selectionMode: 'multiple', onAction });
    expect(
      tags.batch(() => tags.api.activate('cherry', { reason: 'option' })),
    ).toBe(false);
    const readOnly = group({
      selectionMode: 'multiple',
      isReadOnly: true,
      onAction,
    });
    expect(
      readOnly.batch(() =>
        readOnly.api.activate('apple', { reason: 'option' }),
      ),
    ).toBe(false);
    expect(actions).toEqual([]);
  });
});

describe('removal', () => {
  it('asks to remove removable tags, with the change’s details', () => {
    const removals: [unknown, ChangeDetails][] = [];
    const tags = group({
      allowsRemoving: true,
      onRemove: (keys: unknown, change: ChangeDetails) =>
        removals.push([keys, change]),
    });
    expect(
      tags.batch(() => tags.api.remove(['banana'], { reason: 'clear' })),
    ).toBe(true);
    expect(removals).toHaveLength(1);
    expect(removals[0]![0]).toEqual(['banana']);
    expect(removals[0]![1].reason).toBe('clear');
    // TagGroup removes nothing itself.
    expect(tags.api.collection().keys).toEqual(['apple', 'banana', 'cherry']);
  });

  it('refuses a disabled tag, and every tag without allowsRemoving', () => {
    const removals: unknown[] = [];
    const onRemove = (keys: unknown) => removals.push(keys);
    const tags = group({ allowsRemoving: true, onRemove });
    expect(
      tags.batch(() =>
        tags.api.remove(['apple', 'cherry'], { reason: 'action' }),
      ),
    ).toBe(false);
    const fixed = group({ onRemove });
    expect(
      fixed.batch(() => fixed.api.remove(['apple'], { reason: 'action' })),
    ).toBe(false);
    expect(removals).toEqual([]);
  });
});
