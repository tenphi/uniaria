import { afterEach, describe, expect, it } from 'vitest';

import './checkbox';
import './checkbox-group';
import './fieldset';
import type { UniFieldsetElement } from './fieldset';
import './number-field';
import './radio';
import './radio-group';
import './select';
import './slider';
import './tag-field';
import './text-field';

afterEach(() => {
  document.body.replaceChildren();
});

const frames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

/** Every field the Field spec's step 1 covers, and TagField, in a set. */
const FIELDS = `
  <uni-text-field>
    <div data-uni="text-field">
      <label data-element="Label">Street</label>
      <div data-element="Wrapper"><input data-element="Input" name="street" /></div>
    </div>
  </uni-text-field>
  <uni-number-field default-value="2">
    <div data-uni="number-field">
      <label data-element="Label">Quantity</label>
      <div data-element="Wrapper">
        <button data-element="Decrement">−</button>
        <input data-element="Input" />
        <button data-element="Increment">+</button>
      </div>
      <input type="hidden" data-element="HiddenInput" name="quantity" />
    </div>
  </uni-number-field>
  <uni-checkbox-group name="notify">
    <div data-uni="checkbox-group">
      <span data-element="Label">Notifications</span>
      <uni-checkbox value="email">
        <label data-uni="checkbox">
          <input data-element="Input" type="checkbox" />
          <span data-element="Label">Email</span>
        </label>
      </uni-checkbox>
    </div>
  </uni-checkbox-group>
  <uni-radio-group name="plan">
    <div data-uni="radio-group">
      <span data-element="Label">Plan</span>
      <uni-radio value="free">
        <label data-uni="radio">
          <input data-element="Input" type="radio" />
          <span data-element="Label">Free</span>
        </label>
      </uni-radio>
    </div>
  </uni-radio-group>
  <uni-select placeholder="Pick a fruit">
    <div data-uni="select">
      <span data-element="Label">Fruit</span>
      <button data-element="Trigger"><span data-element="Value"></span></button>
      <div data-element="Popover">
        <div data-element="List">
          <div data-element="Option" data-key="apple">Apple</div>
        </div>
      </div>
      <select data-element="HiddenSelect" name="fruit"></select>
    </div>
  </uni-select>
  <uni-slider default-value="40" name="volume">
    <div data-uni="slider">
      <span data-element="Label">Volume</span>
      <div data-element="Track">
        <div data-element="Thumb"><input data-element="Input" type="range" /></div>
      </div>
    </div>
  </uni-slider>
  <uni-tag-field>
    <div data-uni="tag-field">
      <label data-element="Label">Recipients</label>
      <div data-element="Wrapper"><input data-element="Input" /></div>
      <div data-element="TagList">
        <div data-element="Tag" data-key="Ana">
          <div data-element="TagCell" data-key="Ana">
            Ana<button data-element="TagRemove" data-key="Ana">×</button>
          </div>
        </div>
      </div>
      <select data-element="HiddenSelect" name="recipients"></select>
    </div>
  </uni-tag-field>`;

const ROOTS = [
  'text-field',
  'number-field',
  'checkbox-group',
  'checkbox',
  'radio-group',
  'radio',
  'select',
  'slider',
  'tag-field',
];

function render(html: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.append(container);
  return container;
}

/** The native controls the fields submit through or take input on. */
const controls = (container: Element) =>
  Array.from(
    container.querySelectorAll<HTMLElement>(
      '[data-uni] input, [data-uni] button, [data-uni] select',
    ),
  );

const rootOf = (container: Element, name: string) =>
  container.querySelector<HTMLElement>(`[data-uni="${name}"]`)!;

describe('fields in a disabled fieldset', () => {
  it('are disabled, and leave their native controls to the browser', async () => {
    const container = render(
      `<uni-fieldset disabled><fieldset data-uni="fieldset">
        <legend data-element="Legend">Order</legend>${FIELDS}
      </fieldset></uni-fieldset>`,
    );
    await frames();
    for (const name of ROOTS) {
      expect(
        rootOf(container, name).hasAttribute('data-disabled'),
        `data-disabled on ${name}`,
      ).toBe(true);
    }
    for (const control of controls(container)) {
      expect(control.matches(':disabled'), control.outerHTML).toBe(true);
      expect(control.hasAttribute('disabled'), control.outerHTML).toBe(false);
    }
  });

  it('enable their native controls as soon as the set is enabled', async () => {
    const container = render(
      `<uni-fieldset disabled><fieldset data-uni="fieldset">
        <legend data-element="Legend">Order</legend>${FIELDS}
      </fieldset></uni-fieldset>`,
    );
    await frames();
    container.querySelector<UniFieldsetElement>('uni-fieldset')!.isDisabled =
      false;
    for (const control of controls(container)) {
      expect(control.matches(':disabled'), control.outerHTML).toBe(false);
    }
    const street =
      container.querySelector<HTMLInputElement>('[name="street"]')!;
    street.focus();
    expect(document.activeElement).toBe(street);

    await frames();
    for (const name of ROOTS) {
      expect(
        rootOf(container, name).hasAttribute('data-disabled'),
        `data-disabled on ${name}`,
      ).toBe(false);
    }
  });

  it('keep the disabled of their own isDisabled', async () => {
    const container = render(
      `<fieldset disabled>
        <uni-text-field disabled>
          <div data-uni="text-field">
            <label data-element="Label">Street</label>
            <input data-element="Input" />
          </div>
        </uni-text-field>
      </fieldset>`,
    );
    await frames();
    const input = container.querySelector('input')!;
    expect(input.hasAttribute('disabled')).toBe(true);

    container.querySelector('fieldset')!.disabled = false;
    await frames();
    expect(input.hasAttribute('disabled')).toBe(true);
    expect(rootOf(container, 'text-field').hasAttribute('data-disabled')).toBe(
      true,
    );
  });

  it('follow a set around a radio linked from outside its group', async () => {
    const container = render(
      `<uni-radio-group id="plan" name="plan">
        <div data-uni="radio-group"><span data-element="Label">Plan</span></div>
      </uni-radio-group>
      <fieldset disabled>
        <uni-radio value="free" group="plan">
          <label data-uni="radio">
            <input data-element="Input" type="radio" />
            <span data-element="Label">Free</span>
          </label>
        </uni-radio>
      </fieldset>`,
    );
    await frames();
    // Its own Field follows the set; the group, outside it, doesn't.
    expect(rootOf(container, 'radio').hasAttribute('data-disabled')).toBe(true);
    expect(rootOf(container, 'radio-group').hasAttribute('data-disabled')).toBe(
      false,
    );
    expect(container.querySelector('input')!.hasAttribute('disabled')).toBe(
      false,
    );
  });
});
