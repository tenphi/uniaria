/**
 * The color components' default styles where a screenshot shows nothing: a
 * closed popover and a hidden button take no room, targets are large enough,
 * and a thumb is centered on its color in every direction.
 */

import '@uniaria/elements/color-area';
import '@uniaria/elements/color-picker';
import '@uniaria/elements/color-slider';
import '@uniaria/elements/color-swatch-group';

import { afterEach, expect, test } from 'vitest';

import { mountHtml, setUpPage, unmount } from './testing/harness';

setUpPage();
afterEach(unmount);

const all = (selector: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].map((element) =>
    element.getBoundingClientRect(),
  );
const part = (name: string) => all(`[data-element="${name}"]`)[0]!;
const middle = ({ left, top, width, height }: DOMRect) => ({
  x: left + width / 2,
  y: top + height / 2,
});

test('a closed popover and a clear button without a color take no room', async () => {
  await mountHtml(`<uni-color-picker><div data-uni="color-picker">
    <button data-element="Trigger">Color</button>
    <div data-element="Popover">Pieces</div>
    <button data-element="Clear" type="button">Clear</button>
  </div></uni-color-picker>`);
  expect(part('Popover').height).toBe(0);
  expect(part('Clear').height).toBe(0);
});

test('swatches and thumbs are targets of at least 24 pixels', async () => {
  await mountHtml(`<uni-color-swatch-group><div data-uni="color-swatch-group">
    <span data-element="Swatch" data-key="#f00"><input data-element="Input" data-key="#f00" type="radio" /></span>
  </div></uni-color-swatch-group>
  <uni-color-slider channel="hue"><div data-uni="color-slider"><div data-element="Track">
    <div data-element="Thumb"><input data-element="Input" type="range" /></div>
  </div></div></uni-color-slider>
  <uni-color-area><div data-uni="color-area"><div data-element="Thumb">
    <input data-element="XInput" type="range" /><input data-element="YInput" type="range" />
  </div></div></uni-color-area>`);
  const targets = all('[data-element="Swatch"] input, [data-element="Thumb"]');
  expect(targets).toHaveLength(3);
  for (const { width, height } of targets) {
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(24);
  }
});

test.each([
  ['ltr', 'horizontal', 0.25],
  ['rtl', 'horizontal', 0.75],
  ['ltr', 'vertical', 0.75],
])(
  'a slider thumb is centered on its value: %s, %s',
  async (dir, orientation, at) => {
    await mountHtml(`<div dir="${dir}"><uni-color-slider channel="alpha" has-alpha
      default-value="#ff000040" orientation="${orientation}"><div data-uni="color-slider">
      <div data-element="Track"><div data-element="Thumb"><input data-element="Input" type="range" /></div></div>
    </div></uni-color-slider></div>`);
    const track = part('Track');
    const thumb = middle(part('Thumb'));
    if (orientation === 'vertical') {
      expect(thumb.y).toBeCloseTo(track.top + track.height * at, -0.5);
      expect(thumb.x).toBeCloseTo(middle(track).x, 0);
    } else {
      expect(thumb.x).toBeCloseTo(track.left + track.width * at, -0.5);
      expect(thumb.y).toBeCloseTo(middle(track).y, 0);
    }
  },
);

test.each([
  ['ltr', 1],
  ['rtl', 0],
])("an area's thumb is centered on its color: %s", async (dir, at) => {
  await mountHtml(`<div dir="${dir}"><uni-color-area default-value="#ff0000">
    <div data-uni="color-area"><div data-element="Thumb">
      <input data-element="XInput" type="range" /><input data-element="YInput" type="range" />
    </div></div></uni-color-area></div>`);
  const area = all('[data-uni="color-area"]')[0]!;
  const thumb = middle(part('Thumb'));
  expect(thumb.x).toBeCloseTo(area.left + area.width * at, 0);
  expect(thumb.y).toBeCloseTo(area.top, 0);
});
