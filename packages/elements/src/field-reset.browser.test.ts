import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './checkbox';
import type { UniCheckboxElement } from './checkbox';
import './number-field';
import type { UniNumberFieldElement } from './number-field';
import './slider';
import type { UniSliderElement } from './slider';
import './text-field';
import type { UniTextFieldElement } from './text-field';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** A form of fields, each changed once, in a wrapper. */
async function render() {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <form>
      <uni-text-field>
        <div data-uni="text-field">
          <label data-element="Label">Name</label>
          <input data-element="Input" name="name" value="Ada" />
        </div>
      </uni-text-field>
      <uni-checkbox>
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" name="digest" />
          <span data-element="Label">Digest</span>
        </label>
      </uni-checkbox>
      <uni-number-field default-value="2">
        <div data-uni="number-field">
          <label data-element="Label">Seats</label>
          <input data-element="Input" />
        </div>
      </uni-number-field>
      <uni-slider default-value="50">
        <div data-uni="slider">
          <span data-element="Label">Price</span>
          <div data-element="Track">
            <div data-element="Thumb">
              <input data-element="Input" type="range" />
            </div>
          </div>
        </div>
      </uni-slider>
    </form>`;
  document.body.append(wrapper);
  const form = wrapper.querySelector('form')!;
  const text = form.querySelector<UniTextFieldElement>('uni-text-field')!;
  const checkbox = form.querySelector<UniCheckboxElement>('uni-checkbox')!;
  const number = form.querySelector<UniNumberFieldElement>('uni-number-field')!;
  const slider = form.querySelector<UniSliderElement>('uni-slider')!;
  const input = (host: Element) => host.querySelector('input')!;
  await settle();
  input(text).focus();
  await keyboard.press('End');
  await keyboard.press('x');
  input(checkbox).click();
  input(number).focus();
  await keyboard.press('ArrowUp');
  input(slider).focus();
  await keyboard.press('ArrowRight');
  await settle();
  const values = () => [
    text.value,
    checkbox.isSelected,
    number.value,
    slider.value,
  ];
  const inputs = () => [
    input(text).value,
    input(checkbox).checked,
    input(number).value,
    input(slider).value,
  ];
  expect(values()).toEqual(['Adax', true, 3, 51]);
  return { wrapper, form, values, inputs };
}

describe('a field on a form reset', () => {
  it('keeps its value when a listener above the form prevents it', async () => {
    const { wrapper, form, values, inputs } = await render();
    wrapper.addEventListener('reset', (event) => event.preventDefault());
    form.reset();
    await settle();
    expect(values()).toEqual(['Adax', true, 3, 51]);
    expect(inputs()).toEqual(['Adax', true, '3', '51']);
  });

  it('keeps its value when a listener on the window prevents it', async () => {
    const { form, values } = await render();
    const prevent = (event: Event) => event.preventDefault();
    window.addEventListener('reset', prevent);
    try {
      form.reset();
      await settle();
    } finally {
      window.removeEventListener('reset', prevent);
    }
    expect(values()).toEqual(['Adax', true, 3, 51]);
  });

  it('resets before the reset returns, once its listeners have run', async () => {
    const { wrapper, form, values, inputs } = await render();
    const seen: unknown[][] = [];
    wrapper.addEventListener('reset', () => seen.push(values()));
    form.reset();
    expect(seen).toEqual([['Adax', true, 3, 51]]);
    expect(values()).toEqual(['Ada', false, 2, 50]);
    await settle();
    expect(inputs()).toEqual(['Ada', false, '2', '50']);
  });

  it('resets though a listener on the form stops the event there', async () => {
    const { form, values, inputs } = await render();
    form.addEventListener('reset', (event) => event.stopPropagation());
    form.reset();
    await settle();
    expect(values()).toEqual(['Ada', false, 2, 50]);
    expect(inputs()).toEqual(['Ada', false, '2', '50']);
  });
});
