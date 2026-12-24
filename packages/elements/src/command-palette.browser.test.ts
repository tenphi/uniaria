/**
 * `<uni-command-palette>`: what only an element has: a palette from plain
 * markup, without a script of its own, and its attributes and methods.
 */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it, vi } from 'vitest';

import './command-palette';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function render(attributes = '') {
  document.body.innerHTML = `
    <uni-command-palette ${attributes}>
      <button data-uni-part="command-palette-trigger">Search</button>
      <dialog data-uni="command-palette">
        <h2 data-element="Title">Commands</h2>
        <input data-element="Input" type="search" />
        <div data-element="List">
          <a data-element="Item" data-key="start" data-href="#start">Getting started</a>
          <a data-element="Item" data-key="api" data-href="#api">API</a>
        </div>
        <p data-element="Empty">Nothing found</p>
      </dialog>
    </uni-command-palette>`;
  const host = document.querySelector('uni-command-palette')!;
  return {
    host,
    dialog: host.querySelector('dialog')!,
    input: host.querySelector('input')!,
    trigger: host.querySelector('button')!,
  };
}

it('is a palette of links from markup alone', async () => {
  const { dialog, input, trigger } = render('shortcut="ctrl+k"');
  await expect
    .poll(() => trigger.getAttribute('aria-keyshortcuts'))
    .toBe('Control+K');
  // The page needs focus somewhere for keys to reach it.
  trigger.focus();
  await keyboard.down('Control');
  await keyboard.press('k');
  await keyboard.up('Control');
  await expect.poll(() => document.activeElement).toBe(input);
  const hrefs: (string | null)[] = [];
  dialog.addEventListener('click', (event) => {
    event.preventDefault();
    hrefs.push((event.target as Element).getAttribute('href'));
  });
  for (const letter of 'api') await keyboard.press(letter);
  await keyboard.press('Enter');
  expect(hrefs).toEqual(['#api']);
  await expect.poll(() => dialog.open).toBe(false);
});

it('takes its props as attributes, and opens and closes with methods', async () => {
  const { host, dialog, input } = render(
    'close-on-select="false" dismissable="false"',
  );
  expect(host).toMatchObject({
    shouldCloseOnSelect: false,
    isDismissable: false,
    shouldRestoreFocus: true,
  });
  const opened: boolean[] = [];
  host.addEventListener('openchange', (event) => {
    opened.push((event as CustomEvent<boolean>).detail);
  });
  host.open();
  await expect.poll(() => document.activeElement).toBe(input);
  expect(host.isOpen).toBe(true);
  host.close();
  await expect.poll(() => dialog.open).toBe(false);
  expect(opened).toEqual([true, false]);
});
