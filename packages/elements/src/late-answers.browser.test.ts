/**
 * Typing while the page still has to answer older texts, and changes them
 * (#669), as in React (`packages/react/src/late-answers.browser.test.tsx`).
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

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
