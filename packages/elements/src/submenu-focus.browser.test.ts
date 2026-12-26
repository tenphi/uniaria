/**
 * Only the item with focus says so, across the levels of a menu: an item that
 * holds a submenu doesn't have the focus in it.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import './menu';
import './menu-list';
import './switch';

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

describe.each(['light DOM', 'a shadow root'])('in %s in an item', (where) => {
  const row = (key: string, content = '') =>
    `<div data-element="Item" data-key="${key}">${key}${content}</div>`;
  /** Puts `content` in the item, as a web component would. */
  const put = (content: string): ParentNode => {
    const host = document.querySelector<HTMLElement>('#host')!;
    const box =
      where === 'light DOM' ? host : host.attachShadow({ mode: 'open' });
    box.innerHTML = content;
    return box;
  };

  it('a switch with focus is not the item, nor once focus has left', async () => {
    document.body.innerHTML = `<uni-menu-list><div data-uni="menu-list" aria-label="M">
      ${row('one')}${row('two', '<div id="host"></div>')}</div></uni-menu-list>
      <button id="out">Out</button>`;
    const box = put(`<uni-switch><label data-uni="switch">
      <input type="checkbox" data-element="Input" />S</label></uni-switch>`);
    await settle();
    box.querySelector('input')!.focus();
    await settle();
    expect(marks()).toEqual([]);
    document.querySelector<HTMLElement>('#out')!.focus();
    await settle();
    expect(marks()).toEqual([]);
  });

  it('a submenu has focus alone', async () => {
    document.body.innerHTML = `<uni-menu id="actions">
      <button data-uni-part="menu-trigger">Menu</button>
      <div data-uni="menu"><div data-element="List">
        ${row('one')}${row('share', '<div id="host"></div>')}
      </div></div></uni-menu>`;
    const box =
      put(`<uni-menu trigger-key="share"><div data-uni="menu" aria-label="S">
      <div data-element="List">${row('email')}${row('copy')}</div></div></uni-menu>`);
    await settle();
    trigger().focus();
    await keyboard.press('Enter');
    await expect.poll(marks).toEqual(['one!']);
    await keyboard.press('ArrowDown');
    await keyboard.press('ArrowRight');
    const email = box.querySelector('[data-key="email"]')!;
    await expect.poll(() => email.hasAttribute('data-focused')).toBe(true);
    await settle();
    // In light DOM the page finds the submenu's items too.
    expect(marks().filter((each) => each !== 'email!')).toEqual([]);
  });
});
