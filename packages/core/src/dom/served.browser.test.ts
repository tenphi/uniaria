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

const add = (html: string) => {
  document.body.insertAdjacentHTML('beforeend', html);
  return document.body.lastElementChild as HTMLInputElement;
};
/** The next task's components look at the page again. */
const next = () => new Promise((resolve) => setTimeout(resolve));

it("keeps the server's tick as a framework writes another default", async () => {
  const box = add('<input type="checkbox" checked>');
  noteServed();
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
  noteServed();
  await next();
  const box = add('<input type="checkbox" checked>');
  noteServed();
  box.defaultChecked = false;
  expect(wasChecked(box)).toBe(true);
});

it('takes no note of an input whose component has asked before', async () => {
  const box = add('<input type="checkbox">');
  expect(wasChecked(box)).toBe(false);
  await next();
  noteServed();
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
  noteServed();
  other.defaultChecked = false;
  other.checked = true;
  expect(isPickedEarly(other)).toBe(false);
});

it('looks at the page once for all that hydrate together', () => {
  const search = vi.spyOn(document, 'querySelectorAll');
  noteServed();
  noteServed();
  expect(search).toHaveBeenCalledTimes(1);
  search.mockRestore();
});
