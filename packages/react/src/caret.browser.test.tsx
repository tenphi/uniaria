/**
 * The caret as the owner of a text answers with another one than was typed
 * (#591): at once and late, in every component that types through TextInput.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useCombobox } from './combobox';
import { useNumberField } from './number-field';
import { useOneTimeCodeField } from './one-time-code-field';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

let root: Root;
let container: HTMLElement;
let renders = 0;

beforeEach(() => {
  renders = 0;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  container.remove();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const inputOf = () => container.querySelector('input')!;
/** The text, with a bar at the caret or around what is selected. */
const shown = () => {
  const { value, selectionStart, selectionEnd } = inputOf();
  const [start, end] = [selectionStart!, selectionEnd!];
  return start === end
    ? `${value.slice(0, start)}|${value.slice(start)}`
    : `${value.slice(0, start)}[${value.slice(start, end)}]${value.slice(end)}`;
};

const upper = (text: string) => text.toUpperCase();
const digits = (text: string) => text.replace(/\D/g, '');
const card = (text: string) => digits(text).replace(/(.{4})(?=.)/g, '$1 ');

/**
 * Settles once all keys of a `press()` are typed. A late owner counts its
 * delay from there: on a busy machine its answer came between two keys, which
 * is another case (#669).
 */
let typed: Promise<unknown> = Promise.resolve();

interface FieldProps {
  readonly first: string;
  readonly change: (text: string) => string;
  readonly delay?: number;
}

function useOwner({ first, change, delay }: FieldProps) {
  renders++;
  const [text, setText] = useState(first);
  return [
    text,
    (next = '') => {
      if (delay === undefined) setText(change(next));
      else {
        void typed.then(() => setTimeout(() => setText(change(next)), delay));
      }
    },
  ] as const;
}

function Text(props: FieldProps) {
  const [value, onValueChange] = useOwner(props);
  const { parts } = useTextField({ value, onValueChange });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Text" />
    </div>
  );
}

function Code(props: FieldProps) {
  const [value, onValueChange] = useOwner(props);
  const code = useOneTimeCodeField({
    value,
    onValueChange,
    characters: /[0-9a-f]/i,
  });
  return (
    <div {...code.parts.root}>
      <div {...code.parts.wrapper}>
        {['0', '1', '2', '3', '4', '5'].map((key) => (
          <span key={key} {...code.getItemProps('slot', key)} />
        ))}
        <input {...code.parts.input} aria-label="Code" />
      </div>
    </div>
  );
}

function Tags(props: FieldProps) {
  const [inputValue, onInputChange] = useOwner(props);
  const { parts } = useTagField({ inputValue, onInputChange });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Tags" />
    </div>
  );
}

function Pick(props: FieldProps) {
  const [inputValue, onInputChange] = useOwner(props);
  const { parts } = useCombobox({
    items: [],
    inputValue,
    onInputChange,
  });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Pick" />
    </div>
  );
}

const show = async (node: ReactNode, caret: number, end = caret) => {
  flushSync(() => root.render(node));
  await wait(20);
  inputOf().focus();
  inputOf().setSelectionRange(caret, end);
  await wait(20);
};

describe.each([
  ['at once', undefined],
  ['late', 60],
])('an owner that answers %s', (_name, delay) => {
  const press = async (...keys: string[]) => {
    const type = async () => {
      for (const key of keys) await keyboard.press(key);
    };
    await (typed = type());
    await wait((delay ?? 0) * 2 + 20);
  };

  it.each([
    ['TextField', Text],
    ['OneTimeCodeField', Code],
    ['TagField', Tags],
    ['Combobox', Pick],
  ])('capitals in the middle of a %s', async (_field, Field) => {
    await show(
      <StrictMode>
        <Field first="A2" change={upper} delay={delay} />
      </StrictMode>,
      1,
    );
    await press('b');
    await expect.poll(shown).toBe('AB|2');
    await press('c');
    await expect.poll(shown).toBe('ABC|2');
  });

  it('capitals over a full code', async () => {
    await show(<Code first="AAAAAA" change={upper} delay={delay} />, 1);
    await press('b');
    await press('c');
    await expect.poll(shown).toBe('ABC|AAA');
  });

  it('a card number, in groups', async () => {
    await show(<Text first="1234 678" change={card} delay={delay} />, 4);
    await press('5');
    await expect.poll(shown).toBe('1234 5|678');
    await press('Backspace');
    await expect.poll(shown).toBe('1234 |678');
    await press('Backspace');
    // The owner holds that text already, so it has nothing to say.
    await expect.poll(shown).toBe('1234|678');
    await press('Backspace');
    await expect.poll(shown).toBe('123|6 78');
    await press('9', '9');
    await expect.poll(shown).toBe('1239 9|678');
  });

  it('Delete goes on past a space that comes back', async () => {
    await show(<Text first="1234 5678" change={card} delay={delay} />, 4);
    await press('Delete');
    await expect.poll(shown).toBe('1234|5678');
    await press('Delete');
    await expect.poll(shown).toBe('1234 |678');
  });

  it('a selection typed over', async () => {
    await show(<Text first="ABCDE" change={upper} delay={delay} />, 1, 4);
    await press('x');
    await expect.poll(shown).toBe('AX|E');
  });

  it('at the end, the end', async () => {
    await show(<Text first="1234" change={card} delay={delay} />, 4);
    await press('5');
    await expect.poll(shown).toBe('1234 5|');
  });

  it('more than one key before the answer', async () => {
    await show(<Text first="A2" change={upper} delay={delay} />, 1);
    await press('b', 'c', 'd');
    await expect.poll(shown).toBe('ABCD|2');
  });

  it('renders once for each answer', async () => {
    await show(<Text first="A2" change={upper} delay={delay} />, 1);
    renders = 0;
    await press('b');
    await expect.poll(() => renders).toBe(1);
  });
});

it('a selection made before the answer comes', async () => {
  await show(<Text first="ABCD" change={upper} delay={80} />, 4);
  await keyboard.press('e');
  inputOf().setSelectionRange(1, 3, 'backward');
  await wait(150);
  await expect.poll(shown).toBe('A[BC]DE');
  expect(inputOf().selectionDirection).toBe('backward');
});

it('a text that nobody typed puts the caret at the end, as a browser does', async () => {
  let set: (text: string) => void;
  function Outside() {
    const [value, setValue] = useState('ab');
    set = setValue;
    const { parts } = useTextField({ value, onValueChange: setValue });
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Text" />
      </div>
    );
  }
  await show(<Outside />, 1);
  flushSync(() => set('xyz'));
  expect(shown()).toBe('xyz|');
  // Typed, echoed, and only then another one from elsewhere.
  await keyboard.press('ArrowLeft');
  await keyboard.press('1');
  expect(shown()).toBe('xy1|z');
  inputOf().blur();
  inputOf().focus();
  flushSync(() => set('news'));
  expect(shown()).toBe('news|');
});

it('writes nothing while an input method composes, and keeps the caret then', async () => {
  await show(<Text first="A2" change={upper} />, 1);
  const input = inputOf();
  const compose = (text: string, caret: number) => {
    input.value = text;
    input.setSelectionRange(caret, caret);
    input.dispatchEvent(
      new InputEvent('input', {
        bubbles: true,
        isComposing: true,
        inputType: 'insertCompositionText',
      }),
    );
  };
  input.dispatchEvent(
    new CompositionEvent('compositionstart', { bubbles: true }),
  );
  for (const [text, caret] of [
    ['Ab2', 2],
    ['Abc2', 3],
  ] as const) {
    compose(text, caret);
    await wait(10);
    expect(input.value).toBe(text);
    expect(input.selectionStart).toBe(caret);
  }
  input.dispatchEvent(
    new CompositionEvent('compositionend', { bubbles: true }),
  );
  await wait(10);
  expect(shown()).toBe('ABC|2');
});

it('undo leaves the text and the value the same', async () => {
  await show(<Text first="A2" change={upper} />, 1);
  await keyboard.press('b');
  await keyboard.down('Control');
  await keyboard.press('z');
  await keyboard.up('Control');
  await wait(20);
  const { value } = inputOf();
  await keyboard.press('ArrowRight');
  expect(inputOf().value).toBe(value);
  expect(value).toBe(value.toUpperCase());
});

it('a NumberField groups its digits as it commits', async () => {
  function Count() {
    const { parts } = useNumberField({ defaultValue: 567, locale: 'en-US' });
    return (
      <div {...parts.root}>
        <input {...parts.input} aria-label="Count" />
      </div>
    );
  }
  await show(<Count />, 0);
  await keyboard.press('1');
  await keyboard.press('2');
  await keyboard.press('Enter');
  expect(shown()).toBe('12,|567');
});
