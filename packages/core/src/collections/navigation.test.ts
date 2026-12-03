import { describe, expect, it } from 'vitest';

import { arrowDirection } from './navigation';

describe('arrowDirection', () => {
  it('moves with the arrows of its axis only', () => {
    expect(arrowDirection('ArrowDown', { axis: 'vertical' })).toBe(1);
    expect(arrowDirection('ArrowUp', { axis: 'vertical' })).toBe(-1);
    expect(arrowDirection('ArrowRight', { axis: 'vertical' })).toBeNull();
    expect(arrowDirection('ArrowRight', { axis: 'horizontal' })).toBe(1);
    expect(arrowDirection('ArrowDown', { axis: 'horizontal' })).toBeNull();
  });

  it('takes all four arrows on both axes', () => {
    expect(
      ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].map((key) =>
        arrowDirection(key, { axis: 'both' }),
      ),
    ).toEqual([1, 1, -1, -1]);
  });

  it('swaps Left and Right right to left, never Up and Down', () => {
    expect(arrowDirection('ArrowRight', { axis: 'both', isRtl: true })).toBe(
      -1,
    );
    expect(
      arrowDirection('ArrowLeft', { axis: 'horizontal', isRtl: true }),
    ).toBe(1);
    expect(arrowDirection('ArrowDown', { axis: 'both', isRtl: true })).toBe(1);
  });

  it('ignores other keys', () => {
    expect(arrowDirection('Home', { axis: 'both' })).toBeNull();
  });
});
