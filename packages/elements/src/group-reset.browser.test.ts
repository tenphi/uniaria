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

/**
 * A form with a checkbox group and a radio group, both changed once, in a
 * wrapper.
 */
async function render() {
  const wrapper = document.createElement('div');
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
  wrapper.append(form);
  document.body.append(wrapper);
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
  return { wrapper, form, checkboxes, radios };
}

const input = (form: HTMLFormElement, selector: string) =>
  form.querySelector<HTMLInputElement>(`${selector} input`)!;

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

  it('keeps its value when a listener above the form prevents the reset', async () => {
    const { wrapper, form, checkboxes, radios } = await render();
    wrapper.addEventListener('reset', (event) => event.preventDefault());
    form.reset();
    await settle();
    expect(checkboxes.value).toEqual(['email', 'sms']);
    expect(radios.value).toBe('free');
    expect(input(form, 'uni-checkbox[value="sms"]').checked).toBe(true);
    expect(input(form, 'uni-radio[value="free"]').checked).toBe(true);
  });

  it('resets before the reset returns, once its listeners have run', async () => {
    const { wrapper, form, checkboxes, radios } = await render();
    const seen: unknown[] = [];
    wrapper.addEventListener('reset', () =>
      seen.push(checkboxes.value, radios.value),
    );
    form.reset();
    expect(seen).toEqual([['email', 'sms'], 'free']);
    expect(checkboxes.value).toEqual(['email']);
    expect(radios.value).toBe('pro');
    await settle();
    expect(input(form, 'uni-checkbox[value="sms"]').checked).toBe(false);
    expect(input(form, 'uni-radio[value="pro"]').checked).toBe(true);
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
    // Stops the first reset at the form, so the groups would handle it in
    // the next task; they leave the page before then.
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
