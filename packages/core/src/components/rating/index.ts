/**
 * `@uniaria/core/rating` — the Rating definition. Render it with
 * `useBehavior(rating, props)` from `@uniaria/react`, or the `<uni-rating>`
 * element from `@uniaria/elements/rating`. `ratingValues(star, step)` gives
 * the keys of a star's radios.
 */

import type { PropsOf, StateOf } from '../../runtime';
import type { rating } from './rating';

export { rating } from './rating';
export type { RatingText, RatingTextDetails } from './rating';
export { ratingValues } from './stars';
export type { RatingStep } from './stars';

export type RatingProps = PropsOf<typeof rating>;
export type RatingState = StateOf<typeof rating>;
