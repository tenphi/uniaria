/**
 * Typing while the owner still has to answer older texts, and changes them
 * (#669): capitals and card numbers, in every component that types through
 * TextInput. Which answer belongs to which text is
 * `text-input/answer.test.ts`'s.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { StrictMode, useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { useCombobox } from './combobox';
import { useTagField } from './tag-field';
import { useTextField } from './text-field';

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  answers = [];
});
afterEach(async () => {
  await releaseInput();
  root.unmount();
  container.remove();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const inputOf = () => container.querySelector('input')!;
const upper = (text: string) => text.toUpperCase();
const card = (text: string) =>
  text.replace(/\D/g, '').replace(/(.{4})(?=.)/g, '$1 ');

interface FieldProps {
  readonly change: (text: string) => string;
  /** It answers the last text alone. */
  readonly isDebounced?: boolean;
}

/** Sets the owner's text from outside. */
let set: (text: string) => void;

/** What the owner still has to say, the oldest first. */
let answers: (() => void)[] = [];
/** The owner answers until `left` texts wait: no clock decides when. */
const answer = async (left = 0) => {
  while (answers.length > left) {
    flushSync(answers.shift()!);
    await wait(0);
  }
};

function useOwner({ change, isDebounced }: FieldProps) {
  const [text, setText] = useState('');
  set = setText;
  return [
    text,
    (next = '') => {
      if (isDebounced) answers = [];
      answers.push(() => setText(change(next)));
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
  const { parts } = useCombobox({ items: [], inputValue, onInputChange });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Pick" />
    </div>
  );
}

const show = async (node: ReactNode) => {
  flushSync(() => root.render(<StrictMode>{node}</StrictMode>));
  await wait(20);
  inputOf().focus();
};
/** Types while the owner is `late` texts behind. */
const type = async (text: string, late = 3) => {
  for (const key of text) {
    await keyboard.press(key === ' ' ? 'Space' : key);
    await answer(late);
  }
};

it.each([
  ['TextField', Text],
  ['TagField', Tags],
  ['Combobox', Pick],
])('capitals that come late lose no letter: %s', async (_name, Field) => {
  await show(<Field change={upper} />);
  await type('wzwz wyy');
  // Still the person's own, until the last answer is there.
  expect(inputOf().value).toBe('wzwz wyy');
  await answer();
  expect(inputOf().value).toBe('WZWZ WYY');
});

it('a card number in groups that come late loses no digit', async () => {
  await show(<Text change={card} />);
  await type('123456789');
  await answer();
  expect(inputOf().value).toBe('1234 5678 9');
  expect(inputOf().selectionStart).toBe(11);
});

it('typing in the middle stays there', async () => {
  await show(<Text change={upper} />);
  await type('ad');
  await answer();
  inputOf().setSelectionRange(1, 1);
  await type('bbcc');
  await answer();
  expect(inputOf().value).toBe('ABBCCD');
  expect(inputOf().selectionStart).toBe(5);
});

it('an echo of an older letter leaves the case of the newest', async () => {
  await show(<Text change={(text) => text} />);
  await type('C', Infinity);
  await keyboard.press('Backspace');
  await type('c', Infinity);
  // The first of three is answered: "C".
  await answer(2);
  expect(inputOf().value).toBe('c');
  await answer();
  expect(inputOf().value).toBe('c');
});

it('dashes that come late for spaces lose no letter', async () => {
  await show(<Text change={(text) => text.replace(/ /g, '-')} />);
  await type(' 1acb');
  expect(inputOf().value).toBe(' 1acb');
  await answer();
  expect(inputOf().value).toBe('-1acb');
});

it('an owner that answers only the last text is shown once it has', async () => {
  await show(<Text change={upper} isDebounced />);
  await type('hello');
  expect(inputOf().value).toBe('hello');
  await answer();
  expect(inputOf().value).toBe('HELLO');
});

it('a text of the owner’s own replaces letters that still wait', async () => {
  await show(<Text change={upper} />);
  await type('se', Infinity);
  flushSync(() => set('SERVER TEXT'));
  expect(inputOf().value).toBe('SERVER TEXT');
});

it('a clear does too', async () => {
  await show(<Text change={upper} />);
  await type('a');
  await answer();
  await type('bc', Infinity);
  flushSync(() => set(''));
  expect(inputOf().value).toBe('');
});

it('leaving the field shows what the owner holds', async () => {
  await show(<Text change={upper} />);
  await type('ab', Infinity);
  inputOf().blur();
  expect(inputOf().value).toBe('');
  await answer();
  expect(inputOf().value).toBe('AB');
});
