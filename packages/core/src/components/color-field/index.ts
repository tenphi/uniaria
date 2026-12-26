/**
 * `@uniaria/core/color-field` — the ColorField definition: a color as text,
 * alone or in a ColorPicker. Render it with `useBehavior(colorField, props)`
 * from `@uniaria/react`, or the `<uni-color-field>` element from
 * `@uniaria/elements/color-field`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { colorField } from './color-field';

export { colorField } from './color-field';

export type ColorFieldProps = PropsOf<typeof colorField>;
export type ColorFieldState = StateOf<typeof colorField>;
