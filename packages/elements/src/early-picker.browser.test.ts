/**
 * The pieces of a color picker that a person moves in the markup, before the
 * page's module defines the elements (#728): an area is defined before its
 * picker there, as the docs import them. In a file of its own, since a page
 * defines its tags once.
 */

import { expect, it } from 'vitest';

it('the picker takes the move, and its pieces report nothing', async () => {
  const events: unknown[] = [];
  for (const type of ['valuechange', 'valuecommit']) {
    document.addEventListener(type, (event) => {
      const { localName } = event.target as Element;
      events.push([type, (event as CustomEvent).detail, localName]);
    });
  }
  document.body.innerHTML = `<form><uni-color-picker name="accent" default-value="#7a4dbf">
    <div data-uni="color-picker">
      <uni-color-area><div data-uni="color-area"><div data-element="Thumb">
        <input data-element="XInput" type="range" /><input data-element="YInput" type="range" />
      </div></div></uni-color-area>
      <uni-color-slider channel="hue"><div data-uni="color-slider"><div data-element="Track">
        <div data-element="Thumb"><input data-element="Input" type="range" /></div>
      </div></div></uni-color-slider>
      <input data-element="HiddenInput" type="hidden" />
    </div></uni-color-picker></form>`;
  const [x, y] = document.querySelectorAll('input');
  x!.value = '70';
  y!.value = '40';
  expect(customElements.get('uni-color-area')).toBeUndefined();
  const { heard } = await import('./early-picker.fixture');
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect(events).toEqual([
    ['valuechange', '#3b1f66', 'uni-color-picker'],
    ['valuecommit', '#3b1f66', 'uni-color-picker'],
  ]);
  expect(heard).toEqual(['#3b1f66']);
  const form = new FormData(document.querySelector('form')!);
  expect(form.get('accent')).toBe('#3b1f66');
  expect([x!.value, y!.value]).toEqual(['70', '40']);
});
