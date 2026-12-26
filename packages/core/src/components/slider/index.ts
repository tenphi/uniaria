/**
 * `@uniaria/core/slider` — the Slider definition. Render it with
 * `useBehavior(slider, props)` from `@uniaria/react` or the `<uni-slider>`
 * element from `@uniaria/elements/slider`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { slider } from './slider';

export { slider } from './slider';
export type { SliderText, SliderTextDetails } from './slider';
export type { SliderValue, SliderValueOf } from './values';

export type SliderProps = PropsOf<typeof slider>;
export type SliderState = StateOf<typeof slider>;
