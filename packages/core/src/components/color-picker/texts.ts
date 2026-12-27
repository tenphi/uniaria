/**
 * Every text the color components say or show (ColorPicker spec, What a screen
 * reader should say), in one place, as VoiceOver and NVDA were heard with them.
 */

import type { ColorChannel } from '../../collections/colors/types';

/** The defaults of the props with a text. */
export const TEXTS = {
  emptyLabel: 'No color',
  buttonLabel: 'Choose color',
  requiredDescription: 'Required',
  eyeDropperLabel: 'Pick a color from the screen',
  clearLabel: 'Clear',
  areaLabel: 'Color',
  areaRoleDescription: '2D slider',
} as const;

/** The trigger's name: "Choose color, dark vibrant purple". */
export const triggerText = (label: string, name: string): string =>
  name === '' ? label : `${label}, ${name}`;

/** A channel's number and what it looks like: "264°, purple". */
export const sliderText = (formatted: string, name: string): string =>
  name === '' ? formatted : `${formatted}, ${name}`;

/** One axis of the area: "Saturation 60%". */
export const axisText = (label: string, formatted: string): string =>
  `${label} ${formatted}`;

/**
 * The area's text: both axes as it is reached, one after a key, and then what
 * the color looks like: "Saturation 61%, dark vibrant purple".
 */
export const areaText = (axes: string, name: string): string =>
  name === '' ? axes : `${axes}, ${name}`;

/** A channel's name: "Hue". */
export const channelLabel = (
  { key, label }: ColorChannel,
  labels: Partial<Record<string, string>> | undefined,
): string => labels?.[key] ?? label;
