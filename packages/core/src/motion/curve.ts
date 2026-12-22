/**
 * What the motion entry's three functions share (motion spec): when a spring
 * is as good as at rest, and which moments of it to keep so that straight
 * lines between them follow it.
 *
 * - **Everything is relative** to how far the spring has to go: 400 px and a
 *   scale of 0.1 get the same curve and take the same time.
 * - **At rest** is read from the spring's energy, its distance and its speed
 *   together. It only ever falls, so a bouncing spring that passes its
 *   target isn't taken for one that stopped, and the moment is found by
 *   halving instead of walking the curve.
 *
 * DOM-free, so `springEasing()` runs at build time as well.
 */

import { solveSpring } from '../gesture/gesture';
import type { Spring } from '../gesture/gesture';

/** How a spring moves, as SwiftUI and `solveSpring` have it. */
export interface SpringOptions {
  /** How long one swing takes, in seconds. */
  readonly response: number;
  /**
   * 1 settles without overshooting, less bounces, more creeps. Above 0: a
   * spring with no damping never stops.
   */
  readonly dampingRatio: number;
}

/** What is left of the energy's amplitude when a spring counts as at rest. */
const REST = 1 / 1000;

/** Half a pixel over 400: how far a line may stand off the spring. */
export const TOLERANCE = 1 / 800;

/** How close together the moments are that a curve picks from, in ms. */
const STEP = 4;

/** A spring on its way, with the moment it is at rest. */
export interface Travel extends Spring {
  /** How far it swings at most: its distance and its speed in one. */
  readonly amplitude: number;
  /** When it is at rest, in ms after it started. */
  readonly end: number;
}

/**
 * A spring `displacement` from its target, moving at `velocity` per ms, or
 * `null` when it is there and still.
 */
export function travel(
  { response, dampingRatio }: SpringOptions,
  displacement: number,
  velocity: number,
): Travel | null {
  if (!(dampingRatio > 0)) {
    throw new RangeError(
      `A spring takes a damping ratio above 0, or it never settles, not ${dampingRatio}.`,
    );
  }
  const spring = solveSpring(response, dampingRatio, displacement, velocity);
  // Speed in the unit of distance: the angular frequency, per ms.
  const omega = (2 * Math.PI) / (response * 1000);
  const amplitudeAt = (time: number) =>
    Math.hypot(spring.position(time), spring.velocity(time) / omega);
  const amplitude = amplitudeAt(0);
  if (amplitude === 0) return null;
  let end = response * 1000;
  while (amplitudeAt(end) > amplitude * REST) end *= 2;
  let start = 0;
  while (end - start > 0.5) {
    const middle = (start + end) / 2;
    if (amplitudeAt(middle) > amplitude * REST) start = middle;
    else end = middle;
  }
  return { ...spring, amplitude, end: Math.ceil(end) };
}

/** A value over time, and how far a line may stand off it. */
export interface Curve {
  at(time: number): number;
  readonly tolerance: number;
}

/**
 * The fewest moments from 0 to `duration`, both kept, between which straight
 * lines follow every curve. Each line goes on until the next moment would
 * need one that misses a moment it already passed.
 */
export function momentsOf(
  duration: number,
  curves: readonly Curve[],
): number[] {
  const count = Math.ceil(duration / STEP);
  const moments = [0];
  let from = 0;
  let last = 0;
  // The slopes a line from the last kept moment may still have.
  let slopes = curves.map(() => ({ low: -Infinity, high: Infinity }));
  const slopeTo = ({ at }: Curve, time: number, offset = 0) =>
    (at(time) + offset - at(from)) / (time - from);
  for (let step = 1; step <= count; step++) {
    const time = (duration * step) / count;
    const isStraight = curves.every((curve, index) => {
      const slope = slopeTo(curve, time);
      return slope >= slopes[index]!.low && slope <= slopes[index]!.high;
    });
    if (!isStraight) {
      moments.push(last);
      from = last;
      slopes = curves.map(() => ({ low: -Infinity, high: Infinity }));
    }
    slopes = curves.map((curve, index) => ({
      low: Math.max(slopes[index]!.low, slopeTo(curve, time, -curve.tolerance)),
      high: Math.min(
        slopes[index]!.high,
        slopeTo(curve, time, curve.tolerance),
      ),
    }));
    last = time;
  }
  moments.push(duration);
  return moments;
}
