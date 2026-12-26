import { describe, expect, it } from 'vitest';

import { oklch } from '../../collections/colors/oklch.fixture';
import { hsb, hsl, rgb } from '../../collections/colors/spaces';
import { parseColor } from '../../collections/colors/text';
import type { ColorGamut, ColorSpace } from '../../collections/colors/types';
import { cssColor, findChannel, fullHue, stopsOf } from './channels';

const PURPLE = parseColor('#7a4dbf')!;

const stops = (
  key: string,
  space?: ColorSpace,
  { color = PURPLE, gamut = 'srgb' as ColorGamut } = {},
) => {
  const known = findChannel(key, space)!;
  return stopsOf(known, {
    view: () => ({
      color,
      asked: null,
      channels: (each) => each.fromRgb(color.rgb),
    }),
    gamut: () => gamut,
    maxOf: (each, index) => {
      const { max } = each.channels[index]!;
      return typeof max === 'number'
        ? max
        : max(each.fromRgb(color.rgb), gamut);
    },
  }).split(/, (?=rgb|color)/);
};

describe('findChannel', () => {
  it('takes the first space that has it', () => {
    expect(findChannel('hue', undefined)?.space).toBe(hsb);
    expect(findChannel('saturation', undefined)?.space).toBe(hsb);
    expect(findChannel('lightness', undefined)?.space).toBe(hsl);
    expect(findChannel('green', undefined)?.space).toBe(rgb);
  });

  it('takes a space by name, or one of your own', () => {
    expect(findChannel('saturation', 'hsl')?.space).toBe(hsl);
    expect(findChannel('chroma', oklch)).toMatchObject({
      space: oklch,
      index: 1,
    });
  });

  it('knows alpha in every space, and nothing else', () => {
    expect(findChannel('alpha', oklch)).toMatchObject({ index: -1, max: 100 });
    expect(findChannel('red', 'hsl')).toBeNull();
    expect(findChannel('tone', undefined)).toBeNull();
    expect(findChannel('alpha', 'nothing' as 'hsb')).toBeNull();
  });
});

describe('stopsOf', () => {
  it('needs only the ends where a browser blends as the channel does', () => {
    expect(stops('saturation')).toEqual(['rgb(191 191 191)', 'rgb(75 0 191)']);
    expect(stops('brightness')).toHaveLength(2);
    expect(stops('saturation', hsl)).toHaveLength(2);
    expect(stops('green')).toEqual(['rgb(122 0 191)', 'rgb(122 255 191)']);
  });

  it('has a stop at each corner of a hue, and in the middle of a lightness', () => {
    expect(stops('hue')).toHaveLength(7);
    expect(stops('hue', hsl)).toEqual(stops('hue'));
    const [dark, middle, light] = stops('lightness');
    expect([dark, light]).toEqual(['rgb(0 0 0)', 'rgb(255 255 255)']);
    expect(middle).toBe('rgb(115 67 188)');
  });

  it('goes from clear to opaque for alpha, whatever the color has', () => {
    const color = { ...PURPLE, alpha: 0.5 };
    expect(stops('alpha', undefined, { color })).toEqual([
      'rgb(122 77 191 / 0)',
      'rgb(122 77 191)',
    ]);
  });

  it('has enough of them for another space, in its gamut', () => {
    expect(stops('lightness', oklch)).toHaveLength(17);
    expect(stops('hue', oklch)).toHaveLength(17);
    expect(stops('hue', oklch, { gamut: 'display-p3' })[0]).toMatch(
      /^color\(display-p3 /,
    );
    // Ours are sRGB's in any format: a browser blends those evenly.
    expect(stops('hue', hsb, { gamut: 'display-p3' })[0]).toBe('rgb(255 0 0)');
  });
});

describe('fullHue', () => {
  it('is strong at every hue, in a space that knows nothing of it', () => {
    const known = findChannel('hue', oklch)!;
    for (let hue = 0; hue < 360; hue += 30) {
      const { rgb: color } = fullHue(known, hue, 'srgb');
      const spread = Math.max(...color) - Math.min(...color);
      expect(spread, String(hue)).toBeGreaterThan(0.35);
    }
  });
});

it('cssColor() writes what the gamut can hold', () => {
  const green = parseColor('color(display-p3 0 1 0)')!;
  expect(cssColor(green, 'srgb')).toMatch(/^rgb\(/);
  expect(cssColor(green, 'display-p3')).toBe('color(display-p3 0 1 0)');
  expect(cssColor({ ...PURPLE, alpha: 0.25 }, 'srgb')).toBe(
    'rgb(122 77 191 / 0.25)',
  );
});
