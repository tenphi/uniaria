/**
 * Text that is typed, chosen or cleared while the app still has to answer
 * earlier texts: Enter chooses what the person sees (#751), and what is typed
 * after leaving the field and coming back stays (#750). The answers are given
 * by hand, one by one.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAutocomplete } from './autocomplete';
import { useCombobox } from './combobox';
import { useCommandList } from './command-list';
import { useTextField } from './text-field';

let root: Root;
let container: HTMLElement;
/** What the app answers a text with; `undefined` says nothing. */
let change: (text: string) => string | undefined;
let isAtOnce: boolean;
let answers: (() => void)[];
let asked: string[];
let chosen: (string | null)[];
let setIt: (text: string) => void;

beforeEach(() => {
  change = (text) => text;
  isAtOnce = false;
  answers = [];
  asked = [];
  chosen = [];
  // All of it is within the second an answer counts for.
  vi.spyOn(Date, 'now').mockReturnValue(Date.now());
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await releaseInput();
  root.unmount();
  document.body.replaceChildren();
});

const later = (ms: number) =>
  vi.mocked(Date.now).mockReturnValue(Date.now() + ms);
const show = (node: ReactNode) => {
  flushSync(() =>
    root.render(
      <>
        {node}
        <button id="next" />
      </>,
    ),
  );
  input().focus();
};
const input = () => container.querySelector('input')!;
const keys = async (...all: string[]) => {
  for (const key of all) await keyboard.press(key);
};
const type = (text: string) => keys(...text);
/** What shows after each of the app's answers. */
const answerAll = () => {
  const shown: string[] = [];
  while (answers.length > 0) {
    flushSync(answers.shift()!);
    shown.push(input().value);
  }
  return shown;
};
const leave = () => container.querySelector<HTMLElement>('#next')!.focus();
/** Later than the task of the last key. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 5));
const answerNext = () => flushSync(answers.shift()!);

/** As a person does: focus leaves the field for the button. */
const pressReset = () => {
  const reset = container.querySelector<HTMLElement>('[type=reset]')!;
  reset.focus();
  flushSync(() => reset.click());
};

function useText(first = '') {
  const [text, setText] = useState(first);
  setIt = (next) => flushSync(() => setText(next));
  return [
    text,
    (next = '') => {
      asked.push(next);
      const given = change(next);
      if (given === undefined) return;
      if (isAtOnce) setText(given);
      else answers.push(() => setText(given));
    },
  ] as const;
}

const ITEMS = ['Apple', 'Fig', 'Pear'].map((textValue) => ({
  key: textValue.toLowerCase(),
  textValue,
}));

function Fruit({ first = '' }: { first?: string }) {
  const [inputValue, onInputChange] = useText(first);
  const { parts, getItemProps } = useCombobox({
    items: ITEMS,
    inputValue,
    onInputChange,
    defaultValue: first ? [first.toLowerCase()] : [],
    onValueChange: (next) => void chosen.push(next[0] ?? null),
  });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Fruit" />
      <div {...parts.popover}>
        <div {...parts.list}>
          {ITEMS.map(({ key, textValue }) => (
            <div key={key} {...getItemProps('option', key)}>
              {textValue}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

describe('Combobox (#751)', () => {
  it.each([
    ['Enter', ['Enter']],
    ['ArrowDown and Enter', ['ArrowDown', 'Enter']],
  ])('%s chooses what was typed, and its text stays', async (_, last) => {
    show(<Fruit />);
    await type('fig');
    await keys(...last);
    expect([chosen, asked.at(-1), input().value]).toEqual([
      ['fig'],
      'Fig',
      'Fig',
    ]);
    expect(answerAll()).toEqual(['Fig', 'Fig', 'Fig', 'Fig']);
  });

  it('Enter puts back a text that names nothing', async () => {
    show(<Fruit first="Pear" />);
    input().select();
    await type('xyz');
    await keys('Enter');
    expect(input().value).toBe('Pear');
    expect(answerAll().every((text) => text === 'Pear')).toBe(true);
    expect(chosen).toEqual([]);
  });

  it('Escape does, once the list is closed', async () => {
    show(<Fruit first="Pear" />);
    input().select();
    await type('fig');
    await keys('Escape', 'Escape');
    expect(input().value).toBe('Pear');
    expect(answerAll().every((text) => text === 'Pear')).toBe(true);
    expect(chosen).toEqual([]);
  });

  it('Enter counts the last letters, once the first are answered', async () => {
    show(<Fruit />);
    await type('f');
    await nextTask();
    answerNext();
    await type('ig');
    await keys('Enter');
    expect([chosen, input().value]).toEqual([['fig'], 'Fig']);
  });

  it('and where an answer comes right behind the last key', async () => {
    show(<Fruit />);
    await type('fi');
    input().value = 'fig';
    input().dispatchEvent(new InputEvent('input', { bubbles: true }));
    // It was due already: a page runs it before any later timer.
    answerNext();
    await nextTask();
    await keys('Enter');
    expect([chosen, input().value]).toEqual([['fig'], 'Fig']);
  });

  it('leaving chooses it too, and the text ends as chosen', async () => {
    show(<Fruit />);
    await type('fig');
    leave();
    // Out of the field it shows once the app has it.
    expect([chosen, input().value]).toEqual([['fig'], '']);
    expect(answerAll().at(-1)).toBe('Fig');
  });

  it('leaving with a text that names nothing ends with the one before', async () => {
    show(<Fruit first="Pear" />);
    input().select();
    await type('xyz');
    leave();
    expect(answerAll().at(-1)).toBe('Pear');
    expect(chosen).toEqual([]);
  });

  it('and what is typed after coming back to that one stays', async () => {
    show(<Fruit first="Pear" />);
    input().select();
    await type('xyz');
    leave();
    input().focus();
    await keys('End', 's');
    expect(new Set(answerAll())).toEqual(new Set(['Pears']));
  });

  it('what is typed after Enter stays', async () => {
    show(<Fruit />);
    await type('fig');
    await keys('Enter');
    await type('s');
    expect(new Set(answerAll())).toEqual(new Set(['Figs']));
  });

  it('what is typed after a pick with nothing typed before stays too', async () => {
    show(<Fruit />);
    await keys('ArrowDown', 'Enter');
    expect(asked).toEqual(['Apple']);
    await type('s');
    expect(new Set(answerAll())).toEqual(new Set(['s']));
  });

  it('an app that refuses in silence gets its own text once that second is over', async () => {
    change = () => undefined;
    show(<Fruit />);
    await type('fig');
    later(1000);
    await keys('Enter');
    expect([chosen, input().value]).toEqual([[], '']);
  });

  it('and as focus leaves, also where it comes right back', async () => {
    change = () => undefined;
    show(<Fruit />);
    await type('xyz');
    leave();
    input().focus();
    await keys('Shift');
    expect([chosen, input().value]).toEqual([[], '']);
  });

  it('an app that answers at once, and refuses one text, has refused it', async () => {
    isAtOnce = true;
    // At most three letters.
    change = (text) => (text.length > 3 ? undefined : text);
    show(<Fruit />);
    await type('figs');
    await keys('Enter');
    expect([chosen, input().value]).toEqual([['fig'], 'Fig']);
  });

  it('also after it set a text of its own meanwhile', async () => {
    isAtOnce = true;
    change = (text) => (/\d/.test(text) ? undefined : text);
    show(<Fruit />);
    await type('fi1');
    await nextTask();
    setIt('fig');
    await type('2');
    await keys('Enter');
    expect([chosen, input().value]).toEqual([['fig'], 'Fig']);
  });

  it('also where its first answer adds letters', async () => {
    isAtOnce = true;
    change = (text) =>
      ({ z1: 'fig' })[text] ?? (/z|x/.test(text) ? undefined : text);
    show(<Fruit />);
    await type('z1x');
    await keys('Enter');
    expect([chosen, input().value]).toEqual([['fig'], 'Fig']);
  });
});

describe('Combobox whose app holds the value and the text', () => {
  let value: readonly string[];
  let values: (() => void)[];
  beforeEach(() => {
    values = [];
  });
  /** An app that is faster with the value than with the text. */
  const answerBoth = () => {
    while (values.length > 0) flushSync(values.shift()!);
    answerAll();
  };
  function Both({ first = '' }: { first?: string }) {
    const [held, setHeld] = useState<readonly string[]>(
      first ? [first.toLowerCase()] : [],
    );
    value = held;
    const [inputValue, onInputChange] = useText(first);
    const { parts, getItemProps } = useCombobox({
      items: ITEMS,
      value: held,
      onValueChange: (next) => {
        chosen.push(next[0] ?? null);
        values.push(() => setHeld(next));
      },
      inputValue,
      onInputChange,
    });
    return (
      <form>
        <div {...parts.root}>
          <input {...parts.input} aria-label="Fruit" />
          <div {...parts.popover}>
            <div {...parts.list}>
              {ITEMS.map(({ key, textValue }) => (
                <div key={key} {...getItemProps('option', key)}>
                  {textValue}
                </div>
              ))}
            </div>
          </div>
        </div>
        <button type="reset">Reset</button>
      </form>
    );
  }

  it('two quick choices end with the last one, also after leaving', async () => {
    show(<Both />);
    await keys('ArrowDown', 'Enter', 'ArrowDown', 'ArrowDown', 'Enter');
    expect(chosen).toEqual(['apple', 'fig']);
    answerBoth();
    expect([value, input().value]).toEqual([['fig'], 'Fig']);
    leave();
    answerBoth();
    expect([chosen, value, input().value]).toEqual([
      ['apple', 'fig'],
      ['fig'],
      'Fig',
    ]);
  });

  it.each([
    ['', 'f'],
    ['Pear', 'f'],
  ])(
    'from "%s", "%s", then a press on Reset, ends as it began',
    async (first, typed) => {
      show(<Both first={first} />);
      await type(typed);
      pressReset();
      answerBoth();
      const key = first ? [first.toLowerCase()] : [];
      expect([value, input().value]).toEqual([key, first]);
      input().focus();
      leave();
      answerBoth();
      expect([value, input().value]).toEqual([key, first]);
    },
  );
});

function Search() {
  const [inputValue, onInputChange] = useText();
  const { parts, getItemProps } = useAutocomplete({
    items: ITEMS,
    inputValue,
    onInputChange,
  });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Fruit" />
      <div {...parts.list}>
        {ITEMS.map(({ key, textValue }) => (
          <div key={key} {...getItemProps('option', key)}>
            {textValue}
          </div>
        ))}
      </div>
    </div>
  );
}
function Commands() {
  const [inputValue, onInputChange] = useText();
  const { parts, getItemProps } = useCommandList({
    items: ITEMS,
    inputValue,
    onInputChange,
  });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Commands" />
      <div {...parts.list}>
        {ITEMS.map(({ key, textValue }) => (
          <div key={key} {...getItemProps('item', key)}>
            {textValue}
          </div>
        ))}
      </div>
    </div>
  );
}

it.each([
  ['Autocomplete', Search],
  ['CommandList', Commands],
])('%s: Escape empties the text for good (#751)', async (_name, Field) => {
  show(<Field />);
  await type('fig');
  await keys('Escape');
  expect([asked.at(-1), input().value]).toEqual(['', '']);
  expect(answerAll()).toEqual(['', '', '', '']);
});

function Name() {
  const [value, onValueChange] = useText();
  const { parts } = useTextField({ value, onValueChange });
  return (
    <form>
      <div {...parts.root}>
        <input {...parts.input} aria-label="Name" />
        <button {...parts.clear} type="button" data-testid="clear" />
      </div>
      <button type="reset">Reset</button>
    </form>
  );
}

describe('TextField (#750)', () => {
  it('keeps what is typed after leaving it and coming back', async () => {
    show(<Name />);
    await type('1');
    leave();
    expect(input().value).toBe('');
    input().focus();
    await type('2');
    flushSync(answers.shift()!);
    expect(input().value).toBe('2');
    await type('3');
    expect(asked).toEqual(['1', '2', '23']);
    expect(answerAll()).toEqual(['23', '23']);
  });

  it('also with a press on Reset in between', async () => {
    show(<Name />);
    await type('1');
    pressReset();
    expect([asked, input().value]).toEqual([['1', ''], '']);
    input().focus();
    await type('2');
    flushSync(answers.shift()!);
    await type('3');
    expect(asked.at(-1)).toBe('23');
    expect(answerAll()).toEqual(['23', '23', '23']);
  });

  it('also where the answers take longer than a second', async () => {
    show(<Name />);
    await type('1');
    leave();
    input().focus();
    await type('2');
    later(1500);
    expect(answerAll()).toEqual(['2', '2']);
  });

  it('also what is typed long after a press on Reset', async () => {
    show(<Name />);
    await type('x');
    answerAll();
    pressReset();
    later(1500);
    input().focus();
    await type('ab');
    expect([asked, input().value]).toEqual([['x', '', 'xa', 'xab'], 'xab']);
    expect(answerAll()).toEqual(['xab', 'xab', 'xab']);
  });

  it('shows the app’s text after a Reset that it refuses in silence', async () => {
    show(<Name />);
    await type('x');
    answerAll();
    await keys('Backspace', '1');
    change = () => undefined;
    pressReset();
    expect(asked).toEqual(['x', '', '1', '']);
    expect(answerAll()).toEqual(['', '1']);
  });

  it('shows an answer that comes after it was left', async () => {
    show(<Name />);
    await type('12');
    leave();
    expect(answerAll()).toEqual(['1', '12']);
  });

  it('gives way to a text of the app’s own', async () => {
    show(<Name />);
    await type('1');
    leave();
    input().focus();
    await type('2');
    setIt('other');
    expect(input().value).toBe('other');
  });

  it('shows the app’s text after leaving, when it refuses in silence', async () => {
    change = () => undefined;
    show(<Name />);
    await type('1');
    leave();
    expect(input().value).toBe('');
    // Its own text a second later is no answer.
    later(1000);
    input().focus();
    await type('2');
    setIt('1');
    expect(input().value).toBe('1');
  });

  it('is empty at once when cleared', async () => {
    show(<Name />);
    await type('12');
    flushSync(() =>
      container.querySelector<HTMLElement>('[data-testid=clear]')!.click(),
    );
    expect(input().value).toBe('');
    expect(answerAll()).toEqual(['', '', '']);
  });
});
