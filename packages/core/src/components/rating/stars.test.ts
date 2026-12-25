import { describe, expect, it } from 'vitest';

import {
  fillOf,
  nearestOf,
  ratedOf,
  ratingValues,
  starsOf,
  stepOf,
} from './stars';

describe('ratingValues', () => {
  it("gives a star's radios", () => {
    expect(ratingValues(3)).toEqual([3]);
    expect(ratingValues(3, 1)).toEqual([3]);
    expect(ratingValues(3, 0.5)).toEqual([2.5, 3]);
  });
});

describe('the value', () => {
  it('is no rating at 0, below it, and for what is no number', () => {
    for (const value of [0, -1, Number.NaN, null, undefined, '3']) {
      expect(ratedOf(value, 5), String(value)).toBeNull();
    }
    expect(ratedOf(0.1, 5)).toBe(0.1);
    expect(ratedOf(7, 5)).toBe(5);
    expect(ratedOf(Infinity, 5)).toBe(5);
  });

  it('counts as the nearest radio, halfway as the higher one', () => {
    expect([0.2, 3.49, 3.5, 4.2].map((value) => nearestOf(value, 1))).toEqual([
      1, 3, 4, 4,
    ]);
    expect([0.1, 3.7, 3.75, 4.2].map((value) => nearestOf(value, 0.5))).toEqual(
      [0.5, 3.5, 4, 4],
    );
  });

  it('lights stars, the last one in part', () => {
    const fills = (value: number | null) =>
      [1, 2, 3, 4, 5].map((star) => fillOf(star, value));
    expect(fills(4.2)).toEqual([1, 1, 1, 1, 0.2]);
    expect(fills(2.5)).toEqual([1, 1, 0.5, 0, 0]);
    expect(fills(null)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('props that make no sense', () => {
  it('fall back to five whole stars', () => {
    expect([0, -1, Number.NaN, Infinity].map(starsOf)).toEqual([5, 5, 5, 5]);
    expect([3, 3.9].map(starsOf)).toEqual([3, 3]);
    expect([1, 0.5, 0, 0.25, undefined].map(stepOf)).toEqual([1, 0.5, 1, 1, 1]);
  });
});
