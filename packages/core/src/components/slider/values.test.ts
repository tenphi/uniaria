import { describe, expect, it } from 'vitest';

import {
  displayOptions,
  keyTarget,
  moveThumb,
  pageStepOf,
  percentOf,
  rangeOf,
  shapeOf,
  thumbBounds,
  thumbForDirection,
  thumbForPress,
  valuesOf,
} from './values';

const PERCENT = rangeOf(0, 100, 1, 0);

describe('the props, made usable', () => {
  it('keeps a step above 0 and the maximum at least the minimum', () => {
    expect(rangeOf(0, 100, 0, 0)).toEqual({
      min: 0,
      max: 100,
      step: 1,
      gap: 0,
    });
    expect(rangeOf(10, 5, -2, 0)).toMatchObject({ min: 10, max: 10, step: 1 });
    expect(rangeOf(0, 1, 0.1, 3).gap).toBe(0.3);
  });
});

describe('the values the thumbs keep', () => {
  it('snaps onto min + n × step and stays between the bounds', () => {
    expect(valuesOf(52.4, rangeOf(0, 100, 5, 0))).toEqual([50]);
    expect(valuesOf(52.5, rangeOf(0, 100, 5, 0))).toEqual([55]);
    expect(valuesOf(3, rangeOf(1, 10, 2, 0))).toEqual([3]);
    expect(valuesOf(150, PERCENT)).toEqual([100]);
    expect(valuesOf(-5, PERCENT)).toEqual([0]);
  });

  it('starts at the minimum without a value, or with one that is no number', () => {
    expect(valuesOf(undefined, rangeOf(20, 100, 1, 0))).toEqual([20]);
    expect(valuesOf('x', PERCENT)).toEqual([0]);
    expect(valuesOf('40', PERCENT)).toEqual([40]);
  });

  it('sorts a pair, and keeps it the gap apart', () => {
    expect(valuesOf([80, 20], PERCENT)).toEqual([20, 80]);
    expect(valuesOf([50, 52], rangeOf(0, 100, 1, 5))).toEqual([50, 55]);
    // At the top there is no room above, so the low end gives way.
    expect(valuesOf([99, 100], rangeOf(0, 100, 1, 5))).toEqual([95, 100]);
  });

  it('sorts any number, and keeps each pair of neighbours the gap apart', () => {
    const gap = rangeOf(0, 100, 1, 5);
    expect(valuesOf([80, 20, 50], PERCENT)).toEqual([20, 50, 80]);
    expect(valuesOf([20, 22, 24], gap)).toEqual([20, 25, 30]);
    expect(valuesOf([98, 99, 100], gap)).toEqual([90, 95, 100]);
  });

  it('reads an array of one as one thumb, and an empty one as the minimum', () => {
    expect(valuesOf([30], PERCENT)).toEqual([30]);
    expect(valuesOf([], rangeOf(10, 20, 1, 0))).toEqual([10]);
  });

  it('is reported in the shape it came in', () => {
    expect(shapeOf([40], false)).toBe(40);
    expect(shapeOf([40], true)).toEqual([40]);
    expect(shapeOf([20, 80], true)).toEqual([20, 80]);
  });

  it('places each value from 0 to 100 percent', () => {
    expect(percentOf(25, rangeOf(0, 200, 1, 0))).toBe(12.5);
    expect(percentOf(1, rangeOf(0, 3, 1, 0))).toBe(33.3333);
    expect(percentOf(5, rangeOf(5, 5, 1, 0))).toBe(0);
  });
});

describe('each thumb', () => {
  it('is bounded by the other thumb and the gap', () => {
    const range = rangeOf(0, 100, 1, 10);
    expect(thumbBounds([20, 80], 0, range)).toEqual({ lower: 0, upper: 70 });
    expect(thumbBounds([20, 80], 1, range)).toEqual({ lower: 30, upper: 100 });
    expect(thumbBounds([50], 0, range)).toEqual({ lower: 0, upper: 100 });
    expect(thumbBounds([20, 50, 80], 1, range)).toEqual({
      lower: 30,
      upper: 70,
    });
  });

  it('keeps its value within its bounds when the gaps do not fit', () => {
    const range = rangeOf(0, 10, 1, 6);
    const values = valuesOf([0, 5, 10], range);
    expect(values).toEqual([0, 4, 10]);
    expect(thumbBounds(values, 1, range)).toEqual({ lower: 4, upper: 4 });
    values.forEach((value, index) => {
      const { lower, upper } = thumbBounds(values, index, range);
      expect(lower).toBeLessThanOrEqual(value);
      expect(upper).toBeGreaterThanOrEqual(value);
    });
  });

  it('stops at its bounds, so thumbs never cross or push', () => {
    expect(moveThumb([20, 80], 0, 95, PERCENT)).toEqual([80, 80]);
    expect(moveThumb([20, 80], 1, 3, rangeOf(0, 100, 1, 5))).toEqual([20, 25]);
  });

  it('ends on the last step below the maximum when the step misses it', () => {
    const range = rangeOf(0, 10, 3, 0);
    expect(thumbBounds([3], 0, range).upper).toBe(9);
    expect(valuesOf(10, range)).toEqual([9]);
  });
});

describe('the thumb a press moves', () => {
  it('is the nearest by the distance before snapping, the first on a tie', () => {
    expect(thumbForPress([20, 80], 49.9)).toEqual({ index: 0, stack: [0] });
    expect(thumbForPress([20, 80], 50.1)).toEqual({ index: 1, stack: [1] });
    expect(thumbForPress([20, 80], 50)).toEqual({ index: 0, stack: [0] });
  });

  it('on stacked thumbs, is picked by the side of the press, or the first move', () => {
    expect(thumbForPress([50, 50], 30).index).toBe(0);
    expect(thumbForPress([50, 50], 70).index).toBe(1);
    expect(thumbForPress([50, 50], 50)).toEqual({ index: null, stack: [0, 1] });
    expect(thumbForPress([50, 50, 50], 40)).toEqual({
      index: 0,
      stack: [0, 1, 2],
    });
    expect(thumbForPress([20, 50, 50, 80], 60).index).toBe(2);
    expect(thumbForDirection([1, 2], -1)).toBe(1);
    expect(thumbForDirection([0, 1], -1)).toBe(0);
    expect(thumbForDirection([0, 1], 1)).toBe(1);
  });
});

describe('the keys', () => {
  const context = {
    shiftKey: false,
    isRtl: false,
    orientation: 'horizontal' as 'horizontal' | 'vertical',
    pageStep: 10,
  };
  const at = (key: string, overrides: Partial<typeof context> = {}) =>
    keyTarget(
      key,
      { ...context, ...overrides },
      50,
      { lower: 20, upper: 90 },
      PERCENT,
    );

  it('step with every arrow, and page with Shift, Page Up and Page Down', () => {
    expect([at('ArrowRight'), at('ArrowUp')]).toEqual([51, 51]);
    expect([at('ArrowLeft'), at('ArrowDown')]).toEqual([49, 49]);
    expect(at('ArrowUp', { shiftKey: true })).toBe(60);
    expect([at('PageUp'), at('PageDown')]).toEqual([60, 40]);
  });

  it("go to the thumb's own bounds with Home and End", () => {
    expect([at('Home'), at('End')]).toEqual([20, 90]);
  });

  it('swap Right and Left only on a horizontal slider in a right-to-left page', () => {
    expect(at('ArrowRight', { isRtl: true })).toBe(49);
    expect(at('ArrowLeft', { isRtl: true })).toBe(51);
    expect(at('ArrowRight', { isRtl: true, orientation: 'vertical' })).toBe(51);
  });

  it('leave every other key alone', () => {
    expect(at('Enter')).toBe(null);
    expect(at('a')).toBe(null);
  });

  it('page by a tenth of the range on the step, at least one step', () => {
    expect(pageStepOf(rangeOf(0, 100, 1, 0), undefined)).toBe(10);
    expect(pageStepOf(rangeOf(0, 50, 1, 0), undefined)).toBe(5);
    expect(pageStepOf(rangeOf(0, 100, 7, 0), undefined)).toBe(7);
    expect(pageStepOf(rangeOf(0, 10, 3, 0), undefined)).toBe(3);
    expect(pageStepOf(rangeOf(0, 100, 1, 0), 25)).toBe(25);
    expect(pageStepOf(rangeOf(0, 100, 5, 0), 12)).toBe(10);
  });
});

describe('the value text', () => {
  it("shows the step's decimals, and the consumer's maximum when given", () => {
    expect(displayOptions({}, 0.0001, 3).maximumFractionDigits).toBe(4);
    expect(displayOptions({}, 1, 3).maximumFractionDigits).toBe(3);
    expect(
      displayOptions({ style: 'percent' }, 0.001, 0).maximumFractionDigits,
    ).toBe(1);
    expect(displayOptions({ maximumFractionDigits: 0 }, 0.5, 3)).toEqual({
      maximumFractionDigits: 0,
    });
  });
});
