/**
 * What a person did in the markup before its elements were defined, where a
 * group has a value of its own (#595). Without one, the elements take what
 * their controls hold as their start.
 */

import { afterEach, expect, it } from 'vitest';

import './checkbox';
import './checkbox-group';

afterEach(() => {
  document.body.replaceChildren();
});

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
