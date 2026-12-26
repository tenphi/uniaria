/** Panels whose markup goes from one splitter to another, or comes back. */

import { keyboard, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './splitter';
import type { UniSplitterElement } from './splitter';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const markup = (attributes = '') => `<uni-splitter>
  <div data-uni="splitter" style="width: 600px">
    <div data-element="Panel" data-key="a" ${attributes}></div>
    <div data-element="Handle" data-key="a" aria-label="a"></div>
    <div data-element="Panel" data-key="b"></div>
  </div>
</uni-splitter>`;
const mount = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  document.body.append(box);
  return box.querySelector<UniSplitterElement>('uni-splitter')!;
};
const panel = (host: Element, key: string) =>
  host.querySelector<HTMLElement>(`[data-element="Panel"][data-key="${key}"]`)!;
const press = async (host: Element, times: number) => {
  host.querySelector<HTMLElement>('[role="slider"]')!.focus();
  for (let time = 0; time < times; time++) await keyboard.press('ArrowRight');
};
/** The panels are as wide as the splitter says. */
const expectLayout = (host: UniSplitterElement, name: string) => {
  const { layout } = host.instance.getState();
  for (const key of ['a', 'b']) {
    expect(panel(host, key).offsetWidth, `${name}: ${key}`).toBe(
      Math.round(layout[key]! * 6),
    );
  }
  return layout['a']!;
};

it('two splitters exchange their panels', async () => {
  const [one, two] = [mount(markup()), mount(markup())];
  await settle();
  await press(one, 10);
  const [first, second] = [panel(one, 'a'), panel(two, 'a')];
  const place = document.createElement('i');
  first.replaceWith(place);
  second.replaceWith(first);
  place.replaceWith(second);
  await settle();
  expect(expectLayout(one, 'one')).toBeCloseTo(60);
  expect(expectLayout(two, 'two')).toBeCloseTo(50);
  await press(one, 1);
  await press(two, 2);
  expect(expectLayout(one, 'one moved')).toBeCloseTo(61);
  expect(expectLayout(two, 'two moved')).toBeCloseTo(52);
});

it('saved markup goes into a new splitter', async () => {
  const host = mount(markup());
  await settle();
  await press(host, 10);
  const saved = host.outerHTML;
  host.remove();
  const next = mount(saved);
  await settle();
  const before = expectLayout(next, 'put back');
  await press(next, 5);
  expect(expectLayout(next, 'moved')).toBeCloseTo(before + 5);
});

it('a pin equal to an earlier size stays', async () => {
  const host = mount(markup());
  await settle();
  await press(host, 10);
  const next = panel(host, 'a').cloneNode(true) as HTMLElement;
  next.style.flex = '50 1 0px';
  panel(host, 'a').replaceWith(next);
  await settle();
  await press(host, 5);
  expect(next.style.flex).toBe('50 1 0px');
});

it('a pin set later stays, and one taken away gives the layout back', async () => {
  const host = mount(markup('data-default-size="200px"'));
  await settle();
  const { style } = panel(host, 'a');
  const ours = style.flex;
  style.flex = '0 0 120px';
  await press(host, 5);
  expect(panel(host, 'a').offsetWidth).toBe(120);
  style.flex = ours;
  expectLayout(host, 'given back');
});

it('a `transition` of the page animates a size', async () => {
  const host = mount(markup());
  await settle();
  const files = panel(host, 'a');
  files.style.transition = 'flex-grow 200ms linear';
  const ran: string[] = [];
  files.addEventListener('transitionend', (event) =>
    ran.push(event.propertyName),
  );
  await press(host, 1);
  await expect.poll(() => ran).toEqual(['flex-grow']);
  expect(getComputedStyle(files).flexGrow).toBe('51');
});
