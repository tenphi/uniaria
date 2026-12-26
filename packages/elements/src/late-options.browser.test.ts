/**
 * A native `<select>` in a form whose options come after it started (#623),
 * as a script adds them, or the parser does while the page still loads.
 * React's `late-options.browser.test.tsx` has every case.
 */

import { afterEach, expect, it } from 'vitest';

import './field';
import './form';
import type { UniFormElement } from './form';

const page = document.createElement('main');

afterEach(() => {
  page.remove();
  page.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

it.each([
  ['no default', undefined, 'a'],
  ['a default', { country: 'b' }, 'b'],
])(
  'with %s, the form holds what the page shows',
  async (_name, defaultValues, value) => {
    page.innerHTML = `<uni-form><form data-uni="form">
      <uni-field>
        <label data-element="Label">Country</label>
        <select data-element="Control" name="country"></select>
      </uni-field>
    </form></uni-form>`;
    document.body.append(page);
    const form = page.querySelector<UniFormElement>('uni-form')!;
    if (defaultValues) form.defaultValues = defaultValues;
    const select = page.querySelector('select')!;
    const country = () => {
      const { values, isDirty } = form.instance.getState();
      return [select.value, values.country, isDirty];
    };
    await settle();

    // One by one, as the parser does.
    for (const option of ['a', 'b']) {
      select.append(new Option(option, option));
      await settle();
    }
    expect(country()).toEqual([value, value, false]);
    select.replaceChildren(new Option('P', 'p'));
    await settle();
    expect(country().slice(0, 2)).toEqual(['p', 'p']);
    // The same option with another value.
    select.options[0]!.value = 'q';
    await settle();
    expect(country().slice(0, 2)).toEqual(['q', 'q']);
  },
);
