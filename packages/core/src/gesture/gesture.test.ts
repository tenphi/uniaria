import { describe, expect, it } from 'vitest';

import {
  createVelocityTracker,
  projectDistance,
  rubberBand,
  sectorOf,
  solveSpring,
} from './gesture';

/**
 * Samples a pointer at `rate` Hz for `duration` ms along `path(t)`, and
 * returns the last sample's time. 125 Hz keeps the times whole.
 */
function sample(
  tracker: ReturnType<typeof createVelocityTracker>,
  path: (t: number) => number,
  { from = 0, duration = 100, rate = 125 } = {},
): number {
  const step = 1000 / rate;
  let t = from;
  for (; t <= from + duration + 1e-9; t += step) tracker.add(t, path(t));
  return t - step;
}

describe('createVelocityTracker', () => {
  it('reads a steady speed, in px/ms, signed as the position moves', () => {
    const tracker = createVelocityTracker();
    const end = sample(tracker, (t) => 2 * t);
    expect(tracker.velocity(end)).toBeCloseTo(2, 6);
    tracker.reset();
    const back = sample(tracker, (t) => 500 - 0.5 * t);
    expect(tracker.velocity(back)).toBeCloseTo(-0.5, 6);
  });

  it('follows a flick at the end of a slow drag, from the last 70 ms only', () => {
    const tracker = createVelocityTracker();
    // 400 ms at 0.1 px/ms, then 50 ms at 2 px/ms.
    const slow = sample(tracker, (t) => 0.1 * t, { duration: 400 });
    const end = sample(tracker, (t) => 0.1 * slow + 2 * (t - slow), {
      from: slow + 8,
      duration: 50,
    });
    expect(tracker.velocity(end)).toBeGreaterThan(1.8);
  });

  it('reads 0 once the pointer held still before letting go', () => {
    const tracker = createVelocityTracker();
    const end = sample(tracker, (t) => 3 * t);
    expect(tracker.velocity(end + 40)).toBeGreaterThan(2.9);
    expect(tracker.velocity(end + 41)).toBe(0);
    const still = createVelocityTracker({ staleAfter: 100 });
    sample(still, (t) => 3 * t);
    expect(still.velocity(end + 80)).toBeGreaterThan(2.9);
  });

  it('reads 0 from fewer than two samples, and a line from two or three', () => {
    const tracker = createVelocityTracker();
    expect(tracker.velocity(0)).toBe(0);
    tracker.add(0, 10);
    expect(tracker.velocity(0)).toBe(0);
    tracker.add(10, 30);
    expect(tracker.velocity(10)).toBeCloseTo(2, 9);
    tracker.add(20, 40);
    expect(tracker.velocity(20)).toBeCloseTo(1.5, 9);
  });

  it('caps the speed at maxSpeed either way', () => {
    const tracker = createVelocityTracker();
    const end = sample(tracker, (t) => 50 * t);
    expect(tracker.velocity(end)).toBe(8);
    const capped = createVelocityTracker({ maxSpeed: 3 });
    const back = sample(capped, (t) => -50 * t);
    expect(capped.velocity(back)).toBe(-3);
  });

  it('ignores a sample no later than the last one, and one that is not a number', () => {
    const tracker = createVelocityTracker();
    tracker.add(0, 0);
    tracker.add(10, 10);
    tracker.add(10, 500);
    tracker.add(5, 500);
    tracker.add(Number.NaN, 500);
    tracker.add(15, Number.POSITIVE_INFINITY);
    expect(tracker.velocity(10)).toBeCloseTo(1, 9);
  });

  it('keeps only `capacity` samples, the newest', () => {
    const tracker = createVelocityTracker({ capacity: 4, horizon: 1000 });
    // Fast first, then four slow samples: only those count.
    for (let t = 0; t <= 50; t += 10) tracker.add(t, 10 * t);
    for (let t = 60; t <= 90; t += 10) tracker.add(t, 500 + 0.5 * (t - 50));
    expect(tracker.velocity(90)).toBeCloseTo(0.5, 6);
  });
});

describe('projectDistance', () => {
  it('carries a speed as far as a fixed deceleration per millisecond allows', () => {
    expect(projectDistance(1, 0.998)).toBeCloseTo(499, 6);
    expect(projectDistance(1, 0.99)).toBeCloseTo(99, 6);
    expect(projectDistance(-2, 0.99)).toBeCloseTo(-198, 6);
    expect(projectDistance(0, 0.99)).toBe(0);
  });

  it('throws for a rate outside 0 to 1', () => {
    for (const rate of [0, 1, 1.5, -0.5, Number.NaN]) {
      expect(() => projectDistance(1, rate)).toThrow(RangeError);
    }
  });
});

describe('solveSpring', () => {
  it('starts where it was put, at the speed it was given, and comes to rest', () => {
    for (const ratio of [0.3, 1, 2]) {
      const spring = solveSpring(0.4, ratio, 120, -1.5);
      expect(spring.position(0)).toBeCloseTo(120, 9);
      expect(spring.velocity(0)).toBeCloseTo(-1.5, 9);
      expect(Math.abs(spring.position(5000))).toBeLessThan(0.01);
      expect(spring.isSettled(0)).toBe(false);
      expect(spring.isSettled(5000)).toBe(true);
    }
  });

  it('has a velocity that is the derivative of its position', () => {
    for (const ratio of [0.5, 1, 1.5]) {
      const spring = solveSpring(0.3, ratio, 80, 2);
      for (const t of [10, 100, 250]) {
        const slope =
          (spring.position(t + 0.001) - spring.position(t - 0.001)) / 0.002;
        expect(spring.velocity(t)).toBeCloseTo(slope, 4);
      }
    }
  });

  it('overshoots only below a damping ratio of 1', () => {
    const crosses = (ratio: number) => {
      const spring = solveSpring(0.4, ratio, 100, 0);
      for (let t = 0; t < 3000; t += 1)
        if (spring.position(t) < -0.01) return true;
      return false;
    };
    expect(crosses(0.5)).toBe(true);
    expect(crosses(1)).toBe(false);
    expect(crosses(1.5)).toBe(false);
  });

  it('takes one swing per response without damping', () => {
    const spring = solveSpring(0.5, 0, 10, 0);
    expect(spring.position(500)).toBeCloseTo(10, 6);
    expect(spring.position(250)).toBeCloseTo(-10, 6);
  });

  it('is settled only when near the target and slow, with its own tolerances', () => {
    const spring = solveSpring(0.4, 0.2, 100, 0);
    // A bouncing spring crosses the target fast: near, but not settled.
    let crossing = 0;
    while (spring.position(crossing) > 0) crossing += 1;
    expect(Math.abs(spring.position(crossing))).toBeLessThan(5);
    expect(spring.isSettled(crossing, { positionTolerance: 5 })).toBe(false);
    const settled = solveSpring(0.4, 1, 0.4, 0.01);
    expect(settled.isSettled(0)).toBe(true);
    expect(settled.isSettled(0, { positionTolerance: 0.1 })).toBe(false);
    expect(settled.isSettled(0, { velocityTolerance: 0.001 })).toBe(false);
  });

  it('throws for a response of 0 or less, or a negative damping ratio', () => {
    expect(() => solveSpring(0, 1, 10, 0)).toThrow(RangeError);
    expect(() => solveSpring(-1, 1, 10, 0)).toThrow(RangeError);
    expect(() => solveSpring(0.4, -0.1, 10, 0)).toThrow(RangeError);
    expect(() => solveSpring(Number.NaN, 1, 10, 0)).toThrow(RangeError);
  });
});

describe('rubberBand', () => {
  it('stretches less the farther it goes, approaching the dimension', () => {
    expect(rubberBand(0, 100)).toBe(0);
    expect(rubberBand(-20, 100)).toBe(0);
    const near = rubberBand(10, 100);
    const far = rubberBand(1000, 100);
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(10);
    expect(far).toBeLessThan(100);
    expect(rubberBand(1e9, 100)).toBeCloseTo(100, 3);
    // iOS: (1 − 1 / (x·0.55 / d + 1))·d
    expect(rubberBand(100, 100)).toBeCloseTo(100 * (1 - 1 / 1.55), 9);
  });

  it('is looser with a larger dimension and stiffer with a smaller coefficient', () => {
    expect(rubberBand(50, 400)).toBeGreaterThan(rubberBand(50, 40));
    expect(rubberBand(50, 100, 0.2)).toBeLessThan(rubberBand(50, 100));
  });

  it('shows nothing for a dimension of 0 or less', () => {
    expect(rubberBand(50, 0)).toBe(0);
    expect(rubberBand(50, -10)).toBe(0);
  });
});

describe('sectorOf', () => {
  it('numbers the wedges clockwise from the top, each centered on its direction', () => {
    expect(sectorOf(0, -30, 4)).toBe(0);
    expect(sectorOf(30, -2, 4)).toBe(1);
    expect(sectorOf(0, 30, 4)).toBe(2);
    expect(sectorOf(-30, 0, 4)).toBe(3);
    // Just left of the top is still the top wedge.
    expect(sectorOf(-10, -30, 4)).toBe(0);
    expect(sectorOf(21, -21, 8)).toBe(1);
  });

  it('points nowhere inside the dead zone', () => {
    expect(sectorOf(3, 4, 8)).toBe(-1);
    expect(sectorOf(0, -17.9, 4)).toBe(-1);
    expect(sectorOf(0, -18, 4)).toBe(0);
    expect(sectorOf(0, -20, 4, { deadZone: 24 })).toBe(-1);
    expect(sectorOf(0, -2, 4, { deadZone: 0 })).toBe(0);
  });

  it('turns the wedges by `start`', () => {
    // Six wedges turned by half a wedge: up is now between 5 and 0.
    expect(sectorOf(1, -30, 6, { start: 1 / 12 })).toBe(0);
    expect(sectorOf(-1, -30, 6, { start: 1 / 12 })).toBe(5);
    expect(sectorOf(30, 0, 2, { start: 1 / 4 })).toBe(0);
    expect(sectorOf(-30, 0, 2, { start: 1 / 4 })).toBe(1);
  });

  it('turns the wedges by whole turns and more, either way', () => {
    // A start of 1.75 is a start of 0.75, and -1.25 is 0.75 too.
    for (const start of [0.75, 1.75, 2.75, -0.25, -1.25]) {
      expect(sectorOf(0, -30, 4, { start })).toBe(1);
      expect(sectorOf(30, 0, 4, { start })).toBe(2);
      expect(sectorOf(0, 30, 4, { start })).toBe(3);
      expect(sectorOf(-30, 0, 4, { start })).toBe(0);
      expect(sectorOf(-21, 21, 8, { start })).toBe(7);
    }
  });

  it('points nowhere with fewer than one wedge', () => {
    expect(sectorOf(0, -30, 0)).toBe(-1);
    expect(sectorOf(0, -30, Number.NaN)).toBe(-1);
    expect(sectorOf(0, -30, 1)).toBe(0);
  });
});
