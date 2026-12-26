/**
 * The spaces a color is moved in: HSB, HSL and RGB (ColorPicker spec,
 * Channels). They are sRGB's, so a wider color is mapped before it is read, and
 * the numbers stay in their range.
 */

import { toGamut, turn } from './convert';
import type { ColorChannel, ColorSpace, RGB } from './types';

const channel = (
  key: string,
  max: number,
  formatOptions?: Intl.NumberFormatOptions,
): ColorChannel => ({
  key,
  label: key[0]!.toUpperCase() + key.slice(1),
  min: 0,
  max,
  step: 1,
  ...(formatOptions && { formatOptions }),
});
const unit = (name: string): Intl.NumberFormatOptions => ({
  style: 'unit',
  unit: name,
  unitDisplay: 'narrow',
});
const percent = (key: string) => channel(key, 100, unit('percent'));

const HUE = channel('hue', 360, unit('degree'));
const SATURATION = percent('saturation');
export const ALPHA: ColorChannel = percent('alpha');

/** The hue, and the largest and smallest of red, green and blue. */
function hueOf([red, green, blue]: RGB) {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  // Less is what rounding leaves of a gray.
  const spread = max - min > 1e-9 ? max - min : 0;
  let hue = 0;
  if (spread) {
    if (max === red) hue = (green - blue) / spread;
    else if (max === green) hue = (blue - red) / spread + 2;
    else hue = (red - green) / spread + 4;
  }
  return { hue: turn(hue * 60), max, min, spread };
}

export const hsb: ColorSpace = {
  name: 'hsb',
  channels: [HUE, SATURATION, percent('brightness')],
  toRgb([hue = 0, saturation = 0, brightness = 0]) {
    const top = brightness / 100;
    const at = (offset: number) => {
      const place = (offset + hue / 60) % 6;
      return (
        top -
        ((top * saturation) / 100) * Math.max(0, Math.min(place, 4 - place, 1))
      );
    };
    return [at(5), at(3), at(1)];
  },
  fromRgb(rgb) {
    const { hue, max, spread } = hueOf(toGamut(rgb, 'srgb'));
    return [hue, max ? (spread / max) * 100 : 0, max * 100];
  },
};

export const hsl: ColorSpace = {
  name: 'hsl',
  channels: [HUE, SATURATION, percent('lightness')],
  toRgb([hue = 0, saturation = 0, lightness = 0]) {
    const middle = lightness / 100;
    const reach = (saturation / 100) * Math.min(middle, 1 - middle);
    const at = (offset: number) => {
      const place = (offset + hue / 30) % 12;
      return middle - reach * Math.max(-1, Math.min(place - 3, 9 - place, 1));
    };
    return [at(0), at(8), at(4)];
  },
  fromRgb(rgb) {
    const { hue, max, min, spread } = hueOf(toGamut(rgb, 'srgb'));
    const middle = (max + min) / 2;
    return [
      hue,
      spread ? (spread / (1 - Math.abs(2 * middle - 1))) * 100 : 0,
      middle * 100,
    ];
  },
};

export const rgb: ColorSpace = {
  name: 'rgb',
  channels: [channel('red', 255), channel('green', 255), channel('blue', 255)],
  toRgb: ([red = 0, green = 0, blue = 0]) => [
    red / 255,
    green / 255,
    blue / 255,
  ],
  fromRgb: (color) => toGamut(color, 'srgb').map((value) => value * 255),
};
