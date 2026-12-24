/**
 * `@uniaria/core/meter` — the Meter definition. Render it with
 * `useBehavior(meter, props)` from `@uniaria/react` or the `<uni-meter>`
 * element from `@uniaria/elements/meter`.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { meter } from './meter';

export { meter } from './meter';
export type { GaugeText, GaugeTextDetails } from '../progress/gauge';

export type MeterProps = PropsOf<typeof meter>;
export type MeterState = StateOf<typeof meter>;
