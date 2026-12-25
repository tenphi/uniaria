import { describe, expect, it } from 'vitest';

import { changeOf } from '../../dom';
import { createInstance } from '../../runtime';
import { checkbox } from '../checkbox/checkbox';
import { checkboxGroup } from './checkbox-group';
import type { CheckboxMember } from './checkbox-group';

// A group can't be labelled natively; the element reads a `label` tag too.
it('writes no `for` on its label, even on a `label` element', () => {
  const group = createInstance(checkboxGroup, {
    props: { labelElementType: 'label' },
  });
  const { label } = group.connect();
  expect(label.attrs.id).toBe(group.ids.label);
  expect(label.attrs.for).toBeUndefined();
});

describe('a parent checkbox', () => {
  const child = (
    value: string,
    options: { isLocked?: boolean; id?: string } = {},
  ): CheckboxMember => ({
    isParent: () => false,
    value: () => value,
    isLocked: () => options.isLocked ?? false,
    inputId: () => options.id ?? `${value}-input`,
    writeAgain: () => undefined,
    input: () =>
      options.id === undefined
        ? null
        : ({ isConnected: false } as HTMLInputElement),
  });

  it('counts allValues before any checkbox registers', () => {
    const states = [[], ['a'], ['a', 'b']].map((value) =>
      createInstance(checkboxGroup, {
        props: { allValues: ['a', 'b'], value },
      }).api.parentState(),
    );
    expect(states).toEqual(['unchecked', 'mixed', 'checked']);
  });

  it('counts the registered checkboxes without allValues', () => {
    const group = createInstance(checkboxGroup, {
      props: { defaultValue: ['a'] },
    });
    expect(group.api.parentState()).toBe('unchecked');
    group.api.register(child('a'));
    const removeB = group.api.register(child('b'));
    expect(group.api.parentState()).toBe('mixed');
    removeB();
    expect(group.api.parentState()).toBe('checked');
  });

  it('selects and clears every checkbox but a locked one', () => {
    const group = createInstance(checkboxGroup, {
      props: { defaultValue: ['locked-on', 'other'] },
    });
    group.api.register(child('a'));
    group.api.register(child('locked-on', { isLocked: true }));
    group.api.register(child('locked-off', { isLocked: true }));
    group.api.setAll(true);
    expect(group.getState().value).toEqual(['locked-on', 'other', 'a']);
    // Every checkbox it can change is selected.
    expect(group.api.parentState()).toBe('checked');
    group.api.setAll(false);
    expect(group.getState().value).toEqual(['locked-on', 'other']);
    expect(group.api.parentState()).toBe('mixed');
  });

  it('reads checked when only locked checkboxes are unselected', () => {
    const group = createInstance(checkboxGroup, {
      props: { defaultValue: ['a'] },
    });
    group.api.register(child('a'));
    group.api.register(child('b', { isLocked: true }));
    expect(group.api.parentState()).toBe('checked');
  });

  it('only asks a controlled group', () => {
    const changes: unknown[] = [];
    const group = createInstance(checkboxGroup, {
      props: {
        allValues: ['a', 'b'],
        value: [],
        onValueChange: (value: readonly string[]) => changes.push(value),
      },
    });
    group.api.setAll(true);
    expect(changes).toEqual([['a', 'b']]);
    expect(group.api.parentState()).toBe('unchecked');
  });

  it("lists its checkboxes' inputs", () => {
    const group = createInstance(checkboxGroup);
    group.api.register(child('a', { id: 'first' }));
    group.api.register(child('b'));
    group.api.register(child('c', { id: 'third' }));
    expect(group.api.childIds()).toBe('first third');
  });

  it('takes its state from its group, which adds no value for it', () => {
    const group = createInstance(checkboxGroup, {
      props: { allValues: ['a', 'b'], defaultValue: ['a'] },
    });
    const parent = createInstance(checkbox, {
      props: { owner: group, isParent: true },
    });
    group.start();
    parent.start();
    expect(parent.getState()).toMatchObject({
      isSelected: false,
      isIndeterminate: true,
    });
    const { input } = parent.connect();
    expect(input.properties).toMatchObject({ indeterminate: true });
    expect(input.attrs.value).toBeUndefined();
    expect(input.attrs.name).toBeUndefined();
    parent.api.select(true, changeOf('action'));
    expect(group.getState().value).toEqual(['a', 'b']);
    expect(parent.getState()).toMatchObject({
      isSelected: true,
      isIndeterminate: false,
    });
  });

  it('keeps its own indeterminate state outside a group', () => {
    const lone = createInstance(checkbox, {
      props: { isParent: true, isIndeterminate: true },
    });
    expect(lone.getState().isIndeterminate).toBe(true);
    expect(lone.connect().input.attrs['aria-controls']).toBeUndefined();
  });
});
