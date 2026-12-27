/**
 * `@uniaria/core/color-swatch-group` — the ColorSwatchGroup definition: fixed
 * colors to choose from, alone or in a ColorPicker. Render it with
 * `useBehavior(colorSwatchGroup, props)` from `@uniaria/react`, or the
 * `<uni-color-swatch-group>` element from `@uniaria/elements/color-swatch-group`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { colorSwatchGroup } from './color-swatch-group';

export { colorSwatchGroup } from './color-swatch-group';

export type ColorSwatchGroupProps = PropsOf<typeof colorSwatchGroup>;
export type ColorSwatchGroupState = StateOf<typeof colorSwatchGroup>;
