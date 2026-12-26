/**
 * `@uniaria/core/color-picker` — the ColorPicker definition: it holds a color
 * for the ColorArea and the ColorSliders inside. Render it with
 * `useBehavior(colorPicker, props)` from `@uniaria/react`, or the
 * `<uni-color-picker>` element from `@uniaria/elements/color-picker`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { colorPicker } from './color-picker';

export { colorPicker } from './color-picker';
export { colorPickerLink } from './link';
export type { ColorNameDetails, ColorNameText } from './holder';

export type ColorPickerProps = PropsOf<typeof colorPicker>;
export type ColorPickerState = StateOf<typeof colorPicker>;
