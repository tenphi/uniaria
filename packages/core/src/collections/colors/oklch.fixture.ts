/**
 * OKLCH as a space of an app's own: it proves that `ColorTextSpace` has what a
 * design system's space needs, before the type is published.
 */

import { fits, fromOklch, toOklch } from './convert';
import { parseColor } from './text';
import type { ColorGamut, ColorTextSpace } from './types';

/**
 * The most chroma a lightness and a hue have, or `chroma` when that is more and
 * still fits: near blue there is a gap. Half a step of 255 outside still fits,
 * which is what rounding a text leaves.
 */
function endOfChroma(
  lightness: number,
  chroma: number,
  hue: number,
  gamut: ColorGamut,
): number {
  const isInside = (value: number) =>
    fits(fromOklch([lightness, value, hue]), gamut, 0.5 / 255);
  let low = 0;
  let high = 0.5;
  while (high - low > 1e-5) {
    const middle = (low + high) / 2;
    if (isInside(middle)) low = middle;
    else high = middle;
  }
  return Math.max(0.001, low, isInside(chroma) ? chroma : 0);
}

const decimal = (value: number, digits: number) =>
  Number(value.toFixed(digits)) || 0;

export const oklch: ColorTextSpace = {
  name: 'oklch',
  gamut: 'display-p3',
  channels: [
    { key: 'lightness', label: 'Lightness', min: 0, max: 100, step: 1 },
    {
      key: 'chroma',
      label: 'Chroma',
      min: 0,
      max: ([lightness = 0, chroma = 0, hue = 0], gamut) =>
        endOfChroma(lightness / 100, chroma, hue, gamut),
      step: 0.001,
    },
    { key: 'hue', label: 'Hue', min: 0, max: 360, step: 1 },
  ],
  toRgb: ([lightness = 0, chroma = 0, hue = 0]) =>
    fromOklch([lightness / 100, chroma, hue]),
  fromRgb(rgb) {
    const [lightness, chroma, hue] = toOklch(rgb);
    return [lightness * 100, chroma, hue];
  },
  parse(text) {
    const color = text.startsWith('oklch(') ? parseColor(text) : null;
    return color && { channels: this.fromRgb(color.rgb), alpha: color.alpha };
  },
  format([lightness = 0, chroma = 0, hue = 0], alpha) {
    const c = decimal(chroma, 5);
    const h = decimal(hue, 2) % 360;
    const end = alpha < 1 ? ` / ${decimal(alpha, 3)}` : '';
    return `oklch(${decimal(lightness, 2)}% ${c} ${c ? h : 0}${end})`;
  },
};
