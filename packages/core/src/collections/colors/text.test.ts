import { describe, expect, it } from 'vitest';

import { fromP3, toGamut, toP3 } from './convert';
import { colorName, contrastRatio } from './name';
import { oklch } from './oklch.fixture';
import { hsb, hsl, rgb } from './spaces';
import { formatColor, isSameColor, parseColor } from './text';
import type { ColorFormat, ColorTextSpace } from './types';

const hex = (text: string, format?: ColorFormat) =>
  formatColor(parseColor(text, format)!, 'hex');

/** `color(display-p3 …)`, for the digits it takes. */
const displayP3: ColorTextSpace = {
  name: 'display-p3',
  gamut: 'display-p3',
  channels: [],
  toRgb: ([red = 0, green = 0, blue = 0]) => fromP3([red, green, blue]),
  fromRgb: toP3,
  parse: () => null,
  format: (channels) =>
    `color(display-p3 ${channels.map((value) => +value.toFixed(4)).join(' ')})`,
};

describe('parseColor', () => {
  it.each([
    ['#7a4dbf', '#7a4dbf'],
    ['7A4DBF', '#7a4dbf'],
    [' #7a4 ', '#77aa44'],
    ['#7a48', '#77aa4488'],
    ['#7a4dbf80', '#7a4dbf80'],
    ['rgb(122 77 191)', '#7a4dbf'],
    ['rgb(122, 77, 191)', '#7a4dbf'],
    ['RGBA(122, 77, 191, 0.5)', '#7a4dbf80'],
    ['rgb(122 77 191 / 50%)', '#7a4dbf80'],
    ['rgb(100% 0% 300)', '#ff00ff'],
    ['rgb(none 0 0)', '#000000'],
    ['hsl(263.7 47.1% 52.5%)', '#7a4dbf'],
    ['hsl(263.7deg, 47.1%, 52.5%)', '#7a4dbf'],
    ['hsla(0.7325turn 47.1 52.5 / 1)', '#7a4dbf'],
    ['hsl(-96.3 47.1% 52.5%)', '#7a4dbf'],
    ['oklch(52.76% 0.17204 298.52)', '#7a4dbf'],
    ['oklch(0.5276 43.01% 298.52deg)', '#7a4dbf'],
    ['color(srgb 0.4784 0.302 0.749)', '#7a4dbf'],
    ['color(display-p3 0.4532 0.3098 0.7241)', '#7a4dbf'],
    ['rgb(1.22e2 77 191)', '#7a4dbf'],
  ])('reads %s', (text, expected) => {
    expect(hex(text)).toBe(expected);
  });

  it.each([
    '',
    '#',
    '#12',
    '#12345',
    '#1234567',
    '#7a4dbg',
    'red',
    'transparent',
    'currentcolor',
    'var(--color)',
    'rgb(calc(1 + 1) 0 0)',
    'rgb(from red r g b)',
    'color-mix(in srgb, red, blue)',
    'hwb(0 0% 0%)',
    'lab(50% 0 0)',
    'lch(50% 0 0)',
    'rgb(1 2)',
    'rgb(1 2 3 4)',
    'rgb(1, 2, 3 / 4)',
    'rgb(1, 2, none)',
    'rgb(1 2 3 / 4 / 5)',
    'rgb(1deg 2 3)',
    'hsl(10% 20% 30%)',
    'oklch(50%, 0.1, 20)',
    'oklcha(50% 0.1 20)',
    'color(rec2020 1 0 0)',
    'rgb(1 2 3',
  ])('reads nothing in "%s"', (text) => {
    expect(parseColor(text)).toBeNull();
    expect(formatColor(text, 'hex')).toBe('');
  });

  it('is quick with a long text that is none', () => {
    const start = Date.now();
    expect(parseColor(`rgb(${' '.repeat(50_000)}x`)).toBeNull();
    expect(parseColor(`rgb(${'1'.repeat(50_000)}`)).toBeNull();
    expect(Date.now() - start).toBeLessThan(500);
  });
});

describe('formatColor', () => {
  it.each<[string, ColorFormat, string]>([
    ['#7a4dbf', 'rgb', 'rgb(122 77 191)'],
    ['#7a4dbf80', 'rgb', 'rgb(122 77 191 / 0.502)'],
    ['#7a4dbf', 'hsl', 'hsl(263.7 47.1% 52.5%)'],
    ['#7a4dbf', oklch, 'oklch(52.76% 0.17204 298.52)'],
    ['#7a4dbf', displayP3, 'color(display-p3 0.4532 0.3098 0.7241)'],
    ['#808080', 'hsl', 'hsl(0 0% 50.2%)'],
    ['#ffffff', 'hsl', 'hsl(0 0% 100%)'],
    ['#000000', 'hsl', 'hsl(0 0% 0%)'],
    ['hsl(359.99 100% 50%)', 'hsl', 'hsl(0 100% 50%)'],
    ['rgb(0 0 0 / 0.9999)', 'rgb', 'rgb(0 0 0)'],
    ['rgb(0 0 0 / 0.9999)', 'hex', '#000000'],
  ])('writes %s', (text, format, expected) => {
    expect(formatColor(text, format)).toBe(expected);
  });

  // All 16.7 million take minutes: `ALL_COLORS=1 pnpm test:node text.test`.
  const { process } = globalThis as {
    process?: { env: Record<string, string | undefined> };
  };
  const all = process?.env['ALL_COLORS'] === '1';
  it(
    'every hex color comes back from every format',
    () => {
      const lost: string[] = [];
      // A prime, so each of the three takes all its values.
      for (let value = 0; value <= 0xffffff; value += all ? 1 : 1009) {
        const text = `#${value.toString(16).padStart(6, '0')}`;
        for (const format of ['rgb', 'hsl', oklch, displayP3] as const) {
          const written = formatColor(text, format);
          if (hex(written) !== text || written.includes('-0 ')) {
            lost.push(`${text} ${written}`);
          }
        }
      }
      expect(lost.slice(0, 5)).toEqual([]);
    },
    all ? 3_600_000 : 20_000,
  );
});

describe('a color that does not fit', () => {
  it.each([
    // Pure blue but for its last digits.
    ['oklch(45.2% 0.313 264.05)', '#0000ff'],
    ['oklch(100% 0.2 20)', '#ffffff'],
    ['oklch(0% 0.2 20)', '#000000'],
  ])('%s', (text, expected) => {
    expect(hex(text)).toBe(expected);
  });

  it('keeps its lightness and hue, where cutting off would not', () => {
    const wide = parseColor('oklch(70% 0.35 150)')!;
    const mapped = toGamut(wide.rgb, 'srgb');
    const [lightness = 0, , hue = 0] = oklch.fromRgb(mapped);
    expect(Math.abs(lightness - 70)).toBeLessThan(2);
    expect(Math.abs(hue - 150)).toBeLessThan(4);
    expect(mapped.every((value) => value >= 0 && value <= 1)).toBe(true);
  });

  it('is wide where the format holds it, and mapped where it does not', () => {
    const green = 'color(display-p3 0 1 0)';
    expect(formatColor(green, displayP3)).toBe(green);
    expect(formatColor(green, oklch)).toMatch(/^oklch\(84\.\d+% 0\.36/);
    expect(hsb.fromRgb(parseColor(green)!.rgb).every((v) => v >= 0)).toBe(true);
    expect(rgb.fromRgb(parseColor(green)!.rgb).every((v) => v <= 255)).toBe(
      true,
    );
  });
});

it('HSB and HSL read what they write', () => {
  for (const space of [hsb, hsl, rgb]) {
    for (const text of ['#7a4dbf', '#0d0c0d', '#ffcc00', '#00ffaa']) {
      const color = parseColor(text)!;
      const back = space.toRgb(space.fromRgb(color.rgb));
      expect(formatColor({ rgb: back, alpha: 1 }, 'hex')).toBe(text);
    }
  }
  expect(hsb.fromRgb(parseColor('#7a4dbf')!.rgb).map(Math.round)).toEqual([
    264, 60, 75,
  ]);
});

it('isSameColor, however they are written', () => {
  expect(isSameColor('#7a4dbf', 'rgb(122 77 191)')).toBe(true);
  expect(isSameColor('#7a4dbf', 'hsl(263.7 47.1% 52.5%)')).toBe(true);
  expect(isSameColor('#7a4dbf', '#7a4dc0')).toBe(false);
  expect(isSameColor('#7a4dbf', '#7a4dbffe')).toBe(false);
  // Both are #00ff00 in sRGB.
  expect(isSameColor('#00ff00', 'color(display-p3 0 1 0)')).toBe(false);
  expect(isSameColor('red', 'red')).toBe(false);
});

it('contrastRatio is WCAG 2', () => {
  expect(contrastRatio('#000', '#fff')).toBe(21);
  expect(contrastRatio('#fff', '#767676')).toBeCloseTo(4.54, 2);
  expect(contrastRatio('red', '#fff')).toBeNaN();
});

it.each([
  ['#7a4dbf', 'dark vibrant purple'],
  ['#ffffff', 'white'],
  ['#000000', 'black'],
  ['#808080', 'gray'],
  ['#222222', 'very dark gray'],
  ['#ff0000', 'vibrant red'],
  ['#8b4513', 'dark brown'],
  ['#ffff00', 'very light vibrant yellow'],
  ['#0000ff', 'dark vibrant blue'],
  ['#ffc0cb', 'very light pale pink'],
  ['#00000000', 'transparent'],
  ['nothing', ''],
])('colorName: %s is %s', (text, name) => {
  expect(colorName(text)).toBe(name);
});

it('colorName of numbers too large to calculate with', () => {
  expect(colorName('color(srgb 1e300 0 0)')).toMatch(/gray|white|black/);
  expect(colorName('color(srgb 1e300 0 0)', { isHueOnly: true })).not.toBe('');
});

it.each([
  // Almost white and black: what is written has no hue to tell.
  ['color(srgb 1 0.9999 1)', 'hsl(0 0% 100%)'],
  ['color(srgb 0 0 0.0001)', 'hsl(0 0% 0%)'],
  ['#ffffff', 'hsl(0 0% 100%)'],
  ['#fffffe', 'hsl(60 100% 99.8%)'],
])('%s in HSL is %s', (text, hsl) => {
  expect(formatColor(text, 'hsl')).toBe(hsl);
});

it('colorName of the hue alone', () => {
  expect(colorName('#7a4dbf', { isHueOnly: true })).toBe('purple');
});
