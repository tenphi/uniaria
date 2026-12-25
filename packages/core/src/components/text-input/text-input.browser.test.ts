import { afterEach, describe, expect, it } from 'vitest';

import { changeOf, createHostBinder } from '../../dom';
import { createInstance } from '../../runtime';
import type { ChangeDetails } from '../../runtime';
import { textInput } from './text-input';

// TextInput has no element and no conformance suite of its own: TextField's
// covers it through composition (composition spec, Resolved questions 2).
// These cover what TextField never reaches: TextInput on its own.

const stops: (() => void)[] = [];

const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
  Reflect.deleteProperty(window, FALLBACKS);
});

/**
 * A started TextInput on an input in a form, its listeners delegated, as the
 * custom element does, and a field after it.
 */
function start(props: Record<string, unknown> = {}) {
  const form = document.createElement('form');
  const input = document.createElement('input');
  const after = document.createElement('input');
  form.append(input);
  document.body.append(form, after);
  const instance = createInstance(textInput, {
    props: props as never,
    env: { document },
  });
  const binder = createHostBinder(instance, form);
  binder.attach('root', input);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText' }),
    );
  };
  const setProps = (next: Record<string, unknown>) => {
    instance.setProps({ ...instance.getProps(), ...next } as never);
    instance.sync();
  };
  return { instance, form, input, after, type, setProps };
}

/** Waits for the native reset and the write after it. */
const afterReset = () => new Promise((resolve) => setTimeout(resolve, 20));

it('marks its input as its root, with its state', () => {
  const { input, setProps } = start({ isReadOnly: true });
  expect(input.getAttribute('data-uni')).toBe('text-input');
  expect(input.readOnly).toBe(true);
  expect(input.hasAttribute('data-readonly')).toBe(true);

  input.focus();
  expect(input.hasAttribute('data-focused')).toBe(true);
  setProps({ isReadOnly: false, isDisabled: true });
  expect(input.disabled).toBe(true);
  expect(input.hasAttribute('data-disabled')).toBe(true);
});

it('uncontrolled, typing sets the value and reports it', () => {
  const changes: string[] = [];
  const { instance, input, type } = start({
    defaultValue: 'a',
    onValueChange: (value: string) => changes.push(value),
  });
  expect(input.value).toBe('a');
  type('ab');
  type('abc');
  expect(changes).toEqual(['ab', 'abc']);
  expect(instance.getState().value).toBe('abc');
  expect(input.value).toBe('abc');
});

it('controlled, the typed text stays until the consumer answers, and goes back on blur', () => {
  const changes: string[] = [];
  const { input, after, type, setProps } = start({
    value: 'x',
    onValueChange: (value: string) => changes.push(value),
  });
  input.focus();
  type('xy');
  expect(changes).toEqual(['xy']);
  expect(input.value).toBe('xy');
  setProps({ value: 'xy' });
  expect(input.value).toBe('xy');

  type('xyz');
  expect(input.value).toBe('xyz');
  after.focus();
  expect(input.value).toBe('xy');
});

it('controlled, a value the consumer transforms wins over the typed text', () => {
  const { input, type, setProps } = start({
    value: '',
    onValueChange: (value: string) => setProps({ value: value.toUpperCase() }),
  });
  type('ab');
  expect(input.value).toBe('AB');
});

it('revert() drops the typed text and writes the value back', () => {
  const { instance, input, type } = start({ value: 'x' });
  input.focus();
  type('xq');
  expect(input.value).toBe('xq');
  instance.api.revert();
  expect(input.value).toBe('x');
  expect(instance.api.text()).toBe('x');
});

it('a form reset goes back to defaultValue, one set after mount included', async () => {
  const changes: string[] = [];
  const { form, input, type, setProps } = start({
    onValueChange: (value: string) => changes.push(value),
  });
  setProps({ defaultValue: 'late' });
  expect(input.value).toBe('late');
  type('typed');
  form.reset();
  await afterReset();
  expect(input.value).toBe('late');
  expect(changes).toEqual(['typed', 'late']);
});

it('controlled without a default, a form reset asks for the value it mounted with', async () => {
  const changes: string[] = [];
  const { form, input, setProps } = start({
    value: 'first',
    onValueChange: (value: string) => changes.push(value),
  });
  setProps({ value: 'second' });
  form.reset();
  await afterReset();
  expect(changes).toEqual(['first']);
  // Unanswered, the value stays, written again after the native reset.
  expect(input.value).toBe('second');
});

/**
 * A font named, not `monospace`: each engine maps that to a font of its
 * own, and in CI's image one is 8px wide and taller than a 20px line.
 * Liberation Mono's glyphs fit the line.
 */
const TEXTAREA_FONT = '16px/20px "Liberation Mono", monospace';

/** How wide `text` is in the textareas' font. */
function textWidth(text: string): number {
  const context = document.createElement('canvas').getContext('2d')!;
  context.font = TEXTAREA_FONT;
  return context.measureText(text).width;
}

/**
 * A started TextInput on a textarea with 20px lines and no box, so its
 * height is its lines times 20 while it grows; `style` adds to it.
 */
function startTextarea(props: Record<string, unknown> = {}, style = '') {
  const textarea = document.createElement('textarea');
  textarea.rows = 1;
  textarea.setAttribute(
    'style',
    `font: ${TEXTAREA_FONT}; padding: 0; border: 0; width: 240px; resize: none; ${style}`,
  );
  document.body.append(textarea);
  const instance = createInstance(textInput, {
    props: props as never,
    env: { document },
  });
  const binder = createHostBinder(instance, document.body);
  binder.attach('root', textarea);
  instance.start();
  binder.start();
  stops.push(() => {
    binder.stop();
    instance.stop();
  });
  const type = (text: string) => {
    textarea.value = text;
    textarea.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText' }),
    );
  };
  const setProps = (next: Record<string, unknown>) => {
    instance.setProps({ ...instance.getProps(), ...next } as never);
    instance.sync();
  };
  const height = () => textarea.getBoundingClientRect().height;
  return { instance, textarea, type, setProps, height };
}

/** A consumer's `onValueChange` that cancels what isn't digits. */
function digitsOnly(seen: string[] = []) {
  return (value: string, details: ChangeDetails) => {
    seen.push(value);
    if (!/^\d*$/.test(value)) details.cancel();
  };
}

/** Types `text` with the caret at `caret`, as one `input` event. */
function edit(
  input: HTMLInputElement,
  text: string,
  caret: number,
  init: InputEventInit = {},
) {
  input.value = text;
  input.setSelectionRange(caret, caret);
  input.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      inputType: 'insertText',
      ...init,
    }),
  );
}

describe('an owner that answers later', () => {
  const late = (value: string, props: Record<string, unknown> = {}) => {
    const heard: string[] = [];
    const field = start({
      value,
      onValueChange: (next: string) => heard.push(next),
      ...props,
    });
    field.input.focus();
    return { ...field, heard };
  };

  it('hears the text it still holds once that is typed again', () => {
    const { input, type, setProps, heard } = late('ab');
    type('a');
    type('ab');
    expect(heard).toEqual(['a', 'ab']);
    setProps({ value: 'a' });
    expect(input.value).toBe('ab');
    setProps({ value: 'ab' });
    input.blur();
    expect(input.value).toBe('ab');
  });

  it('may answer only the last of several', () => {
    const { input, type, setProps, heard } = late('ab');
    for (const text of ['a', 'ab', 'abc']) type(text);
    setProps({ value: 'abc' });
    type('ab');
    expect(heard).toEqual(['a', 'ab', 'abc', 'ab']);
    setProps({ value: 'ab' });
    input.blur();
    expect(input.value).toBe('ab');
  });

  it('hears nothing for an event that leaves the text as it was', () => {
    const { type, heard } = late('ab');
    type('a');
    type('a');
    type('ab');
    type('ab');
    expect(heard).toEqual(['a', 'ab']);
  });

  it('hears a clear back to the empty text it holds', () => {
    const { instance, input, type, setProps, heard } = late('');
    type('a');
    instance.api.setText('', changeOf('clear'));
    expect(heard).toEqual(['a', '']);
    setProps({ value: 'a' });
    setProps({ value: '' });
    expect(input.value).toBe('');
  });

  it('may cancel it: the text from before stays', () => {
    const { input, type } = late('ab', {
      onValueChange: (next: string, details: ChangeDetails) => {
        if (next === 'ab') details.cancel();
      },
    });
    type('a');
    type('ab');
    expect(input.value).toBe('a');
  });
});

describe('filtering keystrokes', () => {
  it('a cancelled edit puts back the text and moves the caret back by what it added', () => {
    const seen: string[] = [];
    const { instance, input } = start({
      defaultValue: '12',
      onValueChange: digitsOnly(seen),
    });
    input.focus();
    edit(input, '1ab2', 3);
    expect(input.value).toBe('12');
    expect([input.selectionStart, input.selectionEnd]).toEqual([1, 1]);
    expect(instance.getState().value).toBe('12');
    expect(seen).toEqual(['1ab2']);
  });

  it('a cancelled deletion puts the deleted text back, the caret after it', () => {
    const { input } = start({
      defaultValue: '12',
      onValueChange: (value: string, details: ChangeDetails) => {
        if (value.length < 2) details.cancel();
      },
    });
    input.focus();
    edit(input, '1', 1, { inputType: 'deleteContentBackward' });
    expect(input.value).toBe('12');
    expect(input.selectionStart).toBe(2);
  });

  it("controlled, a cancelled edit keeps a draft the owner hasn't answered", () => {
    const { input, type } = start({
      value: '1',
      onValueChange: digitsOnly(),
    });
    input.focus();
    type('12');
    expect(input.value).toBe('12');
    edit(input, '12x', 3);
    expect(input.value).toBe('12');
    expect(input.selectionStart).toBe(2);
  });

  it('mid-composition, a cancelled step stays until compositionend, then the text and caret go back', () => {
    const seen: string[] = [];
    const { instance, input } = start({
      defaultValue: '1',
      onValueChange: digitsOnly(seen),
    });
    input.focus();
    input.setSelectionRange(1, 1);
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    edit(input, '1k', 2, {
      isComposing: true,
      inputType: 'insertCompositionText',
    });
    edit(input, '1か', 2, {
      isComposing: true,
      inputType: 'insertCompositionText',
    });
    expect(input.value).toBe('1か');
    expect(seen).toEqual(['1k', '1か']);

    input.dispatchEvent(new CompositionEvent('compositionend'));
    expect(input.value).toBe('1');
    expect(input.selectionStart).toBe(1);
    expect(instance.getState().value).toBe('1');
    // An input event that repeats the text after compositionend reports
    // nothing.
    edit(input, '1', 1);
    expect(seen).toEqual(['1k', '1か']);
  });

  it('a composition step the consumer accepts ends the wait', () => {
    const { instance, input } = start({
      onValueChange: (value: string, details: ChangeDetails) => {
        if (value.includes('x')) details.cancel();
      },
    });
    input.focus();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    edit(input, 'x', 1, { isComposing: true });
    edit(input, 'y', 1, { isComposing: true });
    input.dispatchEvent(new CompositionEvent('compositionend'));
    expect(input.value).toBe('y');
    expect(instance.getState().value).toBe('y');
  });

  it('a text set from elsewhere mid-composition is written at once, and ends the composition', () => {
    const seen: string[] = [];
    const { instance, input } = start({
      onValueChange: (value: string) => seen.push(value),
    });
    input.focus();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    edit(input, 'か', 1, {
      isComposing: true,
      inputType: 'insertCompositionText',
    });
    expect(input.value).toBe('か');

    instance.api.setText('', changeOf('clear'));
    expect(input.value).toBe('');
    expect(instance.getState().value).toBe('');
    // A value from outside is written now too, with no composition to wait
    // for, and a compositionend that comes late puts nothing back.
    input.dispatchEvent(new CompositionEvent('compositionend'));
    expect(input.value).toBe('');
    expect(seen).toEqual(['か', '']);
  });

  it('a text set from elsewhere that the consumer cancels leaves the composition alone', () => {
    const { instance, input } = start({
      onValueChange: (value: string, details: ChangeDetails) => {
        if (value === '') details.cancel();
      },
    });
    input.focus();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    edit(input, 'か', 1, {
      isComposing: true,
      inputType: 'insertCompositionText',
    });
    expect(instance.api.setText('', changeOf('clear'))).toBe(false);
    expect(input.value).toBe('か');
    expect(instance.api.isComposing()).toBe(true);
  });

  it('an input event that leaves the text as it was reports nothing', () => {
    const seen: string[] = [];
    const { input } = start({
      defaultValue: 'abc',
      onValueChange: (value: string) => seen.push(value),
    });
    edit(input, 'abc', 3);
    expect(seen).toEqual([]);
  });
});

describe('submit shortcut', () => {
  /** Presses Enter on `target`, and returns whether it was prevented. */
  function enter(target: HTMLElement, init: KeyboardEventInit = {}): boolean {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
      ...init,
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('reports valueSubmit with the text and its details, once per held key', () => {
    const submits: [string, ChangeDetails][] = [];
    const { textarea, type } = startTextarea({
      submitShortcut: 'enter',
      onValueSubmit: (value: string, details: ChangeDetails) =>
        submits.push([value, details]),
    });
    type('hi');
    expect(enter(textarea)).toBe(true);
    expect(enter(textarea, { repeat: true })).toBe(true);
    expect(submits).toHaveLength(1);
    const [value, details] = submits[0]!;
    expect(value).toBe('hi');
    expect(details.reason).toBe('submit');
    expect(details.source).toBe('keyboard');
    expect((details.event as Event).type).toBe('keydown');
  });

  it('skips a prevented key, a composing key and a disabled field; a read-only one submits', () => {
    const submits: string[] = [];
    const { textarea, setProps } = startTextarea({
      submitShortcut: 'enter',
      defaultValue: 'hi',
      onValueSubmit: (value: string) => submits.push(value),
    });
    const prevented = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    prevented.preventDefault();
    textarea.dispatchEvent(prevented);
    expect(enter(textarea, { isComposing: true })).toBe(false);
    expect(enter(textarea, { keyCode: 229 })).toBe(false);
    setProps({ isDisabled: true });
    expect(enter(textarea)).toBe(false);
    expect(submits).toEqual([]);

    setProps({ isDisabled: false, isReadOnly: true });
    expect(enter(textarea)).toBe(true);
    expect(submits).toEqual(['hi']);
  });

  it('takes no other string as a shortcut, such as an attribute in capitals', () => {
    const submits: string[] = [];
    const { textarea } = startTextarea({
      submitShortcut: 'Mod+Enter',
      onValueSubmit: (value: string) => submits.push(value),
    });
    expect(enter(textarea)).toBe(false);
    expect(enter(textarea, { metaKey: true })).toBe(false);
    expect(enter(textarea, { ctrlKey: true })).toBe(false);
    expect(submits).toEqual([]);
  });

  it('submits the form the textarea names, through requestSubmit', () => {
    const form = document.createElement('form');
    form.id = 'compose';
    document.body.append(form);
    let submitted = 0;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submitted++;
    });
    const submits: string[] = [];
    const { textarea } = startTextarea({
      submitShortcut: 'mod+enter',
      onValueSubmit: (value: string) => submits.push(value),
    });
    textarea.setAttribute('form', 'compose');
    const isMac = /^Mac/i.test(navigator.platform);
    expect(enter(textarea, isMac ? { metaKey: true } : { ctrlKey: true })).toBe(
      true,
    );
    expect(submitted).toBe(1);
    expect(submits).toEqual([]);
  });
});

describe('growing a textarea', () => {
  it('sets field-sizing inline where the browser has it, and removes it when turned off', ({
    skip,
  }) => {
    if (!CSS.supports('field-sizing', 'content')) skip();
    const { textarea, setProps } = startTextarea({ shouldAutoResize: true });
    expect(textarea.style.getPropertyValue('field-sizing')).toBe('content');
    setProps({ shouldAutoResize: false });
    expect(textarea.style.getPropertyValue('field-sizing')).toBe('');
  });

  it('turned off and on after a drag, grows again over the dragged height', ({
    skip,
  }) => {
    if (!CSS.supports('field-sizing', 'content')) skip();
    const { textarea, setProps } = startTextarea({ shouldAutoResize: true });
    // The resize handle writes an inline height, which stops the growing.
    textarea.style.height = '100px';
    setProps({ shouldAutoResize: false });
    expect(textarea.style.height).toBe('100px');
    setProps({ shouldAutoResize: true });
    expect(textarea.style.height).toBe('');
    expect(textarea.style.getPropertyValue('field-sizing')).toBe('content');
  });

  describe('without field-sizing', () => {
    const fallback = () => {
      Reflect.set(window, FALLBACKS, { fieldSizing: false });
    };

    it('measures a mirror as the text grows and shrinks, and never sets field-sizing', () => {
      fallback();
      const { textarea, type, height } = startTextarea({
        shouldAutoResize: true,
      });
      expect(textarea.style.getPropertyValue('field-sizing')).toBe('');
      expect(height()).toBe(20);
      type('a\nb\nc');
      expect(height()).toBe(60);
      expect(textarea.style.height).toBe('60px');
      type('a');
      expect(height()).toBe(20);
      // The mirror sits outside the consumer's tree, hidden.
      const mirror = document.body.lastElementChild!;
      expect(mirror).not.toBe(textarea);
      expect(mirror.getAttribute('aria-hidden')).toBe('true');
    });

    it('measures a value set from outside, and the placeholder while empty', () => {
      fallback();
      const { textarea, setProps, height } = startTextarea({
        shouldAutoResize: true,
        value: 'one',
      });
      setProps({ value: 'one\ntwo\nthree\nfour' });
      expect(height()).toBe(80);
      textarea.placeholder = 'a\nb';
      setProps({ value: '' });
      expect(height()).toBe(40);
    });

    it('adds padding and borders under border-box, and stops at max-height', () => {
      fallback();
      const { textarea, type, height } = startTextarea(
        { shouldAutoResize: true },
        'box-sizing: border-box; padding: 4px; border: 1px solid; max-height: 70px;',
      );
      expect(height()).toBe(30);
      type('a\nb');
      expect(height()).toBe(50);
      type('a\nb\nc\nd\ne');
      expect(height()).toBe(70);
      expect(textarea.scrollHeight).toBeGreaterThan(textarea.clientHeight);
    });

    it('measures again when its width changes', async () => {
      fallback();
      const text = 'x '.repeat(15);
      const width = textWidth(text);
      const { textarea, type, height } = startTextarea(
        { shouldAutoResize: true },
        `width: ${Math.floor(width * 0.6)}px;`,
      );
      type(text);
      expect(height()).toBe(40);
      textarea.style.width = `${Math.ceil(width * 1.5)}px`;
      await expect.poll(height).toBe(20);
    });

    it("leaves the consumer's inline height alone, and stops once someone else writes one", () => {
      fallback();
      const own = startTextarea({ shouldAutoResize: true }, 'height: 50px;');
      own.type('a\nb\nc');
      expect(own.height()).toBe(50);

      const { textarea, type, height, setProps } = startTextarea({
        shouldAutoResize: true,
      });
      textarea.style.height = '100px';
      type('a\nb');
      expect(height()).toBe(100);
      setProps({ shouldAutoResize: false });
      expect(textarea.style.height).toBe('100px');
      // Turned on again, it measures over the height that stopped it.
      setProps({ shouldAutoResize: true });
      expect(textarea.style.height).toBe('40px');
      // The consumer's own height, there before it started, stays.
      own.setProps({ shouldAutoResize: false });
      own.setProps({ shouldAutoResize: true });
      expect(own.textarea.style.height).toBe('50px');
    });

    it('keeps a dragged height when it stops and starts again, as on a remount', () => {
      fallback();
      const { instance, textarea, type } = startTextarea({
        shouldAutoResize: true,
      });
      textarea.style.height = '100px';
      type('a\nb');
      instance.stop();
      instance.start();
      type('a\nb\nc');
      expect(textarea.style.height).toBe('100px');
    });

    it('measures the layout width, under a scaled ancestor too', () => {
      fallback();
      document.body.style.transform = 'scale(0.5)';
      stops.push(() => document.body.style.removeProperty('transform'));
      const text = 'x '.repeat(15);
      // One line wide, though half as wide on screen.
      const { textarea, type } = startTextarea(
        { shouldAutoResize: true },
        `width: ${Math.ceil(textWidth(text) * 1.5)}px;`,
      );
      type(text);
      expect(textarea.style.height).toBe('20px');
      type(`${text}\n${text}`);
      expect(textarea.style.height).toBe('40px');
    });

    it('removes its height and the mirror when turned off', () => {
      fallback();
      const { textarea, type, setProps } = startTextarea({
        shouldAutoResize: true,
      });
      type('a\nb');
      expect(textarea.style.height).toBe('40px');
      setProps({ shouldAutoResize: false });
      expect(textarea.style.height).toBe('');
      expect(document.body.children).toHaveLength(1);
    });
  });
});

describe('in a disabled fieldset', () => {
  /** Lets the fieldset's change reach the input, and the flush after it. */
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  /** A started TextInput on an input inside a `<fieldset>`. */
  function startInSet(props: Record<string, unknown> = {}) {
    const set = document.createElement('fieldset');
    const input = document.createElement('input');
    set.append(input);
    document.body.append(set);
    const instance = createInstance(textInput, {
      props: props as never,
      env: { document },
    });
    const binder = createHostBinder(instance, set);
    binder.attach('root', input);
    instance.start();
    binder.start();
    stops.push(() => {
      binder.stop();
      instance.stop();
    });
    return { instance, set, input };
  }

  it('follows the set live, and leaves the input to the browser', async () => {
    const { instance, set, input } = startInSet();
    set.disabled = true;
    await settle();
    expect(instance.getState().isDisabled).toBe(true);
    expect(input.hasAttribute('data-disabled')).toBe(true);
    expect(input.matches(':disabled')).toBe(true);
    expect(input.hasAttribute('disabled')).toBe(false);

    // The browser enables the input with the set, in the same task.
    set.disabled = false;
    expect(input.matches(':disabled')).toBe(false);
    await settle();
    expect(instance.getState().isDisabled).toBe(false);
    expect(input.hasAttribute('data-disabled')).toBe(false);
  });

  it('keeps its own isDisabled as the native disabled', async () => {
    const { instance, set, input } = startInSet({ isDisabled: true });
    set.disabled = true;
    await settle();
    set.disabled = false;
    await settle();
    expect(input.hasAttribute('disabled')).toBe(true);
    expect(instance.getState().isDisabled).toBe(true);
  });

  it('submits nothing from a textarea in the set', async () => {
    const set = document.createElement('fieldset');
    const textarea = document.createElement('textarea');
    set.append(textarea);
    document.body.append(set);
    const submits: string[] = [];
    const instance = createInstance(textInput, {
      props: {
        submitShortcut: 'enter',
        onValueSubmit: (value: string) => submits.push(value),
      } as never,
      env: { document },
    });
    const binder = createHostBinder(instance, set);
    binder.attach('root', textarea);
    instance.start();
    binder.start();
    stops.push(() => {
      binder.stop();
      instance.stop();
    });
    const enter = () =>
      textarea.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
        }),
      );

    set.disabled = true;
    await settle();
    enter();
    expect(submits).toEqual([]);
    set.disabled = false;
    await settle();
    enter();
    expect(submits).toEqual(['']);
  });
});
