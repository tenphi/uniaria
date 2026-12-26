/**
 * An element that `moveBefore()` moves keeps focus. It stops and starts, but
 * focus never leaves, so it tells nothing (#691).
 */

import { afterEach, expect, it } from 'vitest';

import './button';
import './listbox';
import './text-field';

afterEach(() => {
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
type Movable = Element & { moveBefore?(node: Element, child: null): void };

it.skipIf(!('moveBefore' in Element.prototype)).each([
  [
    'a text field',
    `<uni-text-field><div data-uni="text-field"><label data-element="Label">A</label>
      <input data-element="Input" data-focus /></div></uni-text-field>`,
  ],
  [
    'a button',
    '<uni-button><button data-uni="button" data-focus>Save</button></uni-button>',
  ],
  [
    'a listbox',
    `<uni-listbox><div data-uni="listbox"><div data-element="List" aria-label="L">
      <div data-element="Option" data-key="a" data-focus>a</div></div></div></uni-listbox>`,
  ],
])('%s', async (_name, html) => {
  document.body.innerHTML = `<main>${html}</main><section></section><button id="other">Other</button>`;
  await settle();
  const host = document.querySelector('main')!.firstElementChild!;
  const told: unknown[] = [];
  host.addEventListener('focuschange', (event) => {
    if (event.target === host) told.push((event as CustomEvent).detail);
  });
  const control = host.querySelector<HTMLElement>('[data-focus]')!;
  control.focus();
  await settle();
  (document.querySelector('section') as Movable).moveBefore!(host, null);
  await settle();
  expect(document.activeElement).toBe(control);
  expect(told).toEqual([true]);
  document.querySelector<HTMLElement>('#other')!.focus();
  await settle();
  expect(told).toEqual([true, false]);
});
