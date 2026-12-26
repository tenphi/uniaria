/**
 * A RadioGroup or a Rating without a `name` (#642): its radios share a name
 * UniAria makes, so they are one native group, and a form sends none of it.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, it } from 'vitest';

import './form';
import type { UniFormElement } from './form';
import './radio';
import './radio-group';
import './rating';

type Host = HTMLElement & Record<string, unknown>;

const page = document.createElement('main');

afterEach(async () => {
  await releaseInput();
  page.remove();
  page.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const GROUPS = {
  'radio-group': (attributes = '') =>
    `<uni-radio-group ${attributes}><div data-uni="radio-group">${[
      '1',
      '2',
      '3',
    ]
      .map(
        (value) =>
          `<uni-radio value="${value}"><label data-uni="radio"><input data-element="Input" type="radio" /> ${value}</label></uni-radio>`,
      )
      .join('')}</div></uni-radio-group>`,
  rating: (attributes = '') =>
    `<uni-rating ${attributes}><div data-uni="rating"><span data-element="Label">Quality</span>${[
      '1',
      '2',
      '3',
    ]
      .map(
        (value) =>
          `<span data-element="Star" data-key="${value}">★<input data-element="Input" data-key="${value}" /></span>`,
      )
      .join('')}</div></uni-rating>`,
} as const;

describe.each(['radio-group', 'rating'] as const)('%s', (name) => {
  const show = async (html: string) => {
    page.innerHTML = html;
    document.body.append(page);
    await settle();
    return page.querySelector<Host>(`uni-${name}`)!;
  };
  const form = () => page.querySelector('form')!;
  const inputs = () => [
    ...page.querySelectorAll<HTMLInputElement>('[type="radio"]'),
  ];
  const sent = (from = form()) =>
    [...new FormData(from)].map(([key, value]) => [key, value]);

  it('without a name sends nothing, and is still one group', async () => {
    await show(
      `<form><input name="other" value="x" />${GROUPS[name]()}</form>`,
    );
    await pointer.click(inputs()[0]!);
    await keyboard.press('ArrowRight');
    await settle();
    expect(inputs().map((input) => input.checked)).toEqual([
      false,
      true,
      false,
    ]);
    expect(sent()).toEqual([['other', 'x']]);
  });

  it('sends nothing with a native submit either', async () => {
    await show(`<form>${GROUPS[name]()}<button name="go">Go</button></form>`);
    await pointer.click(inputs()[1]!);
    const posted: unknown[] = [];
    form().addEventListener('submit', (event) => {
      event.preventDefault();
      posted.push([...new FormData(form(), event.submitter)]);
    });
    await pointer.click(page.querySelector('button')!);
    expect(posted).toEqual([[['go', '']]]);
  });

  it('follows its name as it comes and goes', async () => {
    const host = await show(`<form>${GROUPS[name]('name="plan"')}</form>`);
    await pointer.click(inputs()[1]!);
    expect(sent()).toEqual([['plan', '2']]);
    host.removeAttribute('name');
    await settle();
    expect(sent()).toEqual([]);
    host.setAttribute('name', 'other');
    await settle();
    expect(sent()).toEqual([['other', '2']]);
  });

  it('goes back with its form, and sends nothing after it', async () => {
    const host = await show(`<form>${GROUPS[name]()}</form>`);
    await pointer.click(inputs()[1]!);
    expect(inputs()[1]!.checked).toBe(true);
    form().reset();
    await settle();
    expect(inputs().map((input) => input.checked)).toEqual([
      false,
      false,
      false,
    ]);
    expect(host.value).toBe(null);
    expect(sent()).toEqual([]);
  });

  it('sends nothing from a second form it is moved to', async () => {
    const host = await show(
      `<form>${GROUPS[name]()}</form><form id="second"></form>`,
    );
    const second = page.querySelector<HTMLFormElement>('#second')!;
    second.append(host);
    await settle();
    await pointer.click(inputs()[2]!);
    expect(sent(second)).toEqual([]);
  });

  it('in a UniAria form sends only what has a name', async () => {
    await show(
      `<uni-form><form data-uni="form">${GROUPS[name]()}${GROUPS[name]('name="named"')}</form></uni-form>`,
    );
    await pointer.click(inputs()[0]!);
    await pointer.click(inputs()[4]!);
    const { values } = page
      .querySelector<UniFormElement>('uni-form')!
      .instance.getState();
    expect(Object.keys(values)).toEqual(['named']);
    expect(sent().map(([key]) => key)).toEqual(['named']);
  });
});
