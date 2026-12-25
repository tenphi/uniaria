/**
 * Rating's arithmetic (spec, Selection and The preview): which radio a value
 * counts as, how much of a star is lit, and the radios of a star. DOM-free.
 */

export type RatingStep = 1 | 0.5;

/** 0.5 for half stars; anything else is whole ones. */
export const stepOf = (step: unknown): RatingStep => (step === 0.5 ? 0.5 : 1);

/** How many stars there are: a whole number, 5 for one that makes no sense. */
export const starsOf = (maxValue: number): number =>
  Number.isFinite(maxValue) && maxValue >= 1 ? Math.floor(maxValue) : 5;

/** The value in range: `null`, not rated, for 0, less or no number. */
export const ratedOf = (value: unknown, stars: number): number | null =>
  typeof value === 'number' && value > 0 ? Math.min(value, stars) : null;

/** The radio a value counts as: the nearest, and halfway the higher one. */
export const nearestOf = (value: number, step: RatingStep): number =>
  Math.max(step, Math.round(value / step) * step);

/** How much of `star`, counted from 1, `value` lights: 0 to 1. */
export const fillOf = (star: number, value: number | null): number => {
  const share = Math.min(1, Math.max(0, (value ?? 0) - star + 1));
  // 4.2 - 4 is 0.2000000000000002.
  return Math.round(share * 1e4) / 1e4;
};

/**
 * The values of a star's radios, which are the keys of its `input` parts:
 * `ratingValues(3)` is `[3]`, and `ratingValues(3, 0.5)` is `[2.5, 3]`.
 */
export function ratingValues(star: number, step: RatingStep = 1): number[] {
  return stepOf(step) === 0.5 ? [star - 0.5, star] : [star];
}
