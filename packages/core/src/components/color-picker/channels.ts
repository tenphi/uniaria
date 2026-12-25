/**
 * Which channel a piece moves (ColorPicker spec, Channels), and what the color
 * looks like along it.
 */

import { toGamut, toP3 } from '../../collections/colors/convert';
import type { ColorView } from '../../collections/colors/kept';
import { ALPHA, hsb, hsl, rgb } from '../../collections/colors/spaces';
import type {
  Color,
  ColorChannel,
  ColorGamut,
  ColorSpace,
  RGB,
} from '../../collections/colors/types';
import type { ColorHolder } from './holder';

/** A space of ours by its name, or one of your own. */
export type ColorSpaceName = 'hsb' | 'hsl' | 'rgb';

/** In the order a channel without a space is looked up. */
const SPACES: readonly ColorSpace[] = [hsb, hsl, rgb];

export interface KnownChannel extends ColorChannel {
  readonly space: ColorSpace;
  /** Its place in the space; -1 for alpha, which is in every one. */
  readonly index: number;
}

/** `null` for a channel that its space doesn't have. */
export function findChannel(
  key: string,
  space: ColorSpaceName | ColorSpace | undefined,
): KnownChannel | null {
  const spaces =
    typeof space === 'object'
      ? [space]
      : SPACES.filter(({ name }) => space === undefined || name === space);
  if (key === ALPHA.key && spaces[0]) {
    return { ...ALPHA, space: spaces[0], index: -1 };
  }
  for (const each of spaces) {
    const index = each.channels.findIndex((channel) => channel.key === key);
    if (index >= 0) return { ...each.channels[index]!, space: each, index };
  }
  return null;
}

/** A CSS color, `rgb()` unless the gamut is wider. */
export function cssColor(
  { rgb: color, alpha }: Color,
  gamut: ColorGamut,
): string {
  const isWide = gamut !== 'srgb';
  const fitting = toGamut(color, gamut);
  const values = isWide
    ? toP3(fitting).map((value) => Number(value.toFixed(4)) || 0)
    : fitting.map((value) => Math.round(value * 255));
  const text = values.join(' ');
  const end = alpha < 1 ? ` / ${Number(alpha.toFixed(3))}` : '';
  return isWide ? `color(display-p3 ${text}${end})` : `rgb(${text}${end})`;
}

const spreadOf = (color: RGB) => Math.max(...color) - Math.min(...color);

/** How the other channels make a hue its fullest: at half their range, or full. */
const fullest = new WeakMap<ColorSpace, readonly number[]>();

/** The full color of a hue, in whatever space it is. */
export function fullHue(
  { space, index }: KnownChannel,
  hue: number,
  gamut: ColorGamut,
): Color {
  const { channels } = space;
  const colorAt = (shares: readonly number[], at: number) => {
    const values = channels.map(({ min }) => min);
    values[index] = at;
    channels.forEach(({ min, max }, each) => {
      if (each === index) return;
      const end = typeof max === 'number' ? max : max(values, gamut);
      values[each] = min + (end - min) * shares[each]!;
    });
    return space.toRgb(values);
  };
  let shares = fullest.get(space);
  if (!shares) {
    // Every choice of half or full for the others, and which is the strongest.
    let most = -1;
    for (let choice = 0; choice < 2 ** channels.length; choice++) {
      const next = channels.map((_, each) => (choice & (2 ** each) ? 1 : 0.5));
      const spread = spreadOf(toGamut(colorAt(next, 0), 'srgb'));
      if (spread > most) {
        most = spread;
        shares = next;
      }
    }
    fullest.set(space, shares!);
  }
  return { rgb: toGamut(colorAt(shares!, hue), gamut), alpha: 1 };
}

/** Channels that a gradient can't draw even, with stops this far apart. */
const PARTS = 16;

/** How many parts of a track a browser blends as the color changes. */
function partsOf({ space, index, key }: KnownChannel): number {
  if (index < 0 || space === rgb) return 1;
  if (key === 'hue' && (space === hsb || space === hsl)) return 6;
  if (space === hsb) return 1;
  if (space === hsl) return key === 'lightness' ? 2 : 1;
  return PARTS;
}

/** Without a color, the pieces stand at red. */
export const colorNow = ({ color }: ColorView): Color =>
  color ?? { rgb: [1, 0, 0], alpha: 1 };

/** The colors along a channel, for a gradient. */
export function stopsOf(
  known: KnownChannel,
  holder: Pick<ColorHolder, 'view' | 'gamut' | 'maxOf'>,
): string {
  const { space, index, key, min } = known;
  const view = holder.view();
  // Ours are sRGB's, and a browser blends other notations another way.
  const gamut = SPACES.includes(space) ? 'srgb' : holder.gamut();
  const parts = partsOf(known);
  const max = index < 0 ? 100 : holder.maxOf(space, index);
  const values = view.channels(space);
  return Array.from({ length: parts + 1 }, (_, part) => {
    if (index < 0) return { ...colorNow(view), alpha: part };
    const at = min + ((max - min) * part) / parts;
    if (key === 'hue') return fullHue(known, at, gamut);
    return {
      rgb: space.toRgb(
        values.map((value, each) => (each === index ? at : value)),
      ),
      alpha: 1,
    };
  })
    .map((color) => cssColor(color, gamut))
    .join(', ');
}
