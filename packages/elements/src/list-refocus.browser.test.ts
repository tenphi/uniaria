/**
 * A list whose page puts its items in another order as focus leaves it
 * (#692): focus goes where the person sent it.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './listbox';
import './tag-group';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

const LISTS = [
  ['uni-listbox', 'Option'],
  ['uni-tag-group', 'Tag'],
] as const;

it.each(
  LISTS.flatMap(([name, part]) =>
    ['blur', 'focusout', 'focuschange'].flatMap((event) =>
      ['Tab', 'a click'].map((how) => [name, event, how, part] as const),
    ),
  ),
)('%s, sorted on %s: %s goes on', async (name, event, how, part) => {
  document.body.innerHTML = `<${name}><div data-uni="${name.slice(4)}"><div data-element="List" aria-label="L">${[
    'a',
    'b',
    'c',
  ]
    .map((key) => `<div data-element="${part}" data-key="${key}">${key}</div>`)
    .join('')}</div></div></${name}><button>Other</button>`;
  await settle();
  const list = document.querySelector(name)!;
  const row = (key: string) =>
    list.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
  row('b').focus();
  await settle();
  let count = 0;
  list.addEventListener(
    event,
    () => {
      count++;
      row('a').before(row('c'));
    },
    { capture: true, once: true },
  );
  if (how === 'Tab') await keyboard.press('Tab');
  else await pointer.click(document.querySelector('button')!);
  await settle();
  expect(count).toBe(1);
  expect(document.activeElement?.textContent).toBe('Other');
  expect(list.querySelector('[data-focused]')).toBeNull();
});

it('uni-listbox: focus moves on from an option removed with a change of the list', async () => {
  document.body.innerHTML = `<uni-listbox><div data-uni="listbox"><div data-element="List" aria-label="L">${[
    'a',
    'b',
    'c',
  ]
    .map((key) => `<div data-element="Option" data-key="${key}">${key}</div>`)
    .join('')}</div></div></uni-listbox>`;
  await settle();
  const list = document.querySelector('uni-listbox')!;
  const row = (key: string) =>
    list.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
  row('b').focus();
  await settle();
  (list as { disabledKeys?: unknown }).disabledKeys = ['a'];
  row('b').remove();
  await settle();
  expect(document.activeElement).toBe(row('c'));
});
