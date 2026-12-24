/**
 * `<uni-rating>` where its conformance scenarios can't go: a Form, a star
 * picked before the element started, and what one that goes away leaves behind.
 */

import { afterEach, describe, expect, it } from 'vitest';

import './form';
import type { UniFormElement } from './form';
import './rating';
import type { UniRatingElement } from './rating';

const stars = (keys: (star: number) => number[] = (star) => [star]) =>
  [1, 2, 3, 4, 5]
    .map(
      (star) =>
        `<span data-element="Star" data-key="${star}" style="position: relative">${keys(
          star,
        )
          .map(
            (key) =>
              `<input data-element="Input" data-key="${key}" type="radio">`,
          )
          .join('')}</span>`,
    )
    .join('');
const markup = (attributes = '', inner = stars()) => `
  <uni-rating name="quality" ${attributes}>
    <div data-uni="rating">
      <span data-element="Label">Quality</span>
      ${inner}
      <button data-element="Clear" type="button">×</button>
      <p data-element="Error"><span data-element="ErrorText"></span></p>
    </div>
  </uni-rating>`;

const hostOf = () => document.querySelector<UniRatingElement>('uni-rating')!;
const radios = () => [
  ...document.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
];
const checked = () =>
  radios()
    .filter((radio) => radio.checked)
    .map((radio) => radio.value);
const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  document.body.replaceChildren();
});

describe('in a Form', () => {
  const inForm = (values: object, attributes = '') => {
    document.body.innerHTML = `<uni-form><form data-uni="form">${markup(
      attributes,
    )}</form></uni-form>`;
    const form = document.querySelector<UniFormElement>('uni-form')!;
    Object.assign(form, { defaultValues: values });
    return form;
  };

  it('keeps an average until a star is picked', async () => {
    const form = inForm({ quality: 4.2 });
    await wait();
    expect(form.instance.getState().values).toEqual({ quality: 4.2 });
    expect(checked()).toEqual(['4']);
    expect(form.instance.getState().isDirty).toBe(false);
    radios()[2]!.click();
    expect(form.instance.getState().values).toEqual({ quality: 3 });
    expect(checked()).toEqual(['3']);
  });

  it('lets no required rating through that is none, 0 included', async () => {
    for (const quality of [undefined, null, 0]) {
      const form = inForm({ quality }, 'required');
      await wait();
      expect((await form.validate()).isValid, String(quality)).toBe(false);
      radios()[0]!.click();
      expect((await form.validate()).isValid, String(quality)).toBe(true);
    }
  });
});

describe('before the element starts', () => {
  it('a star someone picked is the rating, and is reported', async () => {
    const template = document.createElement('template');
    template.innerHTML = markup();
    const host =
      template.content.querySelector<UniRatingElement>('uni-rating')!;
    const picked = host.querySelectorAll('input')[3]!;
    picked.checked = true;
    const events: unknown[] = [];
    host.addEventListener('valuechange', (event) =>
      events.push((event as CustomEvent).detail),
    );
    document.body.append(host);
    await wait();
    expect(checked()).toEqual(['4']);
    expect(hostOf().instance.getState().value).toBe(4);
    expect(events).toEqual([4]);
  });
});

describe('in a browser that gives a pressed radio no focus', () => {
  it('a press focuses the star and still picks it', async () => {
    document.body.innerHTML = markup('default-value="4"');
    await wait();
    const input = radios()[1]!;
    // As Safari does: nothing moves focus before the button is up.
    input.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    input.click();
    expect(document.activeElement).toBe(input);
    expect(checked()).toEqual(['2']);
    expect(hostOf().instance.getState().value).toBe(2);
  });
});

describe('an element that goes away', () => {
  it('is the same once it is back', async () => {
    document.body.innerHTML = markup('default-value="2"');
    const host = hostOf();
    for (let times = 0; times < 2; times++) {
      await wait();
      expect(radios()[0]!.style.opacity).toBe('0');
      expect(checked()).toEqual(['2']);
      host.remove();
      await wait();
      document.body.append(host);
    }
  });

  it('holds a radio in a star the page gave no position, unless it has one', async () => {
    document.body.innerHTML = markup();
    const [first, second] = document.querySelectorAll<HTMLElement>(
      '[data-element="Star"]',
    );
    second!.remove();
    second!.style.position = 'absolute';
    first!.after(second!);
    await wait();
    expect(first!.style.position).toBe('relative');
    expect(radios()[0]!.offsetParent).toBe(first);
    expect(second!.style.position).toBe('absolute');
  });

  it('lays the radios again for another step', async () => {
    document.body.innerHTML = markup(
      'step="0.5"',
      stars((star) => [star - 0.5, star]),
    );
    await wait();
    expect(radios()[1]!.style.width).toBe('50%');
    hostOf().step = 1;
    await wait();
    expect(radios()[1]!.style.width).toBe('100%');
    // The half has no rating of its own now.
    expect(radios()[0]!.hidden).toBe(true);
    expect(radios()[0]!.disabled).toBe(true);
  });
});
