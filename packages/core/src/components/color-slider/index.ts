/**
 * `@uniaria/core/color-slider` — the ColorSlider definition: one channel of a
 * color, alone or in a ColorPicker. Render it with
 * `useBehavior(colorSlider, props)` from `@uniaria/react`, or the
 * `<uni-color-slider>` element from `@uniaria/elements/color-slider`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { colorSlider } from './color-slider';

export { colorSlider } from './color-slider';
export type { ColorSpaceName } from '../color-picker/channels';
export type { ColorNameDetails, ColorNameText } from '../color-picker/holder';

export type ColorSliderProps = PropsOf<typeof colorSlider>;
export type ColorSliderState = StateOf<typeof colorSlider>;
