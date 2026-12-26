/*
 * Portions adapted from React Spectrum
 * (packages/react-stately/src/color/Color.ts):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * A color's name in English, such as "dark vibrant purple" (ColorPicker spec,
 * Names of colors), and the contrast of two colors. The names are React Aria's,
 * from OKLCH, where the same lightness looks equally light in every hue.
 */

import { clamp, linear, toOklch } from './convert';
import { colorOf } from './text';
import type { Color } from './types';

/** Where each hue starts, from the last to the first. */
const HUES = [
  [349, 'pink'],
  [320, 'magenta'],
  [284, 'purple'],
  [264, 'blue'],
  [175, 'cyan'],
  [135, 'green'],
  [94, 'yellow'],
  [48, 'orange'],
  [15, 'red'],
  [0, 'pink'],
] as const;

const DARK = 0.55;
/** Under it, an orange is a brown. */
const BROWN = 0.68;
/** Under it, a yellow looks greenish. */
const PURE_YELLOW = 0.85;
/** Less chroma is a gray. */
const GRAY = 0.001;

/** The hue's name, and the lightness its adjective goes by. */
function hueName(lightness: number, chroma: number, hue: number) {
  // Numbers too large to calculate with have no hue either.
  if (!(chroma >= GRAY) || Number.isNaN(hue)) {
    return ['gray', lightness] as const;
  }
  const index = HUES.findIndex(([start]) => hue >= start);
  const [start, name] = HUES[index]!;
  const [end, next] = HUES[index - 1] ?? [360, 'pink'];
  const isBrown = name === 'orange' && lightness < BROWN;
  const own = isBrown ? 'brown' : name;
  // "Brown" is an orange that is dark already.
  const seen =
    name === 'orange' && !isBrown ? lightness - BROWN + DARK : lightness;
  if (hue > start + (end - start) / 2 && own !== next) {
    return [`${own} ${next}`, seen] as const;
  }
  return [
    own === 'yellow' && lightness < PURE_YELLOW ? 'yellow green' : own,
    seen,
  ] as const;
}

export interface ColorNameOptions {
  /** Only the hue, for a slider that sets it: "purple". */
  readonly isHueOnly?: boolean;
}

/** Empty for a text that is no color. */
export function colorName(
  color: Color | string,
  { isHueOnly = false }: ColorNameOptions = {},
): string {
  const known = colorOf(color);
  if (!known) return '';
  const [lightness, chroma, hue] = toOklch(known.rgb);
  const [name, seen] = hueName(lightness, chroma, hue);
  if (isHueOnly) return name;
  if (known.alpha === 0) return 'transparent';
  if (lightness > 0.999) return 'white';
  if (lightness < 0.001) return 'black';
  let light = '';
  if (seen < 0.3) light = 'very dark';
  else if (seen < DARK) light = 'dark';
  else if (seen >= 0.85) light = 'very light';
  else if (seen >= 0.7) light = 'light';
  let strength = '';
  if (chroma >= 0.15) strength = 'vibrant';
  else if (chroma >= GRAY && chroma <= 0.1) {
    strength = seen >= 0.7 ? 'pale' : 'grayish';
  }
  return [light, strength, name].filter(Boolean).join(' ');
}

/**
 * WCAG 2's contrast, 1 to 21, of two opaque colors: alpha doesn't count. `NaN`
 * for a text that is no color.
 */
export function contrastRatio(
  one: Color | string,
  other: Color | string,
): number {
  const luminance = (color: Color | string) => {
    const known = colorOf(color);
    if (!known) return NaN;
    const [red, green, blue] = linear(known.rgb);
    return 0.2126 * clamp(red) + 0.7152 * clamp(green) + 0.0722 * clamp(blue);
  };
  const [a, b] = [luminance(one), luminance(other)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
