import { releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import './autocomplete';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

it('takes a built-in filter by name from its filter attribute', async () => {
  document.body.innerHTML = `
    <uni-autocomplete filter="startsWith">
      <label data-element="Label">Fruit</label>
      <input data-element="Input" />
      <div data-element="List">
        <div data-element="Option" data-key="apple">
          <span data-element="OptionText" data-key="apple">Apple</span>
        </div>
        <div data-element="Option" data-key="banana">
          <span data-element="OptionText" data-key="banana">Banana</span>
        </div>
      </div>
    </uni-autocomplete>`;
  const host = document.querySelector('uni-autocomplete')!;
  const input = host.querySelector<HTMLInputElement>('input')!;
  const option = (key: string) =>
    host.querySelector<HTMLElement>(
      `[data-element="Option"][data-key="${key}"]`,
    )!;
  const text = (key: string) =>
    host.querySelector<HTMLElement>(
      `[data-element="OptionText"][data-key="${key}"]`,
    )!;
  input.focus();
  await userEvent.keyboard('a');
  await expect.poll(() => option('banana').hidden).toBe(true);
  expect(option('apple').hidden).toBe(false);
  expect(text('apple').hasAttribute('data-matched')).toBe(true);
  // The items stay as the markup has them: the text part doesn't change
  // them.
  expect(text('apple').textContent).toBe('Apple');
});
