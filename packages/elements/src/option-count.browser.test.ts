/**
 * The option count of `<uni-combobox>` inside a shadow root (composition
 * spec, Live announcements): who is in the field is told by the focus of
 * that root, not the document's, where the shadow host has it (#576).
 */

import { pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './combobox';
import type { UniComboboxElement } from './combobox';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const FRUIT = ['Apple', 'Banana', 'Cherry'].map((textValue) => ({
  key: textValue.toLowerCase(),
  textValue,
}));

/** Every text the page's polite announcer gets, in order. */
function hearCounts() {
  const heard: string[] = [];
  const observer = new MutationObserver((records) => {
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        const text = node.textContent?.trim();
        if (text?.includes('available')) heard.push(text);
      }
    }
  });
  observer.observe(document, { childList: true, subtree: true });
  return { heard, stop: () => observer.disconnect() };
}

it('is said in a shadow root while focus is in the field, and only then', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <uni-combobox default-open>
      <div data-uni="combobox">
        <label data-element="Label">Fruit</label>
        <input data-element="Input" />
        <button data-element="Button">▾</button>
        <div data-element="Popover"><div data-element="List"></div></div>
      </div>
    </uni-combobox>`;
  const field = root.querySelector<UniComboboxElement>('uni-combobox')!;
  const { heard, stop } = hearCounts();
  field.items = FRUIT.slice(0, 1);
  await pause(200);
  expect(heard).toEqual([]);

  root.querySelector('input')!.focus();
  field.items = FRUIT;
  await expect.poll(() => heard).toEqual(['3 options available']);

  // Closed, and opened again with the button from outside the field.
  field.close();
  root.querySelector('input')!.blur();
  await pause(100);
  await pointer.click(root.querySelector('button')!);
  await expect
    .poll(() => heard)
    .toEqual(['3 options available', '3 options available']);
  await pause(200);
  expect(heard).toHaveLength(2);
  stop();
});
