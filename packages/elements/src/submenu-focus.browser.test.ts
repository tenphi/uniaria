/**
 * Only the item with focus says so, across the levels of a menu: an item that
 * holds a submenu doesn't have the focus in it.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';
import './menu';
import './menu-list';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const TREE = `
  <uni-menu id="actions">
    <button data-uni-part="menu-trigger">Actions</button>
    <div data-uni="menu">
      <div data-element="List">
        <div data-element="Item" data-key="rename">Rename</div>
        <div data-element="Item" data-key="share">
          Share
          <uni-menu id="share">
            <div data-uni="menu">
              <div data-element="List" id="share-list">
                <div data-element="Item" data-key="email">Email</div>
                <div data-element="Item" data-key="copy-link">Copy link</div>
              </div>
            </div>
          </uni-menu>
        </div>
        <div data-element="Item" data-key="delete">Delete</div>
      </div>
    </div>
  </uni-menu>
  <button id="out" style="position:fixed;left:300px;top:300px">Out</button>`;

const settle = () => new Promise((r) => setTimeout(r, 60));
const byKey = (key: string) =>
  document.querySelector<HTMLElement>(
    `[data-element="Item"][data-key="${key}"]`,
  )!;
const marks = () =>
  [...document.querySelectorAll<HTMLElement>('[data-element="Item"]')]
    .filter(
      (e) =>
        e.hasAttribute('data-focused') || e.hasAttribute('data-focus-visible'),
    )
    .map(
      (e) =>
        `${e.dataset.key}${e.hasAttribute('data-focus-visible') ? '!' : ''}`,
    );
const trigger = () => document.querySelector<HTMLElement>('#actions > button')!;

it('with the keys', async () => {
  document.body.innerHTML = TREE;
  await settle();
  trigger().focus();
  await keyboard.press('Enter');
  await expect.poll(marks).toEqual(['rename!']);
  await keyboard.press('ArrowDown');
  await expect.poll(marks).toEqual(['share!']);
  await keyboard.press('ArrowRight');
  await settle();
  expect(marks()).toEqual(['email!']);
  await keyboard.press('ArrowDown');
  await settle();
  expect(marks()).toEqual(['copy-link!']);
  await pointer.click(document.querySelector('#out')!);
  await settle();
  expect(marks()).toEqual([]);
});

it('with the mouse', async () => {
  document.body.innerHTML = `<style>
    #actions > button { position: fixed; left: 40px; top: 30px }
    [data-uni="menu"] { width: 120px; margin: 0; padding: 0; border: 0 }
    [data-element="Item"] { height: 24px }
  </style>${TREE}`;
  await settle();
  const share = document.querySelector<HTMLElement & { isOpen: boolean }>(
    '#share',
  )!;
  await pointer.click(trigger());
  await settle();
  await pointer.move(byKey('share'));
  await expect.poll(() => share.isOpen).toBe(true);
  await pointer.move(byKey('email'));
  await settle();
  expect(marks()).toEqual(['email']);
  await pointer.click(byKey('email'));
  await settle();
  expect(marks()).toEqual([]);
});
