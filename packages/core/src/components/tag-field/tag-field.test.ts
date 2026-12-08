import { describe, expect, it } from 'vitest';

import type { ChangeDetails } from '../../runtime';
import { createInstance } from '../../runtime';
import { tagField } from './tag-field';

const field = (props: Record<string, unknown> = {}) =>
  createInstance(tagField, { id: 'to', props: props as never });

/** Records `valueChange` and `inputChange` with their reasons. */
function recorded(props: Record<string, unknown> = {}) {
  const values: [unknown, string][] = [];
  const texts: [unknown, string][] = [];
  const instance = field({
    onValueChange: (value: unknown, change: ChangeDetails) =>
      values.push([value, change.reason]),
    onInputChange: (text: unknown, change: ChangeDetails) =>
      texts.push([text, change.reason]),
    ...props,
  });
  return { instance, values, texts };
}

describe('the input', () => {
  it('is a plain text field: no combobox attributes, no popup', () => {
    const input = field().connect().input.attrs;
    for (const name of [
      'role',
      'aria-autocomplete',
      'aria-expanded',
      'aria-controls',
      'aria-activedescendant',
      'autocomplete',
      'autocorrect',
      'spellcheck',
    ]) {
      expect(input[name], name).toBeUndefined();
    }
    expect(input.id).toBe('to-input');
  });

  it('is required natively only while there are no values', () => {
    const empty = field({ isRequired: true }).connect().input.attrs;
    expect(empty).toMatchObject({ required: '', 'aria-required': 'true' });
    const filled = field({ isRequired: true, defaultValue: ['Ana'] }).connect()
      .input.attrs;
    expect(filled.required).toBeUndefined();
    expect(filled['aria-required']).toBe('true');
  });
});

describe('the tag list', () => {
  it('is a grid of the values, named, hidden while empty', () => {
    const empty = field().connect().tagList.attrs;
    expect(empty.hidden).toBe('');
    const tags = field({ defaultValue: ['Ana', 'Bo'] });
    const list = tags.connect().tagList.attrs;
    expect(list).toMatchObject({
      role: 'grid',
      tabindex: '-1',
      'aria-label': 'Selected values',
    });
    expect(list.hidden).toBeUndefined();
    expect(list['data-empty']).toBeUndefined();
    expect(list['aria-labelledby']?.split(' ')[0]).toBe(list.id);
    expect(tags.connectItem('tag', 'Ana').attrs).toMatchObject({
      role: 'row',
      id: `${list.id}-tag-Ana`,
      'aria-label': 'Ana',
      tabindex: '0',
    });
    expect(tags.connectItem('tag', 'Bo').attrs.tabindex).toBe('-1');
  });

  it('takes its id from tagListId', () => {
    const tags = field({ defaultValue: ['Ana'], tagListId: 'chosen' });
    expect(tags.connect().tagList.attrs.id).toBe('chosen');
    expect(tags.connectItem('tag', 'Ana').attrs.id).toBe('chosen-tag-Ana');
  });
});

describe('tags', () => {
  it("give each value its text, its lock and validateTag's message", () => {
    const tags = field({
      defaultValue: ['ana', 'root', 'nobody'],
      disabledKeys: ['root'],
      getTagTextValue: (key: string) => (key === 'ana' ? 'Ana Li' : undefined),
      validateTag: (key: string) =>
        key === 'nobody' ? false : key === 'root' ? 'Not a person' : true,
    });
    expect(tags.getState().tags).toEqual([
      { key: 'ana', textValue: 'Ana Li', isDisabled: false, error: null },
      {
        key: 'root',
        textValue: 'root',
        isDisabled: true,
        error: 'Not a person',
      },
      {
        key: 'nobody',
        textValue: 'nobody',
        isDisabled: false,
        error: '"nobody" is not a valid value',
      },
    ]);
    // A value already there doesn't make the field invalid.
    expect(tags.getState().isInvalid).toBe(false);
    expect(tags.connectItem('tag', 'nobody').attrs['data-invalid']).toBe('');
  });

  it('keep the same array while nothing a tag shows changes', () => {
    const tags = field({ defaultValue: ['Ana'] });
    const first = tags.getState().tags;
    // `setProps()` replaces every prop.
    tags.setProps({ defaultValue: ['Ana'], isRequired: true } as never);
    tags.sync();
    expect(tags.getState().tags).toBe(first);
  });

  it('count a value given twice once', () => {
    const tags = field({ value: ['Ana', 'Bo', 'Ana'] });
    expect(tags.getState().value).toEqual(['Ana', 'Bo']);
  });

  it('report tagsChange when the values change', () => {
    const reported: unknown[] = [];
    const onTagsChange = (next: unknown) => reported.push(next);
    const tags = field({ value: ['Ana'], onTagsChange });
    tags.start();
    tags.setProps({ value: ['Ana', 'Bo'], onTagsChange } as never);
    tags.sync();
    expect(reported).toEqual([
      [
        { key: 'Ana', textValue: 'Ana', isDisabled: false, error: null },
        { key: 'Bo', textValue: 'Bo', isDisabled: false, error: null },
      ],
    ]);
    tags.stop();
  });
});

describe('clear()', () => {
  it('keeps the locked values and clears the text, with reason action', () => {
    const { instance, values, texts } = recorded({
      defaultValue: ['Ana', 'root', 'Bo'],
      defaultInputValue: 'Ca',
      disabledKeys: ['root'],
    });
    instance.actions.clear();
    expect(instance.getState().value).toEqual(['root']);
    expect(instance.getState().inputValue).toBe('');
    expect(values).toEqual([[['root'], 'action']]);
    expect(texts).toEqual([['', 'action']]);
  });

  it('does nothing while disabled or read-only', () => {
    for (const state of [{ isDisabled: true }, { isReadOnly: true }]) {
      const { instance, values } = recorded({
        defaultValue: ['Ana'],
        ...state,
      });
      instance.actions.clear();
      expect(instance.getState().value).toEqual(['Ana']);
      expect(values).toEqual([]);
    }
  });
});

describe("the agent's actions", () => {
  it('add runs the checks Enter runs', () => {
    const { instance, values } = recorded({
      defaultValue: ['ana'],
      normalizeTag: (text: string) => text.toLowerCase(),
      maxTags: 2,
    });
    const add = (text: string) =>
      instance.batch(() => instance.api.addText(text, { reason: 'action' }));
    expect(add('  ')).toBe(false);
    expect(add('ANA')).toBe(false);
    expect(add(' Bo ')).toBe(true);
    expect(add('cy')).toBe(false);
    expect(instance.getState().value).toEqual(['ana', 'bo']);
    expect(values).toEqual([[['ana', 'bo'], 'action']]);
  });

  it('setValue adds and removes in one change, and refuses it all for one refused key', () => {
    const { instance, values } = recorded({
      defaultValue: ['root', 'Ana'],
      disabledKeys: ['root'],
      validateTag: (key: string) => key !== 'nobody',
    });
    const setValue = (keys: string[]) =>
      instance.batch(() => instance.api.setValues(keys, { reason: 'action' }));
    expect(setValue(['Bo', 'nobody'])).toBe(false);
    expect(instance.getState().value).toEqual(['root', 'Ana']);
    expect(setValue(['Bo', 'Cara'])).toBe(true);
    expect(instance.getState().value).toEqual(['root', 'Bo', 'Cara']);
    expect(values).toEqual([[['root', 'Bo', 'Cara'], 'action']]);
  });

  it('clear reports reason clear and says whether anything changed', () => {
    const { instance, values } = recorded({ defaultValue: ['Ana'] });
    const clear = () =>
      instance.batch(() => instance.api.clearValues({ reason: 'clear' }, true));
    expect(clear()).toBe(true);
    expect(clear()).toBe(false);
    expect(values).toEqual([[[], 'clear']]);
  });

  it('refuse every change while read-only', () => {
    const { instance, values } = recorded({
      defaultValue: ['Ana'],
      isReadOnly: true,
    });
    instance.batch(() => {
      expect(instance.api.addText('Bo', { reason: 'action' })).toBe(false);
      expect(instance.api.setValues(['Bo'], { reason: 'action' })).toBe(false);
      expect(instance.api.clearValues({ reason: 'clear' }, true)).toBe(false);
      expect(instance.api.setQuery('Bo', { reason: 'action' })).toBe(false);
    });
    expect(values).toEqual([]);
  });

  it('a controlled value changes only once it arrives', () => {
    const { instance, values } = recorded({ value: ['Ana'] });
    instance.batch(() => instance.api.addText('Bo', { reason: 'action' }));
    expect(values).toEqual([[['Ana', 'Bo'], 'action']]);
    expect(instance.getState().value).toEqual(['Ana']);
  });
});

describe('state attributes', () => {
  it('mark every named part, and data-full at maxTags', () => {
    const tags = field({ defaultValue: ['Ana', 'Bo'], maxTags: 2 });
    const parts = tags.connect();
    for (const name of ['root', 'label', 'wrapper', 'tagList', 'input']) {
      expect(parts[name as 'root'].attrs['data-full'], name).toBe('');
    }
    expect(tags.getState().isFull).toBe(true);
    expect(
      field({ defaultValue: ['Ana'] }).connect().root.attrs,
    ).not.toHaveProperty('data-full', '');
  });
});
