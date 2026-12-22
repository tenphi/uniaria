import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { createInstance, defineBehavior, prop } from '../runtime';
import { createHostBinder } from './host-binder';
import { createInlineEdit } from './inline-edit';
import type { InlineEditDetails, InlineEditOptions } from './inline-edit';

type Options = Partial<Omit<InlineEditOptions, 'input'>>;

const stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

/**
 * A title edited in place: a focusable display, and an input the "consumer"
 * renders while editing, a microtask after the change, as React does.
 */
function mount(options: Options = {}, { isTextarea = false } = {}) {
  const values: Record<string, string> = { '': 'Draft', a: 'Alpha', b: 'Beta' };
  const log: string[] = [];
  const record =
    (type: string) =>
    (details: InlineEditDetails, text = '') =>
      log.push(
        `${type} ${details.key || '-'} ${details.reason}${text ? ` ${text}` : ''}`,
      );
  const title = defineBehavior({
    name: 'title',
    parts: ['display', 'input'],
    props: { isLocked: prop(false) },
    setup(ctx) {
      return createInlineEdit(ctx, {
        input: 'input',
        isDisabled: () => ctx.props.isLocked(),
        value: (key) => values[key] ?? '',
        onCommit: (text, details) => {
          record('commit')(details, text);
          values[details.key] = text;
        },
        onCancel: record('cancel'),
        ...options,
      });
    },
    expose: ({ api }) => ({ editingKey: api.editingKey() }),
    connect: ({ api }) => ({
      display: { attrs: {}, on: api.displayHandlers() },
      input: { attrs: {}, on: api.inputHandlers },
    }),
  });
  const host = document.createElement('uni-title');
  const row = document.createElement('div');
  row.tabIndex = -1;
  row.id = 'row';
  const display = document.createElement('span');
  display.tabIndex = 0;
  display.id = 'display';
  display.textContent = 'Draft';
  const other = document.createElement('button');
  other.textContent = 'Other';
  row.append(display);
  host.append(row);
  document.body.append(host, other);
  const instance = createInstance(title, { props: {} });
  const binder = createHostBinder(instance, host);
  binder.attach('display', display);
  instance.start();
  binder.start();
  let field: HTMLInputElement | HTMLTextAreaElement | null = null;
  const unsubscribe = instance.subscribe(() => {
    queueMicrotask(() => {
      const isEditing = instance.getState().editingKey !== null;
      if (isEditing && !field) {
        field = document.createElement(isTextarea ? 'textarea' : 'input');
        row.append(field);
        binder.attach('input', field);
      } else if (!isEditing && field) {
        binder.attach('input', null);
        field.remove();
        field = null;
      }
    });
  });
  stops.push(() => {
    unsubscribe();
    binder.stop();
    instance.stop();
  });
  const input = () => field;
  const state = () => instance.getState();
  /** Waits for the rendered input to have focus. */
  const focused = () =>
    expect
      .poll(() => field !== null && document.activeElement === field)
      .toBe(true);
  return { instance, display, row, other, input, state, log, values, focused };
}

const key = (target: Element, init: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
};

describe('createInlineEdit', () => {
  it('starts on Enter with the text selected, saves on Enter and gives focus back', async () => {
    const { display, input, state, log, values } = mount();
    display.focus();
    await userEvent.keyboard('{Enter}');
    expect(state().editingKey).toBe('');
    await expect.poll(() => document.activeElement).toBe(input());
    const field = input()!;
    expect(field.value).toBe('Draft');
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 5]);
    await userEvent.keyboard('Final{Enter}');
    expect(log).toEqual(['commit - enter Final']);
    expect(values['']).toBe('Final');
    expect(state().editingKey).toBeNull();
    await expect.poll(() => document.activeElement).toBe(display);
  });

  it('starts on F2, and puts the text back on Escape', async () => {
    const { display, input, state, log } = mount();
    display.focus();
    await userEvent.keyboard('{F2}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('Changed');
    const escape = key(input()!, { key: 'Escape' });
    expect(escape.defaultPrevented).toBe(true);
    expect(log).toEqual(['cancel - escape']);
    expect(state().editingKey).toBeNull();
    await expect.poll(() => document.activeElement).toBe(display);
  });

  it('saves when focus leaves, and leaves focus where it went', async () => {
    const { display, input, other, log } = mount();
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('Moved');
    other.focus();
    expect(log).toEqual(['commit - blur Moved']);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(document.activeElement).toBe(other);
  });

  it('puts the text back when focus leaves, with shouldCommitOnBlur off', async () => {
    const { display, input, other, log } = mount({
      shouldCommitOnBlur: () => false,
    });
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('Moved');
    other.focus();
    expect(log).toEqual(['cancel - blur']);
  });

  it('keeps editing while the window is away', async () => {
    const { display, input, state, log } = mount();
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    // What the input hears when the window loses focus: it stays active.
    input()!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(state().editingKey).toBe('');
    expect(log).toEqual([]);
  });

  it('ends without onCommit for unchanged text, trims, and cancels empty text', async () => {
    const { display, input, log, values } = mount();
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('{Enter}');
    expect(log).toEqual([]);

    await expect.poll(() => document.activeElement).toBe(display);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('  Padded  {Enter}');
    expect(log).toEqual(['commit - enter Padded']);

    await expect.poll(() => document.activeElement).toBe(display);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('{Backspace}   {Enter}');
    expect(log.at(-1)).toBe('cancel - empty');
    expect(values['']).toBe('Padded');
  });

  it('saves empty and untrimmed text when asked', async () => {
    const { display, input, log } = mount({
      allowsEmpty: () => true,
      shouldTrim: () => false,
    });
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard(' x {Enter}');
    expect(log).toEqual(['commit - enter  x ']);
    await expect.poll(() => document.activeElement).toBe(display);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('{Backspace}{Enter}');
    expect(log.at(-1)).toBe('commit - enter');
  });

  it('keeps editing when onCommit refuses the text', async () => {
    const { display, input, state } = mount({ onCommit: () => false });
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('Bad{Enter}');
    expect(state().editingKey).toBe('');
    expect(document.activeElement).toBe(input());
    expect(input()!.value).toBe('Bad');
  });

  it('starts on a double click, or a click when asked', async () => {
    const { display, input, state } = mount();
    await userEvent.click(display);
    expect(state().editingKey).toBeNull();
    await userEvent.dblClick(display);
    expect(state().editingKey).toBe('');
    await expect.poll(() => document.activeElement).toBe(input());

    const clicked = mount({ startOn: () => 'click' });
    await userEvent.click(clicked.display);
    expect(clicked.state().editingKey).toBe('');

    const none = mount({ startOn: () => 'none' });
    await userEvent.dblClick(none.display);
    expect(none.state().editingKey).toBeNull();
  });

  it('starts over with a typed character only when asked', async () => {
    const { display, state } = mount();
    expect(key(display, { key: 'x' }).defaultPrevented).toBe(false);
    expect(state().editingKey).toBeNull();

    const typed = mount({ shouldStartOnType: () => true });
    expect(key(typed.display, { key: ' ' }).defaultPrevented).toBe(false);
    expect(
      key(typed.display, { key: 'x', ctrlKey: true }).defaultPrevented,
    ).toBe(false);
    expect(typed.state().editingKey).toBeNull();
    expect(key(typed.display, { key: '😀' }).defaultPrevented).toBe(true);
    await expect.poll(() => typed.input()?.value).toBe('😀');
    const field = typed.input()!;
    await expect.poll(() => document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([2, 2]);
  });

  it('leaves keys alone while an IME composes, and modified keys', async () => {
    const { display, input, state } = mount();
    expect(
      key(display, { key: 'Enter', isComposing: true }).defaultPrevented,
    ).toBe(false);
    expect(key(display, { key: 'Enter', altKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(state().editingKey).toBeNull();
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    key(input()!, { key: 'Enter', isComposing: true });
    key(input()!, { key: 'Escape', isComposing: true });
    expect(state().editingKey).toBe('');
  });

  it('makes Shift+Enter a new line in a textarea', async () => {
    const { display, input, state, log } = mount({}, { isTextarea: true });
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    const newline = key(input()!, { key: 'Enter', shiftKey: true });
    expect(newline.defaultPrevented).toBe(false);
    expect(state().editingKey).toBe('');
    key(input()!, { key: 'Enter' });
    expect(log).toEqual([]);
    expect(state().editingKey).toBeNull();
  });

  it('takes focus back when a closing menu takes it right after an action', async () => {
    const { instance, other, state, log, row, focused } = mount();
    other.focus();
    expect(instance.api.start()).toBe(true);
    await focused();
    // The menu gives focus back to its trigger as it closes.
    other.focus();
    expect(state().editingKey).toBe('');
    await focused();
    // Once typed in, leaving saves.
    await userEvent.keyboard('Renamed');
    other.focus();
    expect(log).toEqual(['commit - blur Renamed']);

    // With no event, Enter gives focus to the row around the input.
    expect(instance.api.start()).toBe(true);
    await focused();
    await userEvent.keyboard('Again{Enter}');
    await expect.poll(() => document.activeElement).toBe(row);
  });

  it('edits one key at a time, saving the one before', async () => {
    const { instance, input, state, log } = mount();
    instance.api.start('a');
    await expect.poll(() => input()?.value).toBe('Alpha');
    await userEvent.keyboard('A2');
    expect(instance.api.isEditing('a')).toBe(true);
    expect(instance.api.isEditing('b')).toBe(false);
    expect(instance.api.start('b')).toBe(true);
    expect(log).toEqual(['commit a action A2']);
    expect(state().editingKey).toBe('b');
    expect(instance.api.start('b')).toBe(false);
    instance.api.cancel();
    expect(log.at(-1)).toBe('cancel b action');
  });

  it('fills the input again for the next key when the same input stays', async () => {
    const { instance, input, state, log, values } = mount();
    instance.api.start('a');
    await expect.poll(() => input()?.value).toBe('Alpha');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('A2');
    const field = input();
    // From a handler or an action, which run in a batch: one flush, and the
    // input stays rendered for the next key.
    instance.batch(() => instance.api.start('b'));
    expect(state().editingKey).toBe('b');
    expect(input()).toBe(field);
    expect(field!.value).toBe('Beta');
    expect([field!.selectionStart, field!.selectionEnd]).toEqual([0, 4]);
    await userEvent.keyboard('B2{Enter}');
    expect(log).toEqual(['commit a action A2', 'commit b enter B2']);
    expect(values).toMatchObject({ a: 'A2', b: 'B2' });
  });

  it('starts the next key when the one being edited ends empty', async () => {
    const { instance, input, state, log } = mount();
    instance.api.start('a');
    await expect.poll(() => input()?.value).toBe('Alpha');
    await expect.poll(() => document.activeElement).toBe(input());
    await userEvent.keyboard('{Backspace}');
    expect(instance.api.start('b')).toBe(true);
    expect(log).toEqual(['cancel a empty']);
    expect(state().editingKey).toBe('b');
    await expect.poll(() => input()?.value).toBe('Beta');
  });

  it('saves once when onCommit renders without the input', async () => {
    let field: HTMLInputElement | HTMLTextAreaElement | null = null;
    const saved: string[] = [];
    const { display, input, log, state } = mount({
      // A consumer that renders the list again as soon as a name changes.
      onCommit: (text, details) => {
        saved.push(`${details.reason} ${text}`);
        field?.remove();
      },
    });
    display.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.activeElement).toBe(input());
    field = input();
    await userEvent.keyboard('Renamed{Enter}');
    expect(saved).toEqual(['enter Renamed']);
    expect(log).toEqual([]);
    expect(state().editingKey).toBeNull();
    await expect.poll(() => document.activeElement).toBe(display);
  });

  it('puts the text back when the key becomes disabled or the instance stops', async () => {
    const { instance, input, log } = mount();
    instance.api.start();
    await expect.poll(() => input()).not.toBeNull();
    instance.setProps({ isLocked: true });
    instance.sync();
    expect(log).toEqual(['cancel - action']);
    expect(instance.api.start()).toBe(false);

    instance.setProps({ isLocked: false });
    instance.sync();
    instance.api.start();
    instance.stop();
    expect(log).toEqual(['cancel - action', 'cancel - action']);
  });
});
