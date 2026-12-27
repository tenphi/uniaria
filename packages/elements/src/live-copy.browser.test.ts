/**
 * A copy of a live element that is given another value (#752): the copy holds
 * what the binder wrote to the first one's inputs, which no person set there.
 */

import { afterEach, expect, it } from 'vitest';

import './color-area';
import './slider';

afterEach(() => document.body.replaceChildren());

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
type Host = HTMLElement & { value: unknown };

const thumb = (part: string, input: string) =>
  `<div data-element="${part}"><input data-element="${input}" type="range" /></div>`;
const SLIDER = `<div data-uni="slider"><div data-element="Track">${thumb('Thumb', 'Input')}</div></div>`;
const RANGE = `<div data-uni="slider"><div data-element="Track">${thumb('Thumb', 'Input')}${thumb('EndThumb', 'EndInput')}</div></div>`;
const AREA = `<div data-uni="color-area"><div data-element="Thumb"><input data-element="XInput" type="range" />
  <input data-element="YInput" type="range" /></div></div>`;

const KINDS = [
  ['uni-slider', SLIDER, 'default-value', '30', '60', 60],
  ['uni-slider', SLIDER, 'default-value', '30', '0', 0],
  ['uni-slider', RANGE, 'default-value', '[20, 80]', '[30, 40]', [30, 40]],
  ['uni-color-area', AREA, 'default-value', '#7a4dbf', '#102030', '#102030'],
  ['uni-color-area', AREA, 'default-value', '#7a4dbf', '#000000', '#000000'],
] as const;

const start = async (
  name: string,
  html: string,
  attr: string,
  value: string,
) => {
  document.body.innerHTML = `<${name} ${attr}='${value}'>${html}</${name}>`;
  await settle();
  return document.body.firstElementChild as Host;
};
const listen = (host: Element) => {
  const told: unknown[] = [];
  for (const type of ['valuechange', 'valuecommit']) {
    host.addEventListener(type, (event) =>
      told.push((event as CustomEvent).detail),
    );
  }
  return told;
};
const inputsOf = (host: Element) => [...host.querySelectorAll('input')];

it.each(KINDS)(
  'a copied %s with another value has that, and tells nothing',
  async (name, html, attr, first, second, value) => {
    const source = await start(name, html, attr, first);
    const copy = source.cloneNode(true) as Host;
    copy.setAttribute(attr, second);
    const told = listen(copy);
    document.body.append(copy);
    await settle();
    expect(told).toEqual([]);
    expect(copy.value).toEqual(value);
  },
);

it.each(KINDS)(
  'and so has a copy of a %s that a person has moved',
  async (name, html, attr, first, second, value) => {
    const source = await start(name, html, attr, first);
    const [input] = inputsOf(source);
    input!.value = '45';
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    const copy = source.cloneNode(true) as Host;
    copy.setAttribute(attr, second);
    const told = listen(copy);
    document.body.append(copy);
    await settle();
    expect(told).toEqual([]);
    expect(copy.value).toEqual(value);
  },
);

it.each(KINDS)(
  'a person who moves a copied %s before it starts keeps that',
  async (name, html, attr, first) => {
    const source = await start(name, html, attr, first);
    // Its scripts haven't started yet: the copy is under a name of its own.
    const late = `late-${crypto.randomUUID()}`;
    const copy = document.createElement(late) as Host;
    copy.setAttribute(attr, first);
    copy.append(...source.cloneNode(true).childNodes);
    const told = listen(copy);
    source.replaceWith(copy);
    inputsOf(copy)[0]!.value = '45';
    const Element = customElements.get(name)!;
    customElements.define(late, class extends Element {});
    await settle();
    expect(told).toHaveLength(2);
    expect(inputsOf(copy)[0]!.value).toBe('45');
  },
);
