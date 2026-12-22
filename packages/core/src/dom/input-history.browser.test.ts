import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { bindable, createInstance, defineBehavior, prop } from '../runtime';
import type { ChangeDetails } from '../runtime';
import { createHostBinder } from './host-binder';
import { changeOf } from './change';
import { createInputHistory } from './input-history';
import type { DomPartProps } from './types';

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

interface MountOptions {
  readonly history?: readonly string[];
  /** Field markup's attributes and style. */
  readonly attributes?: Record<string, string>;
  /**
   * A controlled value, passed back a microtask after each change, as a
   * framework's render does, unless `isRefusing`.
   */
  readonly controlled?: { readonly isRefusing?: boolean };
}

/**
 * A composer: a text field whose value is a bindable, with the earlier
 * messages in `history`, as a definition would build one.
 */
function mount(
  tag: 'input' | 'textarea',
  { history = ['one', 'two'], attributes = {}, controlled }: MountOptions = {},
) {
  const changes: { value: string; change: ChangeDetails }[] = [];
  const composer = defineBehavior({
    name: 'composer',
    parts: ['input'],
    props: {
      value: bindable(''),
      history: prop<readonly string[]>([]),
    },
    setup(ctx) {
      return createInputHistory({
        entries: () => ctx.props.history(),
        read: () => ctx.props.value.get(),
        write: (text, change) => ctx.props.value.set(text, change),
      });
    },
    expose: ({ props }) => ({ value: props.value.get() }),
    connect: ({ props, api }) => ({
      input: {
        attrs: {},
        properties: { value: props.value.get() },
        on: {
          input: (event: Event) =>
            props.value.set(
              (event.target as HTMLInputElement).value,
              changeOf('input', event),
            ),
          keydown: (event: KeyboardEvent) => api.keydown(event),
        },
      } satisfies DomPartProps,
    }),
  });
  const host = document.createElement('uni-composer');
  const field = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    field.setAttribute(name, value);
  }
  host.append(field);
  document.body.append(host);
  const onValueChange = (value: string, change: ChangeDetails) => {
    changes.push({ value, change });
    if (controlled?.isRefusing) return;
    queueMicrotask(() => {
      instance.setProps({ ...instance.getProps(), value });
      instance.sync();
    });
  };
  const instance = createInstance(composer, {
    props: controlled
      ? { history, value: '', onValueChange }
      : { history, onValueChange },
  });
  const binder = createHostBinder(instance, host);
  binder.attach('input', field);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  field.focus();
  const caret = () => [field.selectionStart, field.selectionEnd];
  const setHistory = (next: readonly string[]) => {
    instance.setProps({ ...instance.getProps(), history: next });
    instance.sync();
  };
  /** Lets a controlled value arrive. */
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  return { field, instance, changes, caret, setHistory, settle };
}

describe('createInputHistory in an input', () => {
  it('ArrowUp brings back earlier values, and ArrowDown the draft', async () => {
    const { field, changes } = mount('input');
    await userEvent.keyboard('dra');
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('two');
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('one');
    // Nothing older: the caret goes to the start, as the browser has it.
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('one');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(field.value).toBe('dra');
    const recalled = changes.filter(
      ({ change }) => change.reason === 'navigation',
    );
    expect(recalled.map(({ value }) => value)).toEqual([
      'two',
      'one',
      'two',
      'dra',
    ]);
    expect(recalled[0]!.change.event).toBeInstanceOf(KeyboardEvent);
    expect(recalled[0]!.change.source).toBe('keyboard');
  });

  it('puts the caret at the end of the value brought back', async () => {
    const { field, caret } = mount('input', { history: ['hello'] });
    await userEvent.keyboard('hello');
    field.setSelectionRange(1, 1);
    // The same text as the draft: only the caret moves.
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('hello');
    expect(caret()).toEqual([5, 5]);
  });

  it('keeps an edit to a value brought back while the arrows move on', async () => {
    const { field } = mount('input');
    await userEvent.keyboard('{ArrowUp}!{ArrowUp}{ArrowDown}');
    expect(field.value).toBe('two!');
  });

  it('starts over from the newest once a message is sent', async () => {
    const { field, setHistory } = mount('input');
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(field.value).toBe('one');
    await userEvent.clear(field);
    await userEvent.keyboard('three');
    setHistory(['one', 'two', 'three']);
    await userEvent.clear(field);
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('three');
    await userEvent.keyboard('{ArrowDown}');
    expect(field.value).toBe('');
  });

  it('works with a controlled value that arrives on the next render', async () => {
    const { field, caret, settle } = mount('input', { controlled: {} });
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    expect(field.value).toBe('two');
    expect(caret()).toEqual([3, 3]);
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    expect(field.value).toBe('one');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await settle();
    expect(field.value).toBe('');
  });

  it('a controlled value its owner keeps changes nothing', async () => {
    const { field, changes, settle } = mount('input', {
      controlled: { isRefusing: true },
    });
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    expect(changes).toHaveLength(1);
    expect(field.value).toBe('');
  });

  it('keeps its place when the owner kept the old value, for the keys after', async () => {
    const owner = { isRefusing: true };
    const { field, settle } = mount('input', { controlled: owner });
    // The owner is busy and keeps '' instead of 'two'.
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    expect(field.value).toBe('');
    owner.isRefusing = false;
    await userEvent.keyboard('hi');
    await settle();
    expect(field.value).toBe('hi');
    // 'two' isn't skipped, and 'hi' is the draft, not an edit of 'two'.
    await userEvent.keyboard('{ArrowUp}');
    await settle();
    expect(field.value).toBe('two');
    await userEvent.keyboard('{ArrowDown}');
    await settle();
    expect(field.value).toBe('hi');
    await userEvent.keyboard('{ArrowDown}');
    await settle();
    expect(field.value).toBe('hi');
  });

  it('leaves number, email and password inputs, read-only fields and open popups alone', async () => {
    const cases: readonly Record<string, string>[] = [
      { type: 'number' },
      { type: 'email' },
      { type: 'password' },
      { readonly: '' },
      { 'aria-expanded': 'true' },
    ];
    for (const attributes of cases) {
      const { field, changes } = mount('input', { attributes });
      await userEvent.keyboard('{ArrowUp}');
      // A number input's own step is an `input` change.
      const recalled = changes.filter(
        ({ change }) => change.reason === 'navigation',
      );
      expect(recalled, JSON.stringify(attributes)).toHaveLength(0);
      field.closest('uni-composer')!.remove();
    }
  });

  it('leaves keys with a modifier alone', async () => {
    const { field } = mount('input');
    await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}');
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(field.value).toBe('');
  });
});

/** 10 characters a row: monospace, 10ch wide, no padding. */
const ROWS = {
  style:
    'font: 16px/20px monospace; width: 10ch; padding: 0; border: 0; resize: none; overflow: hidden; box-sizing: content-box',
};

describe('createInputHistory in a textarea', () => {
  it('reaches the values only from the first line going up and the last going down', async () => {
    const { field } = mount('textarea', { history: ['one'] });
    await userEvent.keyboard('first{Enter}second');
    field.setSelectionRange(9, 9);
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('first\nsecond');
    expect(field.selectionStart).toBeLessThan(6);
    field.setSelectionRange(2, 2);
    await userEvent.keyboard('{ArrowDown}');
    expect(field.value).toBe('first\nsecond');
    field.setSelectionRange(2, 2);
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('one');
    await userEvent.keyboard('{ArrowDown}');
    expect(field.value).toBe('first\nsecond');
  });

  it('counts the rows a long line wraps onto', async () => {
    const { field } = mount('textarea', { history: ['one'], attributes: ROWS });
    // "aaaa bbbb " fills the first row; "cccc dddd" wraps to the second.
    await userEvent.keyboard('aaaa bbbb cccc dddd');
    expect(field.value).toBe('aaaa bbbb cccc dddd');
    // On the second row, ArrowUp moves the caret to the first.
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('aaaa bbbb cccc dddd');
    expect(field.selectionStart).toBeLessThan(10);
    // On the first row, ArrowDown moves it to the second.
    field.setSelectionRange(2, 2);
    await userEvent.keyboard('{ArrowDown}');
    expect(field.value).toBe('aaaa bbbb cccc dddd');
    expect(field.selectionStart).toBeGreaterThanOrEqual(10);
    // Back on the first row, ArrowUp brings back the earlier value.
    field.setSelectionRange(2, 2);
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('one');
    // And ArrowDown from its last row brings back the draft.
    await userEvent.keyboard('{ArrowDown}');
    expect(field.value).toBe('aaaa bbbb cccc dddd');
  });

  it('leaves the keys alone while text is selected', async () => {
    const { field } = mount('textarea', { history: ['one'] });
    await userEvent.keyboard('draft');
    field.setSelectionRange(0, 3);
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('draft');
  });

  it('leaves the keys to a popup open on the textarea, marked with data-open', async () => {
    const { field } = mount('textarea', {
      history: ['one'],
      attributes: { 'data-open': '' },
    });
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('');
    field.removeAttribute('data-open');
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('one');
  });

  it('leaves nothing behind in the page after measuring rows', async () => {
    const { field } = mount('textarea', { history: ['one'], attributes: ROWS });
    await userEvent.keyboard('aaaa bbbb cccc dddd');
    field.setSelectionRange(2, 2);
    const count = document.body.childElementCount;
    await userEvent.keyboard('{ArrowUp}');
    expect(field.value).toBe('one');
    expect(document.body.childElementCount).toBe(count);
  });
});
