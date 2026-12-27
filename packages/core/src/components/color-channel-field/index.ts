/**
 * `@uniaria/core/color-channel-field` — the ColorChannelField definition: one
 * channel of a color as a number, alone or in a ColorPicker. Render it with
 * `useBehavior(colorChannelField, props)` from `@uniaria/react`, or the
 * `<uni-color-channel-field>` element from `@uniaria/elements/color-channel-field`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { colorChannelField } from './color-channel-field';

export { colorChannelField } from './color-channel-field';

export type ColorChannelFieldProps = PropsOf<typeof colorChannelField>;
export type ColorChannelFieldState = StateOf<typeof colorChannelField>;
