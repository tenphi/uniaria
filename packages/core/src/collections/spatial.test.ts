import { describe, expect, it } from 'vitest';

import { arrowSpatialDirection, nearestInDirection } from './spatial';
import type { SpatialRect } from './spatial';

const box = (left: number, top: number, size = 10): SpatialRect => ({
  left,
  top,
  right: left + size,
  bottom: top + size,
});

describe('nearestInDirection', () => {
  // Wrapped rows of different widths:
  //   a  b  c
  //   d    e
  const boxes = [
    { key: 'a', rect: box(0, 0) },
    { key: 'b', rect: box(20, 0) },
    { key: 'c', rect: box(40, 0) },
    { key: 'd', rect: box(0, 20) },
    { key: 'e', rect: box(28, 20) },
  ];
  const from = (key: string) => boxes.find((each) => each.key === key)!.rect;
  const others = (key: string) => boxes.filter((each) => each.key !== key);

  it('finds the nearest box ahead', () => {
    expect(nearestInDirection(from('a'), others('a'), 'right')).toBe('b');
    expect(nearestInDirection(from('a'), others('a'), 'down')).toBe('d');
    expect(nearestInDirection(from('e'), others('e'), 'left')).toBe('d');
    expect(nearestInDirection(from('d'), others('d'), 'up')).toBe('a');
  });

  it('prefers a box inside the cone ahead to a closer one aside', () => {
    // From `e`, `b` and `c` are both up in the cone; `b` is less aside.
    expect(nearestInDirection(from('e'), others('e'), 'up')).toBe('b');
    // Straight right from `b` is `c`, though `e` is near.
    expect(nearestInDirection(from('b'), others('b'), 'right')).toBe('c');
  });

  it('finds nothing when no box lies that way', () => {
    expect(nearestInDirection(from('a'), others('a'), 'up')).toBeUndefined();
    expect(nearestInDirection(from('c'), others('c'), 'right')).toBeUndefined();
    expect(nearestInDirection(box(0, 0), [], 'down')).toBeUndefined();
  });

  it('reads arrow keys as directions on screen', () => {
    expect(arrowSpatialDirection('ArrowUp')).toBe('up');
    expect(arrowSpatialDirection('ArrowDown')).toBe('down');
    expect(arrowSpatialDirection('ArrowLeft')).toBe('left');
    expect(arrowSpatialDirection('ArrowRight')).toBe('right');
    expect(arrowSpatialDirection('Home')).toBeNull();
  });
});
