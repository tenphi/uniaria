/**
 * A color as text: reading and writing (ColorPicker spec, Formats and Reading),
 * and whether two are the same.
 *
 * What is written comes back as the same hex color, which takes one decimal in
 * HSL: whole numbers change nine colors out of ten.
 */

import { clamp, fromOklch, fromP3, toGamut, turn } from './convert';
import { hsl } from './spaces';
import type { Color, ColorFormat, ColorGamut, RGB } from './types';

const NUMBER =
  /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/;
const ANGLES: Readonly<Record<string, number>> = {
  deg: 1,
  grad: 0.9,
  rad: 180 / Math.PI,
  turn: 360,
};

/** A part of a function's text: `whole` is 1 as a number, and 100% too. */
function numberOf(part: string, whole: number, percent = whole): number {
  if (part === 'none') return 0;
  const [, number, unit] = NUMBER.exec(part) ?? [];
  if (number === undefined || (unit && unit !== '%')) return NaN;
  return unit
    ? (Number(number) / 100) * (percent / whole)
    : Number(number) / whole;
}

function angleOf(part: string): number {
  if (part === 'none') return 0;
  const [, number, unit = 'deg'] = NUMBER.exec(part) ?? [];
  return number === undefined || unit === '%'
    ? NaN
    : turn(Number(number) * ANGLES[unit]!);
}

// Each reads a long text in one go: a pasted one must not stop the page.
const HEX = /^#?([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/;
const FUNCTION = /^(rgb|hsl|oklch|color)(a?)\((.*)\)$/s;

/** The parts of `1 2 3 / 4`, or of `1, 2, 3, 4` where commas are allowed. */
function partsOf(text: string, allowsCommas: boolean): string[] | null {
  if (allowsCommas && text.includes(',')) {
    const parts = text.split(',').map((part) => part.trim());
    // The old syntax has no `none`, and no slash.
    return parts.length < 3 || parts.length > 4 || parts.includes('none')
      ? null
      : parts;
  }
  const [main = '', alpha, ...rest] = text.split('/');
  const parts = main.trim().split(/\s+/);
  if (parts.length !== 3 || rest.length > 0) return null;
  return alpha === undefined ? parts : [...parts, alpha.trim()];
}

function readFunction(text: string): Color | null {
  const [, name, legacy, body = ''] = FUNCTION.exec(text) ?? [];
  const inside = body.trim();
  const allowsCommas = name === 'rgb' || name === 'hsl';
  if (!name || (legacy && !allowsCommas)) return null;
  const [, profile, numbers = ''] =
    name === 'color' ? (/^(srgb|display-p3)\s+(.*)$/s.exec(inside) ?? []) : [];
  if (name === 'color' && !profile) return null;
  const parts = partsOf(profile ? numbers : inside, allowsCommas);
  if (!parts) return null;
  const [one = '', two = '', three = '', last = '1'] = parts;
  const alpha = clamp(numberOf(last, 1));
  let rgb: RGB;
  if (name === 'hsl') {
    rgb = hsl.toRgb([
      angleOf(one),
      clamp(numberOf(two, 100)) * 100,
      clamp(numberOf(three, 100)) * 100,
    ]);
  } else if (name === 'oklch') {
    rgb = fromOklch([
      clamp(numberOf(one, 1)),
      Math.max(0, numberOf(two, 1, 0.4)),
      angleOf(three),
    ]);
  } else {
    const whole = name === 'rgb' ? 255 : 1;
    rgb = [numberOf(one, whole), numberOf(two, whole), numberOf(three, whole)];
    if (profile === 'display-p3') rgb = fromP3(rgb);
    if (name === 'rgb') rgb = toCut(rgb);
  }
  return [...rgb, alpha].every(Number.isFinite) ? { rgb, alpha } : null;
}

const toCut = ([red, green, blue]: RGB): RGB => [
  clamp(red),
  clamp(green),
  clamp(blue),
];

/**
 * Reads a color: hex with or without `#`, `rgb()`, `hsl()`, `oklch()`,
 * `color(srgb …)`, `color(display-p3 …)`, and the text of `format` when that is
 * a space of your own. `null` for anything else.
 */
export function parseColor(text: string, format?: ColorFormat): Color | null {
  if (typeof text !== 'string') return null;
  if (typeof format === 'object') {
    const own = format.parse(text);
    if (own) return { rgb: format.toRgb(own.channels), alpha: own.alpha };
  }
  const plain = text.trim().toLowerCase();
  const digits = HEX.exec(plain)?.[1];
  if (!digits) return readFunction(plain);
  const size = digits.length < 6 ? 1 : 2;
  const at = (index: number) => {
    const pair = digits.slice(index * size, (index + 1) * size);
    return pair === ''
      ? 1
      : parseInt(size === 1 ? pair + pair : pair, 16) / 255;
  };
  return { rgb: [at(0), at(1), at(2)], alpha: at(3) };
}

/** A color, or the one a text says. */
export const colorOf = (color: Color | string): Color | null =>
  typeof color === 'string' ? parseColor(color) : color;

/** `value` with up to `digits` decimals, and no `-0`. */
const decimal = (value: number, digits: number): string =>
  String(Number(value.toFixed(digits)) || 0);

export const gamutOf = (format: ColorFormat): ColorGamut =>
  typeof format === 'object' ? (format.gamut ?? 'srgb') : 'srgb';

/**
 * Writes a color in `format`, mapped to what that can hold. Empty for a text
 * that is no color.
 */
export function formatColor(
  color: Color | string,
  format: ColorFormat,
): string {
  const known = colorOf(color);
  if (!known) return '';
  const rgb = toGamut(known.rgb, gamutOf(format));
  const alpha = clamp(known.alpha);
  if (typeof format === 'object') {
    return format.format(format.fromRgb(rgb), alpha);
  }
  const bytes = rgb.map((value) => Math.round(value * 255));
  if (format === 'hex') {
    const opacity = Math.round(alpha * 255);
    return `#${[...bytes, ...(opacity < 255 ? [opacity] : [])]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')}`;
  }
  const opacity = decimal(alpha, 3);
  const end = opacity === '1' ? ')' : ` / ${opacity})`;
  if (format === 'rgb') return `rgb(${bytes.join(' ')}${end}`;
  const [hue = 0, saturation = 0, lightness = 0] = hsl.fromRgb(rgb);
  const middle = decimal(lightness, 1);
  // What rounds to black or white has no color left.
  const share = Number(middle) % 100 ? decimal(saturation, 1) : '0';
  const angle = decimal(hue, 1);
  // A gray has no hue, and 360 is 0.
  return `hsl(${share === '0' || angle === '360' ? 0 : angle} ${share}% ${middle}%${end}`;
}

/** How much two colors may differ, in steps of 255. */
const SAME = 0.75;

/** The one rule for the same color, with or without alpha. */
export const isSame = (one: Color, other: Color, hasAlpha = true): boolean =>
  one.rgb.every(
    (value, index) => Math.abs(value - other.rgb[index]!) * 255 < SAME,
  ) &&
  (!hasAlpha || Math.abs(one.alpha - other.alpha) * 255 < SAME);

/** Whether two colors are the same, however they are written. */
export function isSameColor(
  one: Color | string,
  other: Color | string,
): boolean {
  const [a, b] = [colorOf(one), colorOf(other)];
  return a !== null && b !== null && isSame(a, b);
}
