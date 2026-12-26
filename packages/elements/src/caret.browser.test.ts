/** The caret as a page answers a typed text with another one (#591). */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './text-field';
import type { UniTextFieldElement } from './text-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

it.each([
  ['at once', undefined],
  ['late', 40],
])('stays where the person types: %s', async (_name, delay) => {
  document.body.innerHTML = `<uni-text-field default-value="A2"><div data-uni="text-field">
    <input data-element="Input" aria-label="Text"></div></uni-text-field>`;
  const host = document.querySelector<UniTextFieldElement>('uni-text-field')!;
  const input = document.querySelector('input')!;
  host.addEventListener('valuechange', (event) => {
    const next = String((event as CustomEvent).detail).toUpperCase();
    if (delay === undefined) host.value = next;
    else setTimeout(() => (host.value = next), delay);
  });
  input.focus();
  input.setSelectionRange(1, 1);
  for (const [key, text, caret] of [
    ['b', 'AB2', 2],
    ['c', 'ABC2', 3],
  ] as const) {
    await keyboard.press(key);
    await expect.poll(() => input.value).toBe(text);
    expect(input.selectionStart).toBe(caret);
  }
});
