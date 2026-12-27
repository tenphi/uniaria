/**
 * Words that an input method composes, for an owner that answers late (#669).
 * A phone's keyboard composes nearly every word, so an answer to "wo" comes
 * while "word" is composed, or after it. Chromium only: just its protocol can
 * compose as an input method does.
 */

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cdp, server } from 'vitest/browser';

import { useTagField } from './tag-field';
import { useTextField } from './text-field';

let root: Root;
let container: HTMLElement;
/** Sets the owner's text from outside. */
let set: (text: string) => void;
/** What the owner still has to say, the oldest first. */
let answers: (() => void)[] = [];
/** How many texts it is behind. No clock decides it. */
let late = 0;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  root.unmount();
  container.remove();
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const answer = async (left = 0) => {
  while (answers.length > left) {
    flushSync(answers.shift()!);
    await wait(0);
  }
};
const inputOf = () => container.querySelector('input')!;

interface Protocol {
  send(method: string, params: object): Promise<unknown>;
}
/** The word under way, and nothing else of it stays. */
const compose = async (text: string) => {
  await (cdp() as Protocol).send('Input.imeSetComposition', {
    text,
    selectionStart: text.length,
    selectionEnd: text.length,
  });
  await answer(late);
};
/** The word is done: this is what goes in for it. */
const commit = async (text: string) => {
  await (cdp() as Protocol).send('Input.insertText', { text });
  await answer(late);
};

function Text({ change }: { readonly change: (text: string) => string }) {
  const [value, setValue] = useState('');
  set = setValue;
  const { parts } = useTextField({
    value,
    onValueChange: (text) => void answers.push(() => setValue(change(text))),
  });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Text" />
    </div>
  );
}
const show = async (
  behind: number,
  change = (text: string) => text.toUpperCase(),
) => {
  answers = [];
  late = behind;
  flushSync(() => root.render(<Text change={change} />));
  await wait(20);
  inputOf().focus();
};

function Tags() {
  const [value, setValue] = useState<readonly string[]>([]);
  const { parts } = useTagField({
    value,
    onValueChange: (next) => void answers.push(() => setValue(next)),
  });
  return (
    <div {...parts.root}>
      <input {...parts.input} aria-label="Tags" />
    </div>
  );
}

describe.skipIf(server.browser !== 'chromium')('a composed word', () => {
  it.each([
    [['a', 'ap'], 'ap'],
    [['に', 'にほ', 'にほん'], '日本'],
  ])('is the next tag as the one before is added: %j', async (steps, word) => {
    answers = [];
    late = Infinity;
    flushSync(() => root.render(<Tags />));
    await wait(20);
    inputOf().focus();
    await commit('fig');
    inputOf().dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
    expect(answers).toHaveLength(1);
    await compose(steps[0]!);
    await answer();
    for (const step of steps.slice(1)) await compose(step);
    await commit(word);
    await wait(20);
    expect(inputOf().value).toBe(word);
  });

  it.each([2, Infinity])(
    'loses no letter, the owner %d texts behind',
    async (behind) => {
      await show(behind);
      for (const text of ['w', 'wo', 'wor', 'word', 'words'])
        await compose(text);
      expect(inputOf().value).toBe('words');
      await commit('words');
      // Older answers still come.
      expect(inputOf().value).toBe('words');
      await commit(' ');
      await compose('s');
      await compose('so');
      await commit('so');
      expect(inputOf().value).toBe('words so');
      await answer();
      expect(inputOf().value).toBe('WORDS SO');
    },
  );

  it.each([2, Infinity])(
    'may be another one at the end, as in Japanese: %d texts behind',
    async (behind) => {
      // An owner that ends the text with a full stop.
      await show(behind, (text) => `${text}。`.replaceAll('。。', '。'));
      for (const text of ['に', 'にほ', 'にほん']) await compose(text);
      await commit('日本');
      await wait(20);
      expect(inputOf().value).toContain('日本');
      await answer();
      expect(inputOf().value).toBe('日本。');
    },
  );

  it.each([
    ['clears', ''],
    ['replaces', 'Sent'],
  ])('gives way to an owner that %s it', async (_what, text) => {
    await show(Infinity);
    flushSync(() => set('Oh '));
    inputOf().setSelectionRange(3, 3);
    await compose('h');
    await compose('hi');
    flushSync(() => set(text));
    // The word is the input method's until it is done.
    expect(inputOf().value).toBe('Oh hi');
    inputOf().dispatchEvent(
      new CompositionEvent('compositionend', { bubbles: true, data: 'hi' }),
    );
    await wait(20);
    expect(inputOf().value).toBe(text);
  });
});
