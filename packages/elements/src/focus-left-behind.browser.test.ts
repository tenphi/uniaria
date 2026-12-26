/**
 * What a component shows and does once it is back in the page, after it left
 * with focus in it. WebKit and Firefox report no `focusout` for an element
 * that leaves the page, so nothing told it that focus is gone; the tests hold
 * it back in every engine. An element moved with `moveBefore()` keeps focus,
 * and its marks. A toast region closes its popover as it goes, so Chromium
 * takes focus from it.
 */
import { createToastQueue } from '@uniaria/core/toast-region';
import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './autocomplete';
import './combobox';
import './date-field';
import './field';
import './form';
import './menu-list';
import './splitter';
import './time-field';
import './toast-region';
import './tree';

let isHeldBack = false;
const holdBack = (event: Event) => {
  if (isHeldBack) event.stopImmediatePropagation();
};
window.addEventListener('focusout', holdBack, true);

afterEach(async () => {
  isHeldBack = false;
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

/** Takes `host` out of the page, with no `focusout`, and puts it back. */
async function takeOutAndBack(host: Element): Promise<void> {
  const parent = host.parentElement!;
  isHeldBack = true;
  host.remove();
  await settle();
  isHeldBack = false;
  parent.append(host);
  await settle();
  expect(document.activeElement).toBe(document.body);
}

const segments = (tag: string) => `
  <uni-${tag} locale="en-US">
    <div data-uni="${tag}">
      <span data-element="Label">When</span>
      <div data-element="Wrapper">
        <input data-element="Segment" data-key="0" />
        <input data-element="Segment" data-key="1" />
        <input data-element="Segment" data-key="2" />
      </div>
    </div>
  </uni-${tag}>`;

const SUGGESTIONS = `
  <uni-autocomplete>
    <label data-element="Label">Fruit</label>
    <input data-element="Input" />
    <div data-element="List">
      <div data-element="Option" data-key="apple">Apple</div>
      <div data-element="Option" data-key="banana">Banana</div>
    </div>
  </uni-autocomplete>`;

const MARKS = ['data-focused', 'data-focus-visible', 'data-highlighted'];
/** Every item of `host` that shows a mark, with its marks. */
const marked = (host: Element) =>
  [...host.querySelectorAll('[data-key]')].flatMap((item) => {
    const names = MARKS.filter((name) => item.hasAttribute(name));
    return names.length > 0
      ? [`${item.getAttribute('data-key')}: ${names.join(' ')}`]
      : [];
  });

describe.each([
  ['a date field', 'uni-date-field', segments('date-field')],
  ['a time field', 'uni-time-field', segments('time-field')],
  ['an inline autocomplete', 'uni-autocomplete', SUGGESTIONS],
])('%s', (_name, tag, markup) => {
  /** Focuses it, and marks an item with a key. */
  async function focused() {
    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = markup;
    const host = container.querySelector(tag)!;
    await settle();
    host.querySelector<HTMLElement>('input')!.focus();
    await keyboard.press(
      tag === 'uni-autocomplete' ? 'ArrowDown' : 'ArrowRight',
    );
    await expect.poll(() => marked(host)).toHaveLength(1);
    return host;
  }

  it('shows no item as focused once focus is gone', async () => {
    const host = await focused();
    await takeOutAndBack(host);
    expect(marked(host)).toEqual([]);
    const input = host.querySelector<HTMLElement>('input')!;
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);

    // Focus that comes back works, and shows.
    input.focus();
    await keyboard.press(
      tag === 'uni-autocomplete' ? 'ArrowDown' : 'ArrowRight',
    );
    await expect.poll(() => marked(host)).toHaveLength(1);
  });

  it.runIf('moveBefore' in Element.prototype)(
    'keeps the mark where focus stays',
    async () => {
      const host = await focused();
      const before = marked(host);
      const focusedElement = document.activeElement;
      const target = document.body.appendChild(document.createElement('div'));
      (
        target as unknown as { moveBefore(node: Node, child: null): void }
      ).moveBefore(host, null);
      await settle();
      expect(document.activeElement).toBe(focusedElement);
      expect(marked(host)).toEqual(before);
    },
  );
});

describe('a combobox', () => {
  async function render() {
    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = `
      <uni-combobox>
        <div data-uni="combobox">
          <label data-element="Label">Fruit</label>
          <div data-element="Wrapper"><input data-element="Input" /></div>
          <div data-element="Popover">
            <div data-element="List">
              <div data-element="Option" data-key="apple">Apple</div>
              <div data-element="Option" data-key="banana">Banana</div>
            </div>
          </div>
        </div>
      </uni-combobox>`;
    const host = container.querySelector('uni-combobox')!;
    await settle();
    const input = host.querySelector('input')!;
    return {
      host,
      input,
      isOpen: () => input.getAttribute('aria-expanded') === 'true',
    };
  }

  it('is closed once focus is gone', async () => {
    const { host, input, isOpen } = await render();
    input.focus();
    await keyboard.press('ArrowDown');
    await expect.poll(() => marked(host)).toHaveLength(1);
    expect(isOpen()).toBe(true);
    await takeOutAndBack(host);
    expect(isOpen()).toBe(false);
    expect(marked(host)).toEqual([]);

    input.focus();
    await keyboard.press('ArrowDown');
    await expect.poll(() => marked(host)).toHaveLength(1);
  });

  it('stays open where it never had focus', async () => {
    const { host, isOpen } = await render();
    host.instance.actions.open();
    await expect.poll(isOpen).toBe(true);
    await takeOutAndBack(host);
    expect(isOpen()).toBe(true);
  });
});

it("shows a toast's button as focused only while it is", async () => {
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = `
    <uni-toast-region>
      <div data-uni="toast-region"></div>
    </uni-toast-region>`;
  const host = container.querySelector('uni-toast-region')!;
  const queue = createToastQueue();
  host.addEventListener('toastschange', () => {
    // The page keeps the button it has.
    if (host.querySelector('button')) return;
    host.firstElementChild!.innerHTML = queue
      .toasts()
      .map(
        ({ id, title }) => `
          <div data-element="Toast" data-key="${id}">
            <strong data-element="ToastTitle" data-key="${id}">${title}</strong>
            <button data-element="ToastClose" data-key="${id}">×</button>
          </div>`,
      )
      .join('');
  });
  host.queue = queue;
  queue.add({ title: 'Saved', duration: null });
  await expect.poll(() => host.querySelector('button')).not.toBe(null);
  const element = host.querySelector('button')!;
  element.focus();
  await expect.poll(() => element.hasAttribute('data-focused')).toBe(true);
  // Its popover closes and opens again. Chromium takes focus away late, once
  // the button is hidden; in WebKit and Firefox it stays.
  host.instance.stop();
  host.instance.start();
  await settle();
  expect(element.hasAttribute('data-focused')).toBe(
    document.activeElement === element,
  );
  element.focus();
  await expect.poll(() => element.hasAttribute('data-focused')).toBe(true);
  await takeOutAndBack(host);
  expect(element.hasAttribute('data-focused')).toBe(false);
});

it('checks no field that moves away with focus in it', async () => {
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = `
    <uni-form><form data-uni="form" novalidate>
      <uni-field required>
        <label data-element="Label">Note</label>
        <input data-element="Control" name="note" />
      </uni-field>
      <div id="target"></div>
    </form></uni-form>`;
  const note = () =>
    container.querySelector('uni-form')!.instance.getState().fields.note;
  const field = container.querySelector('uni-field')!;
  const input = field.querySelector('input')!;
  await expect.poll(note).toBeDefined();
  input.focus();
  isHeldBack = true;
  container.querySelector('#target')!.append(field);
  isHeldBack = false;
  await settle();
  expect(note()?.errors).toEqual([]);
  // Left there, it is checked.
  input.focus();
  input.blur();
  await expect.poll(() => note()?.errors).toHaveLength(1);
});

const items = (tag: string, part: string, parts = '') => `
  <uni-${tag}>
    <div data-uni="${tag}" aria-label="Letters">${parts}
      ${['a', 'b', 'c']
        .map(
          (key) => `<div data-element="${part}" data-key="${key}">${key}</div>`,
        )
        .join('')}
    </div>
  </uni-${tag}>`;

it.each([
  ['menu list', 'uni-menu-list', items('menu-list', 'Item')],
  ['tree', 'uni-tree', items('tree', 'Item')],
])(
  "a %s leaves the page's focus alone when the item that had it goes",
  async (_name, tag, markup) => {
    const container = document.body.appendChild(document.createElement('div'));
    container.innerHTML = markup;
    const host = container.querySelector<HTMLElement>(tag)!;
    const item = (key: string) =>
      host.querySelector<HTMLElement>(`[data-key="${key}"]`)!;
    await expect.poll(() => item('b').hasAttribute('role')).toBe(true);
    item('b').focus();
    await expect.poll(() => item('b').hasAttribute('data-focused')).toBe(true);
    await takeOutAndBack(host);
    item('b').remove();
    await settle();
    expect(document.activeElement).toBe(document.body);
  },
);

it('keeps a splitter handle marked while it has focus, and no longer', async () => {
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = `
    <uni-splitter>
      <div data-uni="splitter" style="height: 60px">
        <div data-element="Panel" data-key="a">A</div>
        <div data-element="Handle" data-key="a" aria-label="A"></div>
        <div data-element="Panel" data-key="b">B</div>
      </div>
    </uni-splitter>`;
  const host = container.querySelector('uni-splitter')!;
  const handle = host.querySelector<HTMLElement>('[data-element="Handle"]')!;
  await expect.poll(() => handle.hasAttribute('role')).toBe(true);
  const isMarked = () => handle.hasAttribute('data-focused');
  handle.focus();
  await expect.poll(isMarked).toBe(true);
  // As a move that keeps focus does, or React's StrictMode.
  host.instance.stop();
  host.instance.start();
  await settle();
  expect(document.activeElement).toBe(handle);
  expect(isMarked()).toBe(true);
  await takeOutAndBack(host);
  expect(isMarked()).toBe(false);
});
