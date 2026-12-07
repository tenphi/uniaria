import { afterEach, describe, expect, it } from 'vitest';

import './checkbox';
import './checkbox-group';
import type { UniCheckboxGroupElement } from './checkbox-group';
import './radio';
import './radio-group';
import type { UniRadioGroupElement } from './radio-group';

afterEach(() => {
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

function checkbox(value: string, isChecked = false) {
  return `
    <uni-checkbox value="${value}">
      <label data-uni="checkbox">
        <input data-element="Input" type="checkbox"${isChecked ? ' checked' : ''} />
        <span data-element="Label">${value}</span>
      </label>
    </uni-checkbox>`;
}

function radio(value: string, isChecked = false) {
  return `
    <uni-radio value="${value}">
      <label data-uni="radio">
        <input data-element="Input" type="radio"${isChecked ? ' checked' : ''} />
        <span data-element="Label">${value}</span>
      </label>
    </uni-radio>`;
}

/** A form with a checkbox group and a radio group, both changed once. */
async function render() {
  const form = document.createElement('form');
  form.innerHTML = `
    <uni-checkbox-group name="notify">
      <div data-uni="checkbox-group">
        <span data-element="Label">Notify</span>
        ${checkbox('email', true)}
        ${checkbox('sms')}
      </div>
    </uni-checkbox-group>
    <uni-radio-group name="plan">
      <div data-uni="radio-group">
        <span data-element="Label">Plan</span>
        ${radio('free')}
        ${radio('pro', true)}
      </div>
    </uni-radio-group>`;
  document.body.append(form);
  const checkboxes =
    form.querySelector<UniCheckboxGroupElement>('uni-checkbox-group')!;
  const radios = form.querySelector<UniRadioGroupElement>('uni-radio-group')!;
  await settle();
  form
    .querySelector<HTMLInputElement>('uni-checkbox[value="sms"] input')!
    .click();
  form
    .querySelector<HTMLInputElement>('uni-radio[value="free"] input')!
    .click();
  await settle();
  expect(checkboxes.value).toEqual(['email', 'sms']);
  expect(radios.value).toBe('free');
  return { form, checkboxes, radios };
}

describe('a group on a form reset', () => {
  it('resets though a listener on the form stops the event there', async () => {
    const { form, checkboxes, radios } = await render();
    form.addEventListener('reset', (event) => event.stopPropagation());
    form.reset();
    await settle();
    expect(checkboxes.value).toEqual(['email']);
    expect(radios.value).toBe('pro');
    expect(
      form.querySelector<HTMLInputElement>('uni-checkbox[value="sms"] input')!
        .checked,
    ).toBe(false);
    expect(
      form.querySelector<HTMLInputElement>('uni-radio[value="pro"] input')!
        .checked,
    ).toBe(true);
  });

  it('keeps its value when a listener on the form prevents the reset', async () => {
    const { form, checkboxes, radios } = await render();
    form.addEventListener('reset', (event) => event.preventDefault());
    form.reset();
    await settle();
    expect(checkboxes.value).toEqual(['email', 'sms']);
    expect(radios.value).toBe('free');
  });

  it('resets on every reset, not only the first', async () => {
    const { form, checkboxes, radios } = await render();
    form.reset();
    await settle();
    form
      .querySelector<HTMLInputElement>('uni-checkbox[value="sms"] input')!
      .click();
    form
      .querySelector<HTMLInputElement>('uni-radio[value="free"] input')!
      .click();
    await settle();
    form.reset();
    await settle();
    expect(checkboxes.value).toEqual(['email']);
    expect(radios.value).toBe('pro');
  });

  it('stops listening when it leaves the page', async () => {
    const { form, checkboxes, radios } = await render();
    // Stops the first reset at the form before the groups' listeners there
    // run, so they would wait there for the next one.
    form.addEventListener(
      'reset',
      (event) => event.stopImmediatePropagation(),
      {
        once: true,
      },
    );
    form.reset();
    checkboxes.remove();
    radios.remove();
    await settle();
    form.reset();
    await settle();
    expect(checkboxes.value).toEqual(['email', 'sms']);
    expect(radios.value).toBe('free');
  });
});
