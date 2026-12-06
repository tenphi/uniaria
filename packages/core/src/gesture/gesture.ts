/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/motion/velocity.ts, projection.ts,
 * spring.ts, rubber-band.ts and sector.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Gesture math (issue #123): UI SDK's `/gesture` functions, which turn
 * pointer movement into motion that feels physical, a sheet flicked open, a
 * list pulled to refresh, a stroke that picks a wedge of a radial menu. Each
 * takes numbers and returns numbers, with no DOM and no state beyond the
 * velocity tracker's samples, so the consumer calls them from their own
 * pointer handlers (`createDrag`) and animation frames.
 *
 * - **Speed.** `createVelocityTracker` fits the last 70 ms of samples with
 *   least squares, a quadratic from four samples (Android's and Flutter's
 *   default) and a line below that, and reads 0 once the newest sample is
 *   40 ms old, so holding still before letting go is never a flick.
 * - **Throws.** `projectDistance` is how far a speed carries at a fixed
 *   deceleration per millisecond, as a scroll view slows.
 * - **Springs.** `solveSpring` is the analytic damped spring, set as SwiftUI
 *   sets it: a response in seconds and a damping ratio.
 * - **Resistance.** `rubberBand` is the iOS scroll view's stretch past an
 *   edge, which approaches its dimension and never reaches it.
 * - **Direction.** `sectorOf` turns a stroke into one of a few equal wedges,
 *   clockwise from the top; screen directions, so a right-to-left page gets
 *   the same wedges.
 *
 * Beyond UI SDK: a spring's `isSettled(time)` checks position and speed
 * together, the stop condition UI SDK's docs write by hand, and invalid
 * arguments throw instead of returning `NaN` or `Infinity`. React Aria and
 * Cube UI Kit have no gesture math to compare with.
 */

/** Options of {@link createVelocityTracker}. */
export interface VelocityTrackerOptions {
  /** How far back samples count, in ms before the newest. Defaults to 70. */
  readonly horizon?: number;
  /**
   * How old the newest sample may be, in ms, before the pointer counts as
   * stopped and the speed reads 0. Defaults to 40.
   */
  readonly staleAfter?: number;
  /** The fastest speed it reads, in px/ms either way. Defaults to 8. */
  readonly maxSpeed?: number;
  /** How many samples it keeps. Defaults to 20, the horizon at 240 Hz. */
  readonly capacity?: number;
}

/** The release speed along one axis. */
export interface VelocityTracker {
  /**
   * Adds a sample: the position along the axis at `time` ms, like a move
   * event's `timeStamp` and `clientX`. A sample no later than the last one,
   * or one that isn't a finite number, is ignored.
   */
  add(time: number, position: number): void;
  /**
   * The speed at `time` ms, in px/ms, positive while the position grew, or
   * 0 when the newest sample is older than `staleAfter` or there are fewer
   * than two.
   */
  velocity(time: number): number;
  /** Forgets every sample, so the next gesture starts fresh. */
  reset(): void;
}

/**
 * A tracker of how fast the pointer moves along one axis, for the speed it
 * lets go at: `add()` on every move, `velocity()` on release. Track x and y
 * with one tracker each, and `reset()` it as each gesture starts.
 */
export function createVelocityTracker(
  options: VelocityTrackerOptions = {},
): VelocityTracker {
  const horizon = options.horizon ?? 70;
  const staleAfter = options.staleAfter ?? 40;
  const maxSpeed = options.maxSpeed ?? 8;
  const capacity = Math.max(2, Math.floor(options.capacity ?? 20));
  // A fixed ring, so a move allocates nothing.
  const times = new Float64Array(capacity);
  const positions = new Float64Array(capacity);
  let count = 0;
  let newest = -1;
  return {
    add(time, position) {
      if (!Number.isFinite(time) || !Number.isFinite(position)) return;
      if (count > 0 && time <= times[newest]!) return;
      newest = (newest + 1) % capacity;
      times[newest] = time;
      positions[newest] = position;
      count = Math.min(count + 1, capacity);
    },
    velocity(time) {
      if (count < 2) return 0;
      const last = times[newest]!;
      if (time - last > staleAfter) return 0;
      // Times relative to the newest sample, so the fitted slope at 0 is the
      // linear coefficient.
      const window: { t: number; x: number }[] = [];
      for (let age = count - 1; age >= 0; age -= 1) {
        const index = (newest - age + capacity) % capacity;
        const t = times[index]! - last;
        if (-t <= horizon) window.push({ t, x: positions[index]! });
      }
      const speed = fitSlope(window);
      return Math.max(-maxSpeed, Math.min(maxSpeed, speed));
    },
    reset() {
      count = 0;
      newest = -1;
    },
  };
}

/**
 * The slope at t = 0 of a least-squares fit: a quadratic from four samples,
 * since three fit exactly and a hard deceleration between them (a coarse
 * mouse, a dropped frame) can flip the end slope's sign; a line below that.
 */
function fitSlope(samples: readonly { t: number; x: number }[]): number {
  if (samples.length < 2) return 0;
  if (samples.length < 4) return lineSlope(samples);
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let s4 = 0;
  let x0 = 0;
  let x1 = 0;
  let x2 = 0;
  for (const { t, x } of samples) {
    const t2 = t * t;
    s1 += t;
    s2 += t2;
    s3 += t2 * t;
    s4 += t2 * t2;
    x0 += x;
    x1 += x * t;
    x2 += x * t2;
  }
  const s0 = samples.length;
  // Cramer's rule for b in x = a + b·t + c·t².
  const determinant =
    s0 * (s2 * s4 - s3 * s3) -
    s1 * (s1 * s4 - s3 * s2) +
    s2 * (s1 * s3 - s2 * s2);
  if (Math.abs(determinant) < 1e-9) return lineSlope(samples);
  const numerator =
    s0 * (x1 * s4 - s3 * x2) -
    x0 * (s1 * s4 - s3 * s2) +
    s2 * (s1 * x2 - x1 * s2);
  return numerator / determinant;
}

function lineSlope(samples: readonly { t: number; x: number }[]): number {
  let meanT = 0;
  let meanX = 0;
  for (const { t, x } of samples) {
    meanT += t / samples.length;
    meanX += x / samples.length;
  }
  let covariance = 0;
  let variance = 0;
  for (const { t, x } of samples) {
    covariance += (t - meanT) * (x - meanX);
    variance += (t - meanT) ** 2;
  }
  return variance > 0 ? covariance / variance : 0;
}

/**
 * How far something thrown at `velocity` travels before it stops, slowing
 * by `rate` each millisecond: what's left of the speed after one, between
 * 0 and 1. 0.998 glides like a scrolling page (a release at 1 px/ms
 * travels 499 px); 0.99 stops after 99 px. The distance is in the
 * velocity's unit, signed as it is.
 */
export function projectDistance(velocity: number, rate: number): number {
  if (!(rate > 0 && rate < 1)) {
    throw new RangeError(
      `projectDistance takes a rate between 0 and 1, the speed left after each millisecond, not ${rate}.`,
    );
  }
  // A speed that falls by `rate` per ms covers v·r/(1 − r) (WWDC18 803).
  return (velocity * rate) / (1 - rate);
}

/** Options of a spring's {@link Spring.isSettled}. */
export interface SpringSettledOptions {
  /** How close to the target counts as there, in the spring's unit. Defaults to 0.5. */
  readonly positionTolerance?: number;
  /** How slow counts as still, in its unit per ms. Defaults to 0.02. */
  readonly velocityTolerance?: number;
}

/** A damped spring, measured from its target. */
export interface Spring {
  /** The distance from the target `time` ms after it started. */
  position(time: number): number;
  /** The speed `time` ms after it started, in the distance's unit per ms. */
  velocity(time: number): number;
  /**
   * Whether, `time` ms after it started, the spring is close enough to
   * rest to stop the frames: near the target and slow. A bouncing spring
   * passes the target at speed, so both have to hold.
   */
  isSettled(time: number, options?: SpringSettledOptions): boolean;
}

/**
 * A damped spring `displacement` away from its target, already moving at
 * `velocity` per ms (pass a release's speed so the motion carries on from
 * the throw). `response` is how long one swing takes without damping, in
 * seconds; `dampingRatio` is 1 to settle without overshooting, less to
 * bounce, more to creep. Sampling it allocates nothing, so a frame loop can
 * call it every frame.
 */
export function solveSpring(
  response: number,
  dampingRatio: number,
  displacement: number,
  velocity: number,
): Spring {
  if (!(response > 0) || !(dampingRatio >= 0)) {
    throw new RangeError(
      `solveSpring takes a response above 0 seconds and a damping ratio of 0 or more, not ${response} and ${dampingRatio}.`,
    );
  }
  const motion = solve(
    (2 * Math.PI) / (response * 1000),
    dampingRatio,
    displacement,
    velocity,
  );
  return {
    ...motion,
    isSettled(time, options = {}) {
      return (
        Math.abs(motion.position(time)) <= (options.positionTolerance ?? 0.5) &&
        Math.abs(motion.velocity(time)) <= (options.velocityTolerance ?? 0.02)
      );
    },
  };
}

type Motion = Pick<Spring, 'position' | 'velocity'>;

/** Solves x'' = −ω²x − 2ζωx' from x0 and v0. */
function solve(omega: number, zeta: number, x0: number, v0: number): Motion {
  if (Math.abs(zeta - 1) < 1e-6) {
    const b = v0 + omega * x0;
    return {
      position: (t) => Math.exp(-omega * t) * (x0 + b * t),
      velocity: (t) => Math.exp(-omega * t) * (b - omega * (x0 + b * t)),
    };
  }
  if (zeta < 1) {
    const decay = zeta * omega;
    const damped = omega * Math.sqrt(1 - zeta * zeta);
    const b = (v0 + decay * x0) / damped;
    return {
      position: (t) =>
        Math.exp(-decay * t) *
        (x0 * Math.cos(damped * t) + b * Math.sin(damped * t)),
      velocity: (t) =>
        Math.exp(-decay * t) *
        ((b * damped - decay * x0) * Math.cos(damped * t) -
          (x0 * damped + decay * b) * Math.sin(damped * t)),
    };
  }
  const root = Math.sqrt(zeta * zeta - 1);
  const fast = -omega * (zeta + root);
  const slow = -omega * (zeta - root);
  const slowWeight = (v0 - fast * x0) / (slow - fast);
  const fastWeight = x0 - slowWeight;
  return {
    position: (t) =>
      slowWeight * Math.exp(slow * t) + fastWeight * Math.exp(fast * t),
    velocity: (t) =>
      slowWeight * slow * Math.exp(slow * t) +
      fastWeight * fast * Math.exp(fast * t),
  };
}

/**
 * How far a pull of `overshoot` past an edge shows, resisting more the
 * farther it goes, as iOS stretches a scroll view: it approaches
 * `dimension` and never reaches it. A larger `dimension` is a looser band.
 * `coefficient` sets how fast it stiffens, 0.55 by default. An overshoot of
 * 0 or less, or a dimension of 0 or less, shows as 0.
 */
export function rubberBand(
  overshoot: number,
  dimension: number,
  coefficient = 0.55,
): number {
  if (!(overshoot > 0) || !(dimension > 0)) return 0;
  // (1 − 1 / (x·c / d + 1))·d
  // (https://oleb.net/blog/2014/05/scrollview-inertia-bouncing-rubberbanding/)
  return (1 - 1 / ((overshoot * coefficient) / dimension + 1)) * dimension;
}

/** Options of {@link sectorOf}. */
export interface SectorOptions {
  /** How far, in px, a stroke has to go to point anywhere. Defaults to 18. */
  readonly deadZone?: number;
  /** Turns the wedges by this fraction of a turn, clockwise. Defaults to 0. */
  readonly start?: number;
}

/**
 * The wedge a stroke of `dx`, `dy` points into, from 0 to `count - 1`
 * clockwise from the top (with four: up, right, down, left), or -1 while it
 * is shorter than `deadZone`. Each wedge is centered on its direction.
 */
export function sectorOf(
  dx: number,
  dy: number,
  count: number,
  options: SectorOptions = {},
): number {
  const wedges = Math.floor(count);
  if (!(wedges >= 1) || !(Math.hypot(dx, dy) >= (options.deadZone ?? 18))) {
    return -1;
  }
  // atan2(dx, −dy) is the angle clockwise from up, as a share of a turn,
  // brought into [0, 1) whatever whole turns `start` adds.
  const angle = Math.atan2(dx, -dy) / (2 * Math.PI) - (options.start ?? 0);
  const turn = ((angle % 1) + 1) % 1;
  return Math.round(turn * wedges) % wedges;
}
