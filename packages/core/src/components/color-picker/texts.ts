/**
 * Every text the color components say or show (ColorPicker spec, What a screen
 * reader should say), in one place: the screen reader probe may change them.
 */

import type { ColorChannel } from '../../collections/colors/types';

/** The defaults of the props with a text. */
export const TEXTS = {
  emptyLabel: 'No color',
} as const;

/** A channel's number and what it looks like: "264°, purple". */
export const sliderText = (formatted: string, name: string): string =>
  name === '' ? formatted : `${formatted}, ${name}`;

/** A channel's name: "Hue". */
export const channelLabel = (
  { key, label }: ColorChannel,
  labels: Partial<Record<string, string>> | undefined,
): string => labels?.[key] ?? label;
