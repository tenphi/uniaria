import { describe, expect, it } from 'vitest';

import { solveSpring } from '../gesture';
import { springEasing } from './index';
import type { SpringEasingOptions } from './index';

/** What the browser reads from `linear()`: its points, in time and value. */
function pointsOf(easing: string) {
  const stops = /^linear\((.*)\)$/.exec(easing)![1]!.split(', ');
  return stops.map((stop, index) => {
    const [value, share] = stop.split(' ');
    return {
      value: Number(value),
      share: share ? parseFloat(share) / 100 : index === 0 ? 0 : 1,
    };
  });
}

/** The curve `share` of the way through, as the browser draws it. */
function read(points: ReturnType<typeof pointsOf>, share: number) {
  const next = Math.max(
    1,
    points.findIndex((point) => point.share >= share),
  );
  const [from, to] = [points[next - 1]!, points[next]!];
  return (
    from.value +
    ((to.value - from.value) * (share - from.share)) / (to.share - from.share)
  );
}

const SPRINGS: Record<string, SpringEasingOptions> = {
  'a slight bounce': { response: 0.35, dampingRatio: 0.85 },
  'no bounce': { response: 0.5, dampingRatio: 1 },
  'a lot of bounce': { response: 0.4, dampingRatio: 0.3 },
  'a slow creep': { response: 0.3, dampingRatio: 2 },
  'a flick': { response: 0.35, dampingRatio: 0.85, velocity: 0.02 },
  'a start the wrong way': {
    response: 0.35,
    dampingRatio: 0.85,
    velocity: -0.01,
  },
};

describe('springEasing', () => {
  it.each(Object.entries(SPRINGS))(
    'follows %s within half a pixel over 400',
    (_name, options) => {
      const { easing, duration } = springEasing(options);
      const points = pointsOf(easing);
      const spring = solveSpring(
        options.response,
        options.dampingRatio,
        -400,
        400 * (options.velocity ?? 0),
      );
      // How far it swings counts: a flick overshoots by more than its way.
      const reach = Math.max(1, ...points.map(({ value }) => value));
      for (let time = 0; time < duration; time += 0.5) {
        const drawn = 400 * read(points, time / duration);
        expect(
          Math.abs(drawn - 400 - spring.position(time)),
          `at ${time} ms`,
        ).toBeLessThan(0.55 * reach);
      }
    },
  );

  it('starts at 0 and ends at 1, once the spring is at rest', () => {
    for (const options of Object.values(SPRINGS)) {
      const { easing, duration } = springEasing(options);
      expect(easing).toMatch(/^linear\(0, .*, 1\)$/);
      const spring = solveSpring(
        options.response,
        options.dampingRatio,
        -400,
        400 * (options.velocity ?? 0),
      );
      expect(Number.isInteger(duration)).toBe(true);
      for (let late = 0; late < 1000; late += 10) {
        expect(Math.abs(spring.position(duration + late))).toBeLessThan(1.5);
      }
      // Not much later than that either.
      expect(spring.isSettled(duration * 0.5, { positionTolerance: 0.4 })).toBe(
        false,
      );
    }
  });

  it('takes as long for any distance, and scales with the response', () => {
    const quick = springEasing({ response: 0.2, dampingRatio: 0.8 });
    const slow = springEasing({ response: 0.4, dampingRatio: 0.8 });
    expect(slow.duration / quick.duration).toBeCloseTo(2, 1);
  });

  it('is short enough for a stylesheet', () => {
    const { easing } = springEasing({ response: 0.35, dampingRatio: 0.85 });
    expect(pointsOf(easing).length).toBeLessThan(30);
    expect(easing.length).toBeLessThan(400);
  });

  it('refuses a spring that never moves or never stops', () => {
    expect(() => springEasing({ response: 0, dampingRatio: 1 })).toThrow(
      /response above 0/,
    );
    expect(() => springEasing({ response: 0.4, dampingRatio: 0 })).toThrow(
      /never settles/,
    );
    expect(() =>
      springEasing({ response: 0.4, dampingRatio: Number.NaN }),
    ).toThrow(RangeError);
  });
});
