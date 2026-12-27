/** Which `checked` counts as the server's (#688). */

import { afterEach, expect, it, vi } from 'vitest';

import {
  isPickedEarly,
  isTickedByServer,
  isTickedEarly,
  noteServed,
  pickedBeside,
  wasChecked,
} from './edited';

afterEach(() => document.body.replaceChildren());

const ctx = { env: {} };
const add = (html: string) => {
  document.body.insertAdjacentHTML('beforeend', html);
  return document.body.lastElementChild as HTMLInputElement;
};
/** The next task's components look at the page again. */
const next = () => new Promise((resolve) => setTimeout(resolve));

it("keeps the server's tick as a framework writes another default", async () => {
  const box = add('<input type="checkbox" checked>');
  noteServed(ctx);
  // As React hydrates: `checked` stays, the default is the client's.
  box.defaultChecked = false;
  box.checked = true;
  expect(wasChecked(box)).toBe(true);
  expect(isTickedEarly(box)).toBe(false);
  expect(isTickedByServer(box)).toBe(true);
  box.checked = false;
  expect(isTickedEarly(box)).toBe(true);
  expect(isTickedByServer(box)).toBe(false);
});

it('finds what comes into the page after the first look', async () => {
  noteServed(ctx);
  await next();
  const box = add('<input type="checkbox" checked>');
  noteServed(ctx);
  box.defaultChecked = false;
  expect(wasChecked(box)).toBe(true);
});

it('takes no note of an input whose component has asked before', async () => {
  const box = add('<input type="checkbox">');
  expect(wasChecked(box)).toBe(false);
  await next();
  noteServed(ctx);
  // The app changes the default of an input that a client made.
  box.defaultChecked = true;
  expect(wasChecked(box)).toBe(true);
  expect(isTickedEarly(box)).toBe(false);
});

it('a look at the radios beside does not ask for them', async () => {
  const own = add('<input type="radio" name="r">');
  const other = add('<input type="radio" name="r" checked>');
  expect(pickedBeside(own)).toBeUndefined();
  await next();
  noteServed(ctx);
  other.defaultChecked = false;
  other.checked = true;
  expect(isPickedEarly(other)).toBe(false);
});

it('does not look at the page for custom elements, made one by one', async () => {
  const search = vi.spyOn(document, 'querySelectorAll');
  for (let at = 0; at < 3; at++) {
    noteServed({ env: { document } });
    await Promise.resolve();
  }
  expect(search).not.toHaveBeenCalled();
  noteServed(ctx);
  noteServed(ctx);
  expect(search).toHaveBeenCalledTimes(1);
  search.mockRestore();
});
