/**
 * Typing while the page still has to answer older texts, and changes them
 * (#669), as in React (`packages/react/src/late-answers.browser.test.tsx`).
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './number-field';
import './one-time-code-field';
import type { UniNumberFieldElement } from './number-field';
import './tag-field';
import type { UniTagFieldElement } from './tag-field';
import './text-field';
import type { UniTextFieldElement } from './text-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

/** Texts the page is behind while the person types. No clock decides it. */
const LATE = 3;

it.each([
  ['capitals', 'wzwzwyy', 'WZWZWYY', (text: string) => text.toUpperCase()],
  [
    'a card number',
    '123456789',
    '1234 5678 9',
    (text: string) => text.replace(/\D/g, '').replace(/(.{4})(?=.)/g, '$1 '),
  ],
])('%s that come late lose nothing', async (_name, typed, end, change) => {
  document.body.innerHTML = `<uni-text-field><div data-uni="text-field">
    <input data-element="Input" aria-label="Text"></div></uni-text-field>`;
  const host = document.querySelector<UniTextFieldElement>('uni-text-field')!;
  host.value = '';
  const answers: string[] = [];
  const answer = async (left: number) => {
    while (answers.length > left) {
      host.value = answers.shift()!;
      await Promise.resolve();
    }
  };
  host.addEventListener('valuechange', (event) => {
    answers.push(change(String((event as CustomEvent).detail)));
  });
  const input = document.querySelector('input')!;
  input.focus();
  for (const key of typed) {
    await keyboard.press(key);
    await answer(LATE);
  }
  expect(input.value).toBe(typed);
  await answer(0);
  expect(input.value).toBe(end);
});

it('a number typed since stays as the answer to the one before comes (#712)', async () => {
  document.body.innerHTML = `<uni-number-field><div data-uni="number-field">
    <input data-element="Input" aria-label="Seats"></div></uni-number-field>`;
  const host =
    document.querySelector<UniNumberFieldElement>('uni-number-field')!;
  host.value = 5;
  const asked: number[] = [];
  host.addEventListener('valuechange', (event) => {
    asked.push(Number((event as CustomEvent).detail));
  });
  const input = document.querySelector('input')!;
  input.focus();
  const type = async (text: string) => {
    input.select();
    for (const key of text) await keyboard.press(key);
  };
  await type('100');
  await keyboard.press('Enter');
  await type('20');
  host.value = asked[0]!;
  await Promise.resolve();
  expect([asked, input.value]).toEqual([[100], '20']);
  // Another one is the page's own.
  host.value = 3;
  await Promise.resolve();
  expect(input.value).toBe('3');
});

it('the next tag stays as the one before is added (#712)', async () => {
  document.body.innerHTML = `<uni-tag-field allows-custom-value>
    <div data-uni="tag-field"><input data-element="Input" aria-label="Tags">
    </div></uni-tag-field>`;
  const host = document.querySelector<UniTagFieldElement>('uni-tag-field')!;
  host.value = [];
  const asked: string[][] = [];
  host.addEventListener('valuechange', (event) => {
    asked.push((event as CustomEvent<string[]>).detail);
  });
  const input = document.querySelector('input')!;
  input.focus();
  for (const key of ['f', 'i', 'g', 'Enter']) await keyboard.press(key);
  for (const key of ['a', 'p', ',', 'k', 'i']) await keyboard.press(key);
  expect(asked).toEqual([['fig'], ['fig', 'ap']]);
  const shown: string[] = [];
  for (const value of asked) {
    host.value = value;
    await new Promise((resolve) => setTimeout(resolve, 20));
    shown.push(input.value);
  }
  expect(shown).toEqual(['apki', 'ki']);
});

it('a tag that the page writes its own way leaves the input (#735)', async () => {
  document.body.innerHTML = `<uni-tag-field allows-custom-value>
    <div data-uni="tag-field"><input data-element="Input" aria-label="Tags">
    </div></uni-tag-field>`;
  const host = document.querySelector<UniTagFieldElement>('uni-tag-field')!;
  host.value = ['KIWI'];
  const asked: string[][] = [];
  // It answers at once.
  host.addEventListener('valuechange', (event) => {
    const next = (event as CustomEvent<string[]>).detail;
    asked.push(next);
    host.value = [...new Set(next.map((each) => each.toUpperCase()))];
  });
  const input = document.querySelector('input')!;
  input.focus();
  const type = async (text: string) => {
    for (const key of text) await keyboard.press(key);
    await keyboard.press('Enter');
    await new Promise((resolve) => setTimeout(resolve, 20));
  };
  await type('Fig');
  expect(input.value).toBe('');
  await type('ab');
  expect(asked).toEqual([
    ['KIWI', 'Fig'],
    ['KIWI', 'FIG', 'ab'],
  ]);
  // One that it has already is refused, and its text stays.
  await type('kiwi');
  expect(input.value).toBe('kiwi');
});

it('a field moved in the page as a word ends takes later answers (#742)', async () => {
  document.body.innerHTML = `<main><uni-tag-field allows-custom-value>
    <div data-uni="tag-field"><input data-element="Input" aria-label="Tags">
    </div></uni-tag-field></main>`;
  const host = document.querySelector<UniTagFieldElement>('uni-tag-field')!;
  host.value = [];
  const asked: string[][] = [];
  host.addEventListener('valuechange', (event) => {
    asked.push((event as CustomEvent<string[]>).detail);
  });
  const task = () => new Promise((resolve) => setTimeout(resolve, 20));
  const input = document.querySelector('input')!;
  input.focus();
  for (const key of ['f', 'i', 'g', 'Enter']) await keyboard.press(key);
  const compose = (type: string, data: string) =>
    input.dispatchEvent(new CompositionEvent(type, { data, bubbles: true }));
  compose('compositionstart', '');
  input.value = 'figa';
  input.dispatchEvent(
    new InputEvent('input', {
      data: 'a',
      inputType: 'insertCompositionText',
      isComposing: true,
      bubbles: true,
    }),
  );
  host.value = asked[0]!;
  await task();
  expect(input.value).toBe('figa');
  compose('compositionend', 'a');
  // In the same task.
  document.body.append(host);
  await task();
  input.focus();
  input.setSelectionRange(9, 9);
  await keyboard.press('Enter');
  host.value = asked.at(-1)!;
  await task();
  expect([asked.at(-1), input.value]).toEqual([['fig', 'a'], '']);
});

it('a page that answers a reset at once owes nothing after it (#716)', async () => {
  document.body.innerHTML = `<form><uni-text-field><div data-uni="text-field">
    <input data-element="Input" aria-label="Text"></div></uni-text-field></form>`;
  const host = document.querySelector<UniTextFieldElement>('uni-text-field')!;
  host.value = 'z';
  await Promise.resolve();
  let isLate = false;
  host.addEventListener('valuechange', (event) => {
    if (!isLate) host.value = (event as CustomEvent<string>).detail;
  });
  document.querySelector('form')!.reset();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(host.value).toBe('');
  host.value = 'z';
  await Promise.resolve();
  isLate = true;
  const input = document.querySelector('input')!;
  input.focus();
  await keyboard.press('End');
  await keyboard.press('x');
  expect(input.value).toBe('zx');
  // The page's own, and no answer to that reset.
  host.value = '';
  await Promise.resolve();
  expect(input.value).toBe('');
});

it.each([
  ['number-field', 5, '1', 3],
  ['text-field', 'a', 'none', ''],
  ['one-time-code-field', '12', '99', ''],
])(
  'a page that answers the reset of a %s at once, its own way, owes nothing (#716)',
  async (name, first, own, next) => {
    document.body.innerHTML = `<form><uni-${name}><div data-uni="${name}">
      <input data-element="Input" aria-label="A"></div></uni-${name}></form>`;
    const host = document.querySelector<HTMLElement & { value: unknown }>(
      `uni-${name}`,
    )!;
    host.value = first;
    await Promise.resolve();
    // Never empty.
    host.addEventListener('valuechange', (event) => {
      const { detail } = event as CustomEvent<unknown>;
      host.value = detail || (name === 'number-field' ? 1 : own);
    });
    document.querySelector('form')!.reset();
    await new Promise((resolve) => setTimeout(resolve, 20));
    const input = document.querySelector('input')!;
    expect(input.value).toBe(own);
    input.focus();
    input.select();
    // Late from here on.
    const late = (event: Event) => event.stopImmediatePropagation();
    host.addEventListener('valuechange', late, true);
    document.addEventListener('valuechange', late, true);
    await keyboard.press('7');
    host.value = next;
    await Promise.resolve();
    document.removeEventListener('valuechange', late, true);
    // The page's own value, and no answer to the reset.
    expect(input.value).toBe(String(next));
  },
);
