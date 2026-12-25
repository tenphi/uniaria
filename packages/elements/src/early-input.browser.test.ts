/**
 * What a person did in the markup before its elements were defined, where a
 * group has a value of its own (#595). Without one, the elements take what
 * their controls hold as their start.
 */

import { afterEach, expect, it } from 'vitest';

import './checkbox';
import './checkbox-group';
import './form';

afterEach(() => {
  document.body.replaceChildren();
});

it.each([
  ['before', 'uni-checkbox-group', 'uni-checkbox'],
  ['after', 'uni-checkbox', 'uni-checkbox-group'],
])(
  'ticks and unticks are one change of a group defined %s its boxes',
  async (_order, first, second) => {
    // Under names of their own, so that the page has them before.
    const run = crypto.randomUUID();
    const nameOf = (tag: string) => tag.replace('uni-', `early-${run}-`);
    const template = document.createElement('template');
    template.innerHTML = `<uni-checkbox-group><div data-uni="checkbox-group">
    ${['mail', 'sms', 'push']
      .map(
        (value) => `<uni-checkbox value="${value}"><label data-uni="checkbox">
          <input data-element="Input" type="checkbox"${value === 'push' ? '' : ' checked'} />
          <span data-element="Label">${value}</span></label></uni-checkbox>`,
      )
      .join('')}</div></uni-checkbox-group>`.replaceAll(
      /uni-checkbox(-group)?(?=[ >])/g,
      nameOf,
    );
    const host = template.content.firstElementChild!;
    Object.assign(host, { defaultValue: ['mail', 'sms'] });
    const changes: unknown[] = [];
    host.addEventListener('valuechange', (event) => {
      changes.push((event as CustomEvent).detail);
    });
    document.body.append(template.content);
    const inputs = [...document.querySelectorAll('input')];
    inputs[0]!.checked = false;
    inputs[2]!.checked = true;
    for (const tag of [first, second]) {
      const Element = customElements.get(tag)!;
      customElements.define(nameOf(tag), class extends Element {});
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(inputs.map((input) => input.checked)).toEqual([false, true, true]);
    expect(changes).toEqual([['sms', 'push']]);
  },
);

it('a box that was unticked leaves the value of its group, in one change', async () => {
  const template = document.createElement('template');
  template.innerHTML = `<uni-checkbox-group><div data-uni="checkbox-group">
    ${['mail', 'sms', 'push']
      .map(
        (value) => `<uni-checkbox value="${value}"><label data-uni="checkbox">
          <input data-element="Input" type="checkbox" checked />
          <span data-element="Label">${value}</span></label></uni-checkbox>`,
      )
      .join('')}</div></uni-checkbox-group>`;
  // Not upgraded in a template: the browser's own inputs.
  const host = template.content.querySelector('uni-checkbox-group')!;
  Object.assign(host, { defaultValue: ['mail', 'sms', 'push'] });
  const inputs = [...template.content.querySelectorAll('input')];
  inputs[0]!.checked = false;
  inputs[2]!.checked = false;
  const changes: unknown[] = [];
  document.body.addEventListener('valuechange', (event) => {
    changes.push((event as CustomEvent).detail);
  });
  document.body.append(template.content);
  await new Promise((resolve) => setTimeout(resolve, 150));
  expect(document.querySelector('uni-checkbox-group')!.value).toEqual(['sms']);
  expect(inputs.map((input) => input.checked)).toEqual([false, true, false]);
  expect(changes).toEqual([['sms']]);
});

it('a reset of a group that is owned asks for the value it started with', async () => {
  const template = document.createElement('template');
  template.innerHTML = `<form><uni-checkbox-group><div data-uni="checkbox-group">
    ${['mail', 'sms']
      .map(
        (value) => `<uni-checkbox value="${value}"><label data-uni="checkbox">
          <input data-element="Input" type="checkbox"${value === 'sms' ? ' checked' : ''} />
          <span data-element="Label">${value}</span></label></uni-checkbox>`,
      )
      .join('')}</div></uni-checkbox-group></form>`;
  const form = template.content.querySelector('form')!;
  const host = template.content.querySelector('uni-checkbox-group')!;
  Object.assign(host, { value: ['mail'] });
  const changes: unknown[] = [];
  host.addEventListener('valuechange', (event) => {
    changes.push((event as CustomEvent).detail);
  });
  document.body.append(template.content);
  const wait = () => new Promise((resolve) => setTimeout(resolve, 50));
  await wait();
  form.reset();
  await wait();
  expect(changes).toEqual([]);
  expect(
    [...form.querySelectorAll('input')].map((each) => each.checked),
  ).toEqual([true, false]);
});

it('a tick in a form joins the default of its group, boxes defined last', async () => {
  const run = crypto.randomUUID();
  const box = `early-${run}-checkbox`;
  const template = document.createElement('template');
  template.innerHTML = `<uni-form><form><uni-checkbox-group name="channels">
    <div data-uni="checkbox-group">${['mail', 'sms']
      .map(
        (value) => `<${box} value="${value}"><label data-uni="checkbox">
          <input data-element="Input" type="checkbox"${value === 'mail' ? ' checked' : ''} />
          <span data-element="Label">${value}</span></label></${box}>`,
      )
      .join('')}</div></uni-checkbox-group></form></uni-form>`;
  const host = template.content.querySelector('uni-checkbox-group')!;
  Object.assign(host, { defaultValue: ['mail'] });
  document.body.append(template.content);
  const inputs = [...document.querySelectorAll('input')];
  inputs[1]!.checked = true;
  const wait = () => new Promise((resolve) => setTimeout(resolve, 50));
  await wait();
  const Checkbox = customElements.get('uni-checkbox')!;
  customElements.define(box, class extends Checkbox {});
  await wait();
  expect(inputs.map((input) => input.checked)).toEqual([true, true]);
  expect(
    document.querySelector('uni-form')!.instance.getState().values,
  ).toEqual({
    channels: ['mail', 'sms'],
  });
});
