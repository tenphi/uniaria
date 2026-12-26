/**
 * `@uniaria/core/color-area` — the ColorArea definition: a color's saturation
 * and brightness, alone or in a ColorPicker. Render it with
 * `useBehavior(colorArea, props)` from `@uniaria/react`, or the
 * `<uni-color-area>` element from `@uniaria/elements/color-area`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { colorArea } from './color-area';

export { colorArea } from './color-area';
export type { ColorNameDetails, ColorNameText } from '../color-picker/holder';

export type ColorAreaProps = PropsOf<typeof colorArea>;
export type ColorAreaState = StateOf<typeof colorArea>;
