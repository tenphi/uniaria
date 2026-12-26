/**
 * An item that a person focuses before the page's script has defined its
 * list (#635): it is the focused item as soon as the list starts. React's
 * `early-focus.browser.test.tsx` has `autoFocus`.
 */

import type { AnyDefinition } from '@uniaria/core';
import { listbox } from '@uniaria/core/listbox';
import { menuList } from '@uniaria/core/menu-list';
import { tabs } from '@uniaria/core/tabs';
import { tagGroup } from '@uniaria/core/tag-group';
import { tree } from '@uniaria/core/tree';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { defineElement } from './define-element';

type Host = HTMLElement & Record<string, unknown>;

const page = document.createElement('main');

afterEach(async () => {
  await releaseInput();
  page.remove();
  page.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const LISTS = [
  ['tabs', tabs, 'Tab', true],
  ['listbox', listbox, 'Option', true],
  ['menu-list', menuList, 'Item', false],
  ['tag-group', tagGroup, 'Tag', true],
  ['tree', tree, 'Item', false],
] as const satisfies readonly (readonly [
  string,
  AnyDefinition,
  string,
  boolean,
])[];

let count = 0;
/** The list's markup under a tag of its own, and what defines the tag. */
function markup(
  name: string,
  definition: AnyDefinition,
  items: string,
  hasList: boolean,
) {
  const tag = `early-${++count}-${name}`;
  return {
    html: `<${tag}><div data-uni="${name}" aria-label="Letters">${
      hasList
        ? `<div data-element="List" aria-label="Letters">${items}</div>`
        : items
    }</div></${tag}>`,
    define: () => defineElement(definition, { name: tag }),
  };
}

const item = (root: ParentNode, key: string) =>
  root.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
const marks = (root: ParentNode) =>
  [...root.querySelectorAll<HTMLElement>('[data-key]')]
    .filter((each) => each.hasAttribute('data-focused'))
    .map((each) => each.dataset.key);
const stops = (root: ParentNode) =>
  [...root.querySelectorAll<HTMLElement>('[data-key]')]
    .filter((each) => each.tabIndex === 0)
    .map((each) => each.dataset.key);

describe.each(LISTS)('%s', (name, definition, part, hasList) => {
  const row = (key: string, content: string = key) =>
    `<div data-element="${part}" data-key="${key}" tabindex="0">${content}</div>`;
  const rows = ['a', 'b', 'c'].map((key) => row(key)).join('');

  it.each(['the page', 'a shadow root'])(
    'an item focused before the tag is defined, in %s',
    async (place) => {
      document.body.append(page);
      const root =
        place === 'the page'
          ? page
          : page
              .appendChild(document.createElement('div'))
              .attachShadow({ mode: 'open' });
      const { html, define } = markup(name, definition, rows, hasList);
      root.innerHTML = html;
      const events: string[] = [];
      for (const type of ['focuschange', 'valuechange', 'action']) {
        root.addEventListener(type, () => events.push(type));
      }
      await keyboard.press('F2');
      item(root, 'b').focus();

      define();
      await settle();
      expect(item(root, 'b').matches(':focus')).toBe(true);
      expect(marks(root)).toEqual(['b']);
      expect(item(root, 'b').hasAttribute('data-focus-visible')).toBe(true);
      expect(stops(root)).toEqual(['b']);
      expect(events.filter((type) => type !== 'focuschange')).toEqual([]);
    },
  );

  it('focus that leaves before the tag is defined marks none', async () => {
    document.body.append(page);
    const { html, define } = markup(name, definition, rows, hasList);
    page.innerHTML = html;
    item(page, 'b').focus();
    item(page, 'b').blur();
    define();
    await settle();
    expect(marks(page)).toEqual([]);
    expect(stops(page)).toEqual(['a']);
  });
});

it('a control in a row, focused early: its row is the tab stop, and focus stays', async () => {
  document.body.append(page);
  const { html, define } = markup(
    'tree',
    tree,
    ['a', 'b']
      .map(
        (key) =>
          `<div data-element="Item" data-key="${key}" tabindex="0">${key}<button>Edit</button></div>`,
      )
      .join(''),
    false,
  );
  page.innerHTML = html;
  const button = item(page, 'b').querySelector('button')!;
  button.focus();
  define();
  await settle();
  expect(document.activeElement).toBe(button);
  expect(stops(page)).toEqual(['b']);
});

it('a disabled item, focused early, is no tab stop', async () => {
  document.body.append(page);
  const { html, define } = markup(
    'tabs',
    tabs,
    ['a', 'b']
      .map(
        (key) =>
          `<div data-element="Tab" data-key="${key}" tabindex="0">${key}</div>`,
      )
      .join(''),
    true,
  );
  page.innerHTML = html;
  (page.firstElementChild as Host).disabledKeys = ['b'];
  item(page, 'b').focus();
  define();
  (page.firstElementChild as Host).disabledKeys = ['b'];
  await settle();
  expect(stops(page)).toEqual(['a']);
});

it('an input that holds the focus of a virtual list keeps it', async () => {
  document.body.append(page);
  const { html, define } = markup(
    'listbox',
    listbox,
    '<div data-element="Option" data-key="a">a</div>',
    true,
  );
  page.innerHTML = `<input />${html}`;
  const input = page.querySelector('input')!;
  input.focus();
  define();
  (
    page.querySelector('[data-uni]')!.parentElement as Host
  ).shouldUseVirtualFocus = true;
  await settle();
  expect(document.activeElement).toBe(input);
  expect(marks(page)).toEqual([]);
});

it('a list that starts with focus elsewhere asks no item', async () => {
  document.body.append(page);
  const rows = Array.from(
    { length: 500 },
    (_, key) => `<div data-element="Option" data-key="${key}">${key}</div>`,
  ).join('');
  const { html, define } = markup('listbox', listbox, rows, true);
  page.innerHTML = `<input />${html}`;
  page.querySelector('input')!.focus();
  define();
  await settle();
  const host = page.lastElementChild as Host;
  // Of an option: the list itself is asked.
  const asked: Node[] = [];
  const contains = vi
    .spyOn(HTMLElement.prototype, 'contains')
    .mockImplementation(function (this: Node, node) {
      if ((this as HTMLElement).dataset.key !== undefined) asked.push(this);
      return Node.prototype.contains.call(this, node);
    });
  // A start again, as after any move in the page.
  page.prepend(host);
  await settle();
  contains.mockRestore();
  expect(asked).toEqual([]);
});

describe.each([
  ['listbox', listbox, 'Option'],
  ['tag-group', tagGroup, 'Tag'],
] as const)(
  'a %s that loses its place with focus in it',
  (name, definition, part) => {
    it.each(['moved', 'removed'])('reports it once: %s', async (how) => {
      document.body.append(page);
      const { html, define } = markup(
        name,
        definition,
        `<div data-element="${part}" data-key="a">a</div>`,
        true,
      );
      page.innerHTML = `${html}<section></section>`;
      define();
      await settle();
      const host = page.firstElementChild!;
      const changes: unknown[] = [];
      host.addEventListener('focuschange', (event) =>
        changes.push((event as CustomEvent).detail),
      );
      item(page, 'a').focus();
      await settle();
      if (how === 'moved') page.querySelector('section')!.append(host);
      else host.remove();
      await settle();
      expect(changes).toEqual([true, false]);

      // It goes on as before.
      page.append(host);
      await settle();
      item(page, 'a').focus();
      await settle();
      expect(changes).toEqual([true, false, true]);
      item(page, 'a').blur();
      // Two tasks later, since focus may come back to a list.
      await expect.poll(() => changes).toEqual([true, false, true, false]);
    });
  },
);
