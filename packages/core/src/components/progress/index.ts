/**
 * `@uniaria/core/progress` — the Progress definition. Render it with
 * `useBehavior(progress, props)` from `@uniaria/react` or the `<uni-progress>`
 * element from `@uniaria/elements/progress`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { progress } from './progress';

export { progress } from './progress';
export type { GaugeText, GaugeTextDetails } from './gauge';

export type ProgressProps = PropsOf<typeof progress>;
export type ProgressState = StateOf<typeof progress>;
