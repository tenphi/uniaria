/**
 * `<uni-color-picker>` where its conformance scenarios can't go.
 *
 * - **What one pointer move writes** with an area, a hue slider and an alpha
 *   slider: three pieces hear of one color, and each writes only what changed.
 * - **An inline picker** has the popover's code, and none of its work.
 * - **A Form's check:** the picker and its popover are one field.
 * - **A black area of its own** starts without a saturation.
 */

import { keyboard, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, expect, it } from 'vitest';

import './color-area';
import './color-picker';
import './color-slider';
import './form';

afterEach(async () => {
  await releaseInput();
  document.body.replaceChildren();
});

const slider = (channel: string) => `
  <uni-color-slider channel="${channel}">
    <div data-uni="color-slider" class="${channel}">
      <output data-element="Output"></output>
      <div data-element="Track" style="position: relative; width: 200px; height: 20px">
        <div data-element="Thumb" style="position: absolute; left: var(--slider-position); width: 4px; height: 20px">
          <input data-element="Input" type="range">
        </div>
      </div>
    </div>
  </uni-color-slider>`;

const PAGE = `
  <uni-color-picker default-value="#7a4dbf" has-alpha name="accent">
    <div data-uni="color-picker" class="picker">
      <span data-element="Label">Accent color</span>
      <uni-color-area>
        <div data-uni="color-area" class="area" style="position: relative; width: 200px; height: 200px">
          <i id="a" style="position: absolute; left: 50px; top: 50px; width: 2px; height: 2px; pointer-events: none"></i>
          <i id="b" style="position: absolute; left: 100px; top: 50px; width: 2px; height: 2px; pointer-events: none"></i>
          <div data-element="Thumb">
            <input data-element="XInput" type="range"><input data-element="YInput" type="range">
          </div>
        </div>
      </uni-color-area>
      ${slider('hue')}
      ${slider('alpha')}
      <input data-element="HiddenInput" type="hidden">
    </div>
  </uni-color-picker>`;

/** Every write to `run`, as "part name", by the component it is in. */
async function writesOf(run: () => Promise<void>): Promise<string[]> {
  const writes: string[] = [];
  const nameOf = (node: Element) => {
    const root = node.closest('[data-uni]');
    const part = node.getAttribute('data-element') ?? 'Root';
    return `${root?.className ?? '?'} ${part}`;
  };
  // Each write to a style by its property, the same value again included.
  const { setProperty } = CSSStyleDeclaration.prototype;
  const owners = new Map<CSSStyleDeclaration, Element>();
  for (const element of document.body.querySelectorAll<HTMLElement>('*')) {
    owners.set(element.style, element);
  }
  CSSStyleDeclaration.prototype.setProperty = function (name, ...rest) {
    const owner = owners.get(this);
    if (owner) writes.push(`${nameOf(owner)} ${name}`);
    setProperty.call(this, name, ...rest);
  };
  const value = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!;
  Object.defineProperty(HTMLInputElement.prototype, 'value', {
    ...value,
    set(this: HTMLInputElement, next: string) {
      writes.push(`${nameOf(this)} value`);
      value.set!.call(this, next);
    },
  });
  const note = (records: readonly MutationRecord[]) => {
    for (const { type, target, attributeName } of records) {
      // Heard above. A hidden input's value is its attribute too.
      if (attributeName === 'style' || attributeName === 'value') continue;
      writes.push(`${nameOf(target as Element)} ${attributeName ?? type}`);
    }
  };
  const observer = new MutationObserver(note);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  try {
    await run();
    note(observer.takeRecords());
  } finally {
    observer.disconnect();
    CSSStyleDeclaration.prototype.setProperty = setProperty;
    Object.defineProperty(HTMLInputElement.prototype, 'value', value);
  }
  return writes;
}

it('a move on the area writes each piece’s changes only', async () => {
  document.body.innerHTML = PAGE;
  await Promise.resolve();
  const at = (id: string) => document.getElementById(id)!;
  await pointer.down(at('a'));
  // Only the saturation changes from here on.
  let moves = 0;
  const count = () => moves++;
  document.addEventListener('pointermove', count, true);
  const writes = await writesOf(() => pointer.move(at('b')));
  document.removeEventListener('pointermove', count, true);
  await pointer.up();
  expect(moves).toBeGreaterThan(0);
  const times: Record<string, number> = {};
  for (const write of writes) times[write] = (times[write] ?? 0) + 1;
  // None from the hue slider, whose text, thumb and colors stay.
  const each = [
    'alpha Thumb --thumb-color',
    'alpha Track --color-stops',
    'area Root --area-x',
    'area Thumb --area-x',
    'area Thumb --thumb-color',
    'area XInput aria-valuetext',
    'area XInput value',
    // As it is reached, it says both axes.
    'area YInput aria-valuetext',
    'picker HiddenInput value',
    'picker Root --color-opaque',
    'picker Root --color-value',
  ];
  expect(times).toEqual(Object.fromEntries(each.map((one) => [one, moves])));
});

it('a Form checks it once focus left the picker and its popover', async () => {
  document.body.innerHTML = `
    <uni-form><form data-uni="form">
      <uni-color-picker name="accent" required>
        <div data-uni="color-picker">
          <span data-element="Label">Accent color</span>
          <button data-element="Trigger" type="button"></button>
          <div data-element="Popover">${slider('hue')}</div>
          <p data-element="Error"><span data-element="ErrorText"></span></p>
          <input data-element="HiddenInput" type="hidden">
        </div>
      </uni-color-picker>
      <button id="after" type="button">After</button>
    </form></uni-form>`;
  const find = (selector: string) =>
    document.querySelector<HTMLElement>(selector)!;
  const trigger = find('[data-element="Trigger"]');
  const isShown = () => !find('[data-element="Error"]').hidden;
  await Promise.resolve();
  trigger.focus();
  await keyboard.press('Enter');
  await expect
    .poll(() => document.activeElement)
    .toBe(find('[data-element="Popover"]'));
  await keyboard.press('Tab');
  expect(document.activeElement).toBe(find('.hue input'));
  expect(isShown()).toBe(false);
  await keyboard.press('Escape');
  await expect.poll(() => document.activeElement).toBe(trigger);
  expect(isShown()).toBe(false);
  await keyboard.press('Tab');
  expect(document.activeElement).toBe(find('#after'));
  await expect.poll(isShown).toBe(true);
});

it('without a trigger nothing of the popover runs', async () => {
  const mount = async (inner: string) => {
    const place = document.createElement('div');
    place.innerHTML = `<uni-color-picker><div data-uni="color-picker">
      <span data-element="Label">Accent color</span>${inner}</div></uni-color-picker>`;
    document.body.append(place);
    await new Promise((resolve) => setTimeout(resolve, 50));
  };
  const POPOVER =
    '<button data-element="Trigger"></button><div data-element="Popover"></div>';
  // What a page shares is made by the first ones.
  await mount('');
  await mount(POPOVER);
  const heard: string[] = [];
  const { addEventListener } = EventTarget.prototype;
  EventTarget.prototype.addEventListener = function (
    this: EventTarget,
    type: string,
    ...rest: [never, never]
  ) {
    const isElement = this instanceof Element;
    if (!type.startsWith('uni-')) {
      heard.push(
        `${isElement ? (this.getAttribute('data-element') ?? 'root') : 'page'} ${type}`,
      );
    }
    addEventListener.call(this, type, ...rest);
  };
  try {
    await mount('');
    // The picker's own: whether focus is inside, and which form it has now.
    expect(heard).toEqual([
      'root focusin',
      'root focusout',
      'root focusin',
      'root click',
    ]);
    heard.length = 0;
    await mount(POPOVER);
    expect(heard).toContain('Popover beforetoggle');
  } finally {
    EventTarget.prototype.addEventListener = addEventListener;
  }
});

it('a black area starts at no saturation, whatever the area was before', async () => {
  // An element is made before it knows its value, and black keeps the
  // saturation that was read first.
  document.body.innerHTML = `
    <uni-color-area default-value="#000000">
      <div data-uni="color-area">
        <div data-element="Thumb">
          <input data-element="XInput" type="range"><input data-element="YInput" type="range">
        </div>
      </div>
    </uni-color-area>`;
  const area = document.querySelector<HTMLElement>('[data-uni]')!;
  const place = () =>
    ['--area-x', '--area-y'].map((name) => area.style.getPropertyValue(name));
  await expect.poll(place).toEqual(['0%', '100%']);
});
