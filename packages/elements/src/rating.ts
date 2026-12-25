/**
 * `@uniaria/elements/rating` — registers `<uni-rating>` on import. Write a
 * star for each point, keyed from `1`, with a radio inside keyed by its value,
 * or two for half stars (`2.5` and `3`).
 *
 * ```html
 * <uni-rating name="quality" max-value="2">
 *   <div data-uni="rating">
 *     <span data-element="Label">Quality</span>
 *     <span data-element="Star" data-key="1" style="position: relative">
 *       ★<input data-element="Input" data-key="1" type="radio" />
 *     </span>
 *     <span data-element="Star" data-key="2" style="position: relative">
 *       ★<input data-element="Input" data-key="2" type="radio" />
 *     </span>
 *     <button data-element="Clear" type="button">×</button>
 *   </div>
 * </uni-rating>
 * ```
 */

import { rating } from '@uniaria/core/rating';

import type { UniElement, UniElementConstructor } from './define-element';
import { defineElement } from './define-element';

export type UniRatingElement = UniElement<typeof rating>;

// Annotated, as every element is: see `UniElementConstructor`.
export const UniRating: UniElementConstructor<typeof rating> | undefined =
  defineElement(rating);

declare global {
  interface HTMLElementTagNameMap {
    'uni-rating': UniRatingElement;
  }
}
