/**
 * The focused item of a list whose elements the page puts in another order
 * (#692): focus is lost as the element moves, and the item takes it again.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './listbox';
import './tag-group';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

it.each([
  ['uni-listbox', 'Option', 'ArrowDown'],
  ['uni-tag-group', 'Tag', 'ArrowRight'],
])('%s: a focused item that moves keeps focus', async (name, part, next) => {
  document.body.innerHTML = `<${name} aria-label="L">${['a', 'b', 'c']
    .map((key) => `<div data-element="${part}" data-key="${key}">${key}</div>`)
    .join('')}</${name}><button>Other</button>`;
  await settle();
  const list = document.querySelector(name)!;
  const row = (key: string) =>
    list.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
  await keyboard.press('F2');
  row('b').focus();
  await settle();
  expect(row('b').hasAttribute('data-focused')).toBe(true);

  row('a').before(row('b'));
  await settle();
  expect(document.activeElement).toBe(row('b'));
  expect(row('b').hasAttribute('data-focused')).toBe(true);
  await keyboard.press(next);
  await settle();
  expect(document.activeElement).toBe(row('a'));

  // Focus that the page gives to something else stays there.
  row('c').after(row('a'));
  const other = document.querySelector('button')!;
  other.focus();
  await settle();
  expect(document.activeElement).toBe(other);
  expect(list.querySelector('[data-focused]')).toBeNull();
});
