/**
 * The ways between sRGB, Display P3 and OKLCH, and colors that don't fit
 * (ColorPicker spec, Wide gamut).
 *
 * A color outside a gamut is mapped as CSS Color 4 says
 * (https://www.w3.org/TR/css-color-4/#binsearch): it loses chroma until
 * cutting off the rest can't be seen, and is then cut off. Losing chroma alone
 * would turn a pure blue whose last digits are off into a darker one, and
 * cutting off alone shifts the hue.
 */

import type { ColorGamut, RGB } from './types';

export const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

/** An angle from 0 up to 360. */
export const turn = (degrees: number): number => ((degrees % 360) + 360) % 360;

type Matrix = readonly [RGB, RGB, RGB];

const times = (matrix: Matrix, [a, b, c]: RGB): RGB => {
  const row = ([x, y, z]: RGB) => x * a + y * b + z * c;
  return [row(matrix[0]), row(matrix[1]), row(matrix[2])];
};

const each = (values: RGB, change: (value: number) => number): RGB => [
  change(values[0]),
  change(values[1]),
  change(values[2]),
];

/** sRGB's curve, which Display P3 shares, mirrored below 0. */
const toLinear = (value: number): number => {
  const size = Math.abs(value);
  return (
    Math.sign(value) *
    (size <= 0.04045 ? size / 12.92 : ((size + 0.055) / 1.055) ** 2.4)
  );
};
const fromLinear = (value: number): number => {
  const size = Math.abs(value);
  return (
    Math.sign(value) *
    (size <= 0.0031308 ? size * 12.92 : 1.055 * size ** (1 / 2.4) - 0.055)
  );
};

export const linear = (rgb: RGB): RGB => each(rgb, toLinear);

const TO_P3: Matrix = [
  [0.8224619687143623, 0.17753803128563775, 0],
  [0.03319419885096161, 0.9668058011490384, 0],
  [0.01708263072112003, 0.0723974406639634, 0.9105199286149165],
];
const FROM_P3: Matrix = [
  [1.2249401762805598, -0.22494017628055996, 0],
  [-0.042056954709688163, 1.0420569547096881, 0],
  [-0.019637554590334432, -0.07863604555063188, 1.0982736001409663],
];

export const toP3 = (rgb: RGB): RGB =>
  each(times(TO_P3, linear(rgb)), fromLinear);
export const fromP3 = (rgb: RGB): RGB =>
  each(times(FROM_P3, linear(rgb)), fromLinear);

// Björn Ottosson's OKLab, https://bottosson.github.io/posts/oklab/.
const TO_CONES: Matrix = [
  [0.4122214708, 0.5363325363, 0.0514459929],
  [0.2119034982, 0.6806995451, 0.1073969566],
  [0.0883024619, 0.2817188376, 0.6299787005],
];
const TO_LAB: Matrix = [
  [0.2104542553, 0.793617785, -0.0040720468],
  [1.9779984951, -2.428592205, 0.4505937099],
  [0.0259040371, 0.7827717662, -0.808675766],
];
const FROM_LAB: Matrix = [
  [1, 0.3963377774, 0.2158037573],
  [1, -0.1055613458, -0.0638541728],
  [1, -0.0894841775, -1.291485548],
];
const FROM_CONES: Matrix = [
  [4.0767416621, -3.3077115913, 0.2309699292],
  [-1.2684380046, 2.6097574011, -0.3413193965],
  [-0.0041960863, -0.7034186147, 1.707614701],
];

const toLab = (rgb: RGB): RGB =>
  times(TO_LAB, each(times(TO_CONES, linear(rgb)), Math.cbrt));

/** Lightness 0 to 1, chroma, and hue in degrees. */
export function toOklch(rgb: RGB): RGB {
  const [lightness, a, b] = toLab(rgb);
  return [
    lightness,
    Math.hypot(a, b),
    turn((Math.atan2(b, a) * 180) / Math.PI),
  ];
}

export function fromOklch([lightness, chroma, hue]: RGB): RGB {
  const angle = (hue * Math.PI) / 180;
  const lab: RGB = [
    lightness,
    chroma * Math.cos(angle),
    chroma * Math.sin(angle),
  ];
  const cones = each(times(FROM_LAB, lab), (value) => value ** 3);
  return each(times(FROM_CONES, cones), fromLinear);
}

/** How far a color may be outside and still fit: what rounding leaves. */
const ROUNDING = 1e-6;

/** Whether a gamut holds a color, all but `tolerance`. */
export const fits = (
  rgb: RGB,
  gamut: ColorGamut,
  tolerance = ROUNDING,
): boolean =>
  (gamut === 'srgb' ? rgb : toP3(rgb)).every(
    (value) => value >= -tolerance && value <= 1 + tolerance,
  );

const cutOff = (rgb: RGB, gamut: ColorGamut): RGB =>
  gamut === 'srgb'
    ? each(rgb, (value) => clamp(value))
    : fromP3(each(toP3(rgb), (value) => clamp(value)));

/** The difference nobody sees, in OKLab, and when the search is close enough. */
const UNSEEN = 0.02;
const CLOSE = 0.0001;

/** The color nearest to `rgb` that `gamut` holds. */
export function toGamut(rgb: RGB, gamut: ColorGamut): RGB {
  if (fits(rgb, gamut)) return cutOff(rgb, gamut);
  const [lightness, chroma, hue] = toOklch(rgb);
  if (lightness >= 1 - ROUNDING) return [1, 1, 1];
  if (lightness <= ROUNDING) return [0, 0, 0];
  const differenceOf = (one: RGB, other: RGB) => {
    const [l, a, b] = toLab(one);
    const [l2, a2, b2] = toLab(other);
    return Math.hypot(l - l2, a - a2, b - b2);
  };
  let cut = cutOff(rgb, gamut);
  if (differenceOf(cut, rgb) < UNSEEN) return cut;
  let low = 0;
  let high = chroma;
  let isLowInside = true;
  while (high - low > CLOSE) {
    const middle = (low + high) / 2;
    const color = fromOklch([lightness, middle, hue]);
    if (isLowInside && fits(color, gamut)) {
      low = middle;
      continue;
    }
    cut = cutOff(color, gamut);
    const difference = differenceOf(cut, color);
    if (difference >= UNSEEN) high = middle;
    else {
      if (UNSEEN - difference < CLOSE) return cut;
      isLowInside = false;
      low = middle;
    }
  }
  return cut;
}
