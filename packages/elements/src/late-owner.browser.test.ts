/**
 * A text typed again before an owner that answers later has answered (#604), in
 * every component that passes TextInput's changes on: it hears each text that
 * was on screen, and ends with the last one. TextField's and OneTimeCodeField's
 * scenarios cover theirs.
 */

import { keyboard } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './autocomplete';
import './combobox';
import './command-list';
import './tag-field';

afterEach(() => {
  document.body.replaceChildren();
});

type Host = HTMLElement & { inputValue: string | undefined };

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const options = (name: string) =>
  ['abc', 'abd']
    .map((key) => `<div data-element="${name}" data-key="${key}">${key}</div>`)
    .join('');

it.each([
  [
    'autocomplete',
    `<input data-element="Input"><div data-element="List">${options('Option')}</div>`,
  ],
  [
    'combobox',
    `<input data-element="Input"><div data-element="Popover">
      <div data-element="List">${options('Option')}</div></div>`,
  ],
  [
    'command-list',
    `<input data-element="Input"><div data-element="List">${options('Item')}</div>`,
  ],
  [
    'tag-field',
    `<div data-element="Wrapper"><div data-element="Tags"></div>
      <input data-element="Input"></div>`,
  ],
])('%s reports a character that is typed again', async (name, parts) => {
  document.body.innerHTML = `<uni-${name}><div data-uni="${name}">
    <label data-element="Label">Name</label>${parts}</div></uni-${name}>`;
  const host = document.querySelector<Host>(`uni-${name}`)!;
  const input = host.querySelector('input')!;
  host.inputValue = 'ab';
  await wait();
  const heard: unknown[] = [];
  host.addEventListener('inputchange', (event) => {
    const { detail } = event as CustomEvent<string>;
    heard.push(detail);
    // A store that writes later.
    setTimeout(() => (host.inputValue = detail), 300);
  });
  input.focus();
  await keyboard.press('End');
  await keyboard.press('Backspace');
  await keyboard.press('b');
  expect(input.value).toBe('ab');
  expect(heard).toEqual(['a', 'ab']);
  await wait(500);
  expect(input.value).toBe('ab');
  expect(host.inputValue).toBe('ab');
});
