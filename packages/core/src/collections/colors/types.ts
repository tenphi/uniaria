/** What a color, a space and a format are (ColorPicker spec, The color). */

/** Red, green and blue in sRGB, 0 to 1. Outside of it for a wider gamut. */
export type RGB = readonly [red: number, green: number, blue: number];

export interface Color {
  readonly rgb: RGB;
  /** 0 to 1. */
  readonly alpha: number;
}

/** Which colors a text can hold, or a screen can show. */
export type ColorGamut = 'srgb' | 'display-p3';

/** One axis of a space. */
export interface ColorChannel {
  /** What `channel` names: `'hue'`. */
  readonly key: string;
  /** What a screen reader says: "Hue". */
  readonly label: string;
  readonly min: number;
  /** A number, or one that depends on the others, as chroma's does. */
  readonly max:
    number | ((channels: readonly number[], gamut: ColorGamut) => number);
  readonly step: number;
  readonly formatOptions?: Intl.NumberFormatOptions;
}

/** Axes to move a color along. Make the object once: it is compared as one. */
export interface ColorSpace {
  readonly name: string;
  readonly channels: readonly ColorChannel[];
  toRgb(channels: readonly number[]): RGB;
  fromRgb(rgb: RGB): readonly number[];
}

/** A space that has a text too, so a value can be written in it. */
export interface ColorTextSpace extends ColorSpace {
  /** The colors its text can hold; `'srgb'` by default. */
  readonly gamut?: ColorGamut;
  /** Reads its own text, or returns `null`. */
  parse(
    text: string,
  ): { readonly channels: readonly number[]; readonly alpha: number } | null;
  format(channels: readonly number[], alpha: number): string;
}

/** What a color is written in. */
export type ColorFormat = 'hex' | 'rgb' | 'hsl' | ColorTextSpace;
