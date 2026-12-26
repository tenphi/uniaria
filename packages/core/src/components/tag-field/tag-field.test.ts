import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';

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

/**
 * The input as the handlers read it, with no DOM: its text, its caret and
 * the events a person's edits send (the review of #402).
 */
function typing(props: Record<string, unknown> = {}) {
  const doc: Record<string, unknown> = {
    activeElement: null,
    readyState: 'complete',
    defaultView: null,
    // Where a form's events are heard.
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  const input = {
    value: '',
    selectionStart: 0 as number | null,
    selectionEnd: 0 as number | null,
    localName: 'input',
    type: 'text',
    form: null,
    disabled: false,
    ownerDocument: doc,
    setSelectionRange(start: number, end: number) {
      input.selectionStart = start;
      input.selectionEnd = end;
    },
    focus() {
      doc.activeElement = input;
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    hasAttribute: () => false,
    getAttribute: () => null,
    contains: (node: unknown) => node === input,
    getRootNode: () => doc,
    // What effects read once started.
    closest: () => null,
    matches: () => false,
    setAttribute: () => undefined,
    removeAttribute: () => undefined,
    style: { setProperty: () => undefined, removeProperty: () => undefined },
    isConnected: true,
    nodeType: 1,
    parentElement: null,
    parentNode: null,
    tagName: 'INPUT',
    nodeName: 'INPUT',
    querySelector: () => null,
    querySelectorAll: () => [],
    dispatchEvent: () => true,
  };
  const { instance, values } = recorded(props);
  instance.attach('input', input as never);
  /** Sets the text and caret, then sends the `input` event an edit does. */
  const edit = (
    text: string,
    caret = text.length,
    event: Record<string, unknown> = {},
  ) => {
    input.value = text;
    input.selectionStart = input.selectionEnd = caret;
    instance.connect().input.on!.input!({
      type: 'input',
      target: input,
      isComposing: false,
      ...event,
    } as never);
  };
  /** Types `inserted` at `caret` of the text there now. */
  const type = (inserted: string, caret = input.value.length) =>
    edit(
      input.value.slice(0, caret) + inserted + input.value.slice(caret),
      caret + inserted.length,
      { inputType: 'insertText', data: inserted },
    );
  const key = (name: string) => {
    let isPrevented = false;
    instance.connect().input.on!.keydown!({
      type: 'keydown',
      key: name,
      target: input,
      defaultPrevented: false,
      isComposing: false,
      keyCode: 0,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      repeat: false,
      preventDefault() {
        isPrevented = true;
      },
    } as never);
    return isPrevented;
  };
  const paste = (text: string) =>
    instance.connect().input.on!.paste!({
      type: 'paste',
      target: input,
      defaultPrevented: false,
      clipboardData: { getData: () => text },
      preventDefault: () => undefined,
    } as never);
  /** The input shows the text the field now holds, as the binder writes it. */
  const show = () => {
    input.value = instance.getState().inputValue;
  };
  const state = () => instance.getState();
  return { instance, input, values, edit, type, key, paste, show, state };
}

describe('text kept in the input', () => {
  const isEmail = (value: string) => /^[^@\s]+@[^@\s]+\.[a-z]+$/.test(value);

  it('is edited without adding: an edit adds only when it puts a delimiter in', () => {
    const field = typing({ validateTag: isEmail });
    field.paste('ana@acme, bo@acme');
    field.show();
    expect(field.state().inputValue).toBe('ana@acme, bo@acme');
    expect(field.state().rejection?.text).toBe('ana@acme');

    // The caret after the first "acme", then "." and "c".
    field.type('.', 8);
    expect(field.values).toEqual([]);
    expect(field.state().inputValue).toBe('ana@acme., bo@acme');
    // Edited text clears the refusal.
    expect(field.state().rejection).toBeNull();
    field.type('c', 9);
    expect(field.values).toEqual([]);
    expect(field.state().inputValue).toBe('ana@acme.c, bo@acme');
    expect(field.state().rejection).toBeNull();

    // An edit whose event doesn't say what it inserted counts the delimiters.
    field.edit('ana@acme.co, bo@acme', 10);
    expect(field.values).toEqual([]);
    expect(field.state().inputValue).toBe('ana@acme.co, bo@acme');
  });

  it('adds what comes before a delimiter an edit puts in, the rest without its leading space', () => {
    const field = typing();
    field.edit('Bo', 0, { inputType: 'insertText', data: 'B' });
    field.edit('Ana, Bo', 5, {
      inputType: 'insertReplacementText',
      data: 'Ana, ',
    });
    expect(field.values).toEqual([[['Ana'], 'commit']]);
    expect(field.state().inputValue).toBe('Bo');
  });
});

describe('every addition splits at the delimiters', () => {
  it('Enter adds each part of text a refusal left there', () => {
    const field = typing({ maxTags: 2, defaultValue: ['x'] });
    field.paste('a, b, c');
    expect(field.state().value).toEqual(['x', 'a']);
    expect(field.state().inputValue).toBe('b, c');
    field.instance.batch(() =>
      field.instance.api.remove(['x'], { reason: 'clear' }),
    );
    field.show();
    expect(field.key('Enter')).toBe(true);
    expect(field.state().value).toEqual(['a', 'b']);
    expect(field.state().inputValue).toBe('c');
    expect(field.state().rejection?.reason).toBe('limit');
  });

  it('a typed delimiter adds each part before the caret', () => {
    const field = typing({ maxTags: 3, defaultValue: ['x'] });
    field.paste('a, b, c, d');
    field.instance.batch(() =>
      field.instance.api.remove(['x'], { reason: 'clear' }),
    );
    field.show();
    expect(field.state().inputValue).toBe('c, d');
    field.input.selectionStart = field.input.selectionEnd = 4;
    expect(field.key(',')).toBe(true);
    expect(field.state().value).toEqual(['a', 'b', 'c']);
    expect(field.state().inputValue).toBe('d');
  });

  it("the agent's add and setValue add each part", () => {
    const field = typing();
    field.instance.batch(() =>
      field.instance.api.addText('Ana, Bo', { reason: 'action' }),
    );
    expect(field.state().value).toEqual(['Ana', 'Bo']);
    field.instance.batch(() =>
      field.instance.api.setValues(['Ana', 'Cy;Dee, Eve'], {
        reason: 'action',
      }),
    );
    expect(field.state().value).toEqual(['Ana', 'Cy;Dee', 'Eve']);
  });

  it('text refused whole stays as typed', () => {
    const field = typing({ validateTag: () => false });
    field.edit('a,  b', 5, { inputType: 'deleteContentBackward' });
    expect(field.key('Enter')).toBe(true);
    expect(field.state().inputValue).toBe('a,  b');
    expect(field.state().rejection?.text).toBe('a');
  });
});

describe('a controlled value', () => {
  it('that the consumer sorts takes the text out once it arrives', () => {
    let current: readonly string[] = ['bo'];
    const announced: string[] = [];
    const field = typing({
      value: current,
      addAnnouncement: (labels: readonly string[]) => {
        announced.push(labels.join());
        return '';
      },
      onValueChange: (next: readonly string[]) => {
        current = [...next].sort();
      },
    });
    field.instance.start();
    field.type('ana');
    field.key('Enter');
    expect(field.state().inputValue).toBe('ana');
    field.instance.setProps({
      ...field.instance.getProps(),
      value: current,
    } as never);
    field.instance.sync();
    expect(field.state().value).toEqual(['ana', 'bo']);
    expect(field.state().inputValue).toBe('');
    expect(announced).toEqual(['ana']);
    field.instance.stop();
  });

  it('refused, then given the same tag by the app later, keeps the text and announces nothing', () => {
    const announced: string[] = [];
    const { instance, texts } = recorded({
      hasSuggestions: true,
      items: [
        { key: 'ana', textValue: 'Ana' },
        { key: 'bo', textValue: 'Bo' },
      ],
      value: [],
      defaultInputValue: 'b',
      addAnnouncement: (labels: readonly string[]) => {
        announced.push(labels.join());
        return '';
      },
    });
    const render = (value: readonly string[]) => {
      instance.setProps({ ...instance.getProps(), value } as never);
      instance.sync();
    };
    instance.start();
    instance.batch(() =>
      instance.api.search.api.choose(['bo'], { reason: 'option' }),
    );
    // Refused: the consumer renders its own value again, a new array.
    render([]);
    // Later, the app adds "bo" from its own controls.
    render(['bo']);
    expect(texts).toEqual([]);
    expect(announced).toEqual([]);
    instance.stop();
  });
});

describe('a refusal', () => {
  it('clears when the field is disabled or read-only, and none shows meanwhile', () => {
    for (const state of [{ isDisabled: true }, { isReadOnly: true }]) {
      const field = typing({ validateTag: (value: string) => value !== 'x' });
      field.instance.start();
      field.type('x');
      field.key('Enter');
      expect(field.state().rejection?.text).toBe('x');
      expect(field.state().isInvalid).toBe(true);
      const props = field.instance.getProps();
      field.instance.setProps({ ...props, ...state } as never);
      field.instance.sync();
      expect(field.state().rejection).toBeNull();
      expect(field.state().isInvalid).toBe(false);
      expect(field.instance.api.search.api.field.api.ownError()).toBeNull();
      field.instance.setProps(props as never);
      field.instance.sync();
      expect(field.state().rejection).toBeNull();
      field.instance.stop();
    }
  });
});

describe('suggestions', () => {
  const people = [
    { key: 'ana', textValue: 'Ana' },
    { key: 'bo', textValue: 'Bo' },
    { key: 'cy', textValue: 'Cy' },
    { key: 'dee', textValue: 'Dee' },
  ];
  const suggesting = (props: Record<string, unknown> = {}) =>
    recorded({ hasSuggestions: true, items: people, ...props });
  const pickKeys = (
    instance: ReturnType<typeof field>,
    keys: readonly string[],
  ) =>
    instance.batch(() =>
      instance.api.search.api.choose(keys, { reason: 'option' }),
    );

  it("keep a picked option's lock and text once it leaves items", () => {
    const { instance } = suggesting({
      items: [
        { key: 'ana', textValue: 'Ana', isDisabled: true },
        { key: 'bo', textValue: 'Bo' },
      ],
      defaultValue: ['ana', 'bo'],
    });
    expect(instance.getState().tags[0]).toMatchObject({ isDisabled: true });
    // A server-side search leaves both out.
    instance.setProps({
      ...instance.getProps(),
      items: [{ key: 'cy', textValue: 'Cy' }],
    } as never);
    instance.sync();
    expect(instance.getState().tags).toEqual([
      { key: 'ana', textValue: 'Ana', isDisabled: true, error: null },
      { key: 'bo', textValue: 'Bo', isDisabled: false, error: null },
    ]);
    expect(instance.api.group.api.canRemove('ana')).toBe(false);
    instance.batch(() => {
      instance.api.remove(['ana'], { reason: 'action' });
      instance.api.clearValues({ reason: 'clear' }, true);
    });
    expect(instance.getState().value).toEqual(['ana']);
  });

  it("the agent's setValue takes an option's key whole, before any text", () => {
    const { instance } = suggesting({
      items: [
        { key: 'ana', textValue: 'Ana Li' },
        { key: 'ana.li', textValue: 'ana' },
        { key: 'smith,john', textValue: 'John Smith' },
      ],
    });
    const setValue = (keys: string[]) =>
      instance.batch(() => instance.api.setValues(keys, { reason: 'action' }));
    expect(setValue(['ana'])).toBe(true);
    expect(instance.getState().value).toEqual(['ana']);
    expect(setValue(['ana', 'smith,john'])).toBe(true);
    expect(instance.getState().value).toEqual(['ana', 'smith,john']);
    // Typed text still names an option by its text first.
    instance.batch(() => instance.api.addText('ana', { reason: 'action' }));
    expect(instance.getState().value).toEqual(['ana', 'smith,john', 'ana.li']);
  });

  it('options that share a text: an enabled one not picked yet comes first', () => {
    const twins = suggesting({
      items: [
        { key: 'ana-1', textValue: 'Ana' },
        { key: 'ana-2', textValue: 'Ana' },
      ],
      defaultValue: ['ana-1'],
    });
    expect(
      twins.instance.batch(() =>
        twins.instance.api.addText('Ana', { reason: 'action' }),
      ),
    ).toBe(true);
    expect(twins.instance.getState().value).toEqual(['ana-1', 'ana-2']);

    const locked = suggesting({
      items: [
        { key: 'ana-1', textValue: 'Ana', isDisabled: true },
        { key: 'ana-2', textValue: 'ana' },
      ],
    });
    locked.instance.batch(() =>
      locked.instance.api.addText('Ana', { reason: 'action' }),
    );
    expect(locked.instance.getState().value).toEqual(['ana-2']);
  });

  it('a pick past maxTags adds what fits and shows the limit', () => {
    const { instance, values } = suggesting({
      defaultValue: ['ana'],
      maxTags: 2,
    });
    // A Shift range offers several at once.
    pickKeys(instance, ['ana', 'bo', 'cy', 'dee']);
    expect(instance.getState().value).toEqual(['ana', 'bo']);
    expect(instance.getState().rejection).toMatchObject({
      reason: 'limit',
      text: 'Cy',
    });
    expect(values).toEqual([[['ana', 'bo'], 'option']]);
  });

  it('a controlled pick the consumer refuses keeps the text and says nothing', () => {
    const announced: string[] = [];
    const { instance, values, texts } = suggesting({
      value: [],
      defaultInputValue: 'b',
      addAnnouncement: (labels: readonly string[]) => {
        announced.push(labels.join());
        return '';
      },
    });
    instance.start();
    pickKeys(instance, ['bo']);
    expect(values).toEqual([[['bo'], 'option']]);
    // The consumer renders its own value again.
    instance.setProps({ ...instance.getProps(), value: [] } as never);
    instance.sync();
    expect(instance.getState().value).toEqual([]);
    expect(instance.getState().inputValue).toBe('b');
    expect(texts).toEqual([]);
    expect(announced).toEqual([]);
    instance.stop();
  });
});

describe('without suggestions', () => {
  it('nothing opens or closes, whatever isOpen says', () => {
    const opened: boolean[] = [];
    const { instance } = recorded({
      defaultOpen: true,
      onOpenChange: (next: boolean) => opened.push(next),
    });
    expect(instance.getState().isOpen).toBe(false);
    instance.batch(() => {
      instance.actions.close();
      instance.actions.open();
      instance.api.search.actions.close();
      instance.api.tagListHandlers.focusin({} as never);
    });
    expect(opened).toEqual([]);
  });
});

describe('the warning about items without suggestions', () => {
  let warnings: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warnings.mockRestore());

  const options = [{ key: 'ana', textValue: 'Ana' }];
  /** The warnings about items, after the task its check waits for. */
  const warned = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    return warnings.mock.calls.filter(([message]) =>
      String(message).includes('without hasSuggestions'),
    ).length;
  };
  const started = () => {
    const instance = field();
    instance.start();
    const setProps = (props: Record<string, unknown>) => {
      instance.setProps(props as never);
      instance.sync();
    };
    return { instance, setProps };
  };

  it('comes for items that arrive after start, once', async () => {
    const { instance, setProps } = started();
    expect(await warned()).toBe(0);
    setProps({ items: options });
    expect(await warned()).toBe(1);
    setProps({});
    setProps({ items: [...options, { key: 'bo', textValue: 'Bo' }] });
    expect(await warned()).toBe(1);
    instance.stop();
  });

  it('comes for items given at start', async () => {
    const instance = field({ items: options });
    instance.start();
    expect(await warned()).toBe(1);
    instance.stop();
  });

  it('waits a task, so hasSuggestions set just after items counts', async () => {
    const { instance, setProps } = started();
    setProps({ items: options });
    setProps({ items: options, hasSuggestions: true });
    expect(await warned()).toBe(0);
    instance.stop();
  });
});

describe('the clear part', () => {
  it('is a button named by clearLabel, out of the tab order', () => {
    const { attrs } = field({
      defaultValue: ['Ana'],
      clearLabel: 'Remove all',
    }).connect().clear;
    expect(attrs).toMatchObject({
      type: 'button',
      id: 'to-clear',
      tabindex: '-1',
      'aria-label': 'Remove all',
    });
    expect(attrs.hidden).toBeUndefined();
  });

  it('is hidden while there is nothing to clear, and while disabled or read-only', () => {
    const isHidden = (props: Record<string, unknown>) =>
      field(props).connect().clear.attrs.hidden === '';
    expect(isHidden({})).toBe(true);
    expect(isHidden({ defaultInputValue: 'a' })).toBe(false);
    expect(isHidden({ defaultValue: ['a'] })).toBe(false);
    expect(isHidden({ defaultValue: ['a'], disabledKeys: ['a'] })).toBe(true);
    expect(isHidden({ defaultValue: ['a'], isReadOnly: true })).toBe(true);
    expect(isHidden({ defaultValue: ['a'], isDisabled: true })).toBe(true);
  });
});

describe('the create part', () => {
  it('is hidden with no name until the part is there and text is typed', () => {
    const { attrs } = field({
      hasSuggestions: true,
      allowsCustomValue: true,
      defaultInputValue: 'Zed',
    }).connect().create;
    expect(attrs).toMatchObject({
      role: 'option',
      id: 'to-create',
      'aria-selected': 'false',
      hidden: '',
    });
    expect(attrs['aria-label']).toBeUndefined();
  });
});
