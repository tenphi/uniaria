/**
 * Items that get focus before their list knows them (#635): the markup, or the
 * item, comes once the list runs.
 */

import { listbox } from '@uniaria/core/listbox';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { tree } from '@uniaria/core/tree';
import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';
import { defineElement } from './define-element';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});
const settle = () => new Promise((r) => setTimeout(r, 40));
let n = 0;
const marks = (from: ParentNode) =>
  [...from.querySelectorAll<HTMLElement>('[data-key]')]
    .filter((e) => e.hasAttribute('data-focused'))
    .map(
      (e) => e.dataset.key + (e.hasAttribute('data-focus-visible') ? '!' : ''),
    );
const stops = (from: ParentNode) =>
  [...from.querySelectorAll<HTMLElement>('[data-key]')]
    .filter((e) => e.tabIndex === 0)
    .map((e) => e.dataset.key);

describe.each([
  ['tabs', tabs, 'Tab', true],
  ['listbox', listbox, 'Option', true],
  ['menu-list', menuList, 'Item', false],
  ['tag-group', tagGroup, 'Tag', true],
  ['tree', tree, 'Item', false],
] as const)('%s', (name, definition, part, hasList) => {
  const row = (key: string) =>
    `<div data-element="${part}" data-key="${key}" tabindex="0">${key}</div>`;
  const rows = row('a') + row('b');
  const inner = hasList
    ? `<div data-element="List" aria-label="L">${rows}</div>`
    : rows;
  it('finds an item of markup that comes after the tag was defined', async () => {
    const tag = `late-${++n}-${name}`;
    defineElement(definition as never, { name: tag });
    const host = document.createElement(tag);
    document.body.append(host);
    await settle();
    await keyboard.press('F2');
    host.innerHTML = `<div data-uni="${name}" aria-label="L">${inner}</div>`;
    host.querySelector<HTMLElement>('[data-key="b"]')!.focus();
    await settle();
    expect([marks(host), stops(host)]).toEqual([['b!'], ['b']]);
  });
  it.each([true, false])(
    'finds an item that joins and has focus at once, in a shadow root: %s',
    async (isShadow) => {
      const tag = `late-${++n}-${name}`;
      defineElement(definition as never, { name: tag });
      const outer = document.body.appendChild(document.createElement('div'));
      const root = isShadow ? outer.attachShadow({ mode: 'open' }) : outer;
      root.innerHTML = `<button>Add</button><${tag}><div data-uni="${name}" aria-label="L">${inner}</div></${tag}>`;
      await settle();
      await keyboard.press('F2');
      root.querySelector('button')!.focus();
      root
        .querySelector('[data-key="b"]')!
        .insertAdjacentHTML('afterend', row('c'));
      root.querySelector<HTMLElement>('[data-key="c"]')!.focus();
      await settle();
      expect([marks(root), stops(root)]).toEqual([['c!'], ['c']]);
    },
  );
});

it.each([true, false])(
  'Shift with a click extends from the row that has focus, focused early: %s',
  async (isEarly) => {
    const tag = `late-${++n}-tree`;
    const row = (key: string) =>
      `<div data-element="Item" data-key="${key}" tabindex="0">${key}</div>`;
    document.body.innerHTML = `<${tag} selection-mode="multiple"><div data-uni="tree" aria-label="L">${['a', 'b', 'c', 'd'].map(row).join('')}</div></${tag}>`;
    const b = document.querySelector<HTMLElement>('[data-key="b"]')!;
    if (isEarly) b.focus();
    defineElement(tree, { name: tag });
    await settle();
    if (!isEarly) b.focus();
    await settle();
    await keyboard.down('Shift');
    await pointer.click(document.querySelector('[data-key="d"]')!);
    await keyboard.up('Shift');
    await settle();
    expect(
      [...document.querySelectorAll('[aria-selected="true"]')].map(
        (e) => (e as HTMLElement).dataset.key,
      ),
    ).toEqual(['b', 'c', 'd']);
  },
);
