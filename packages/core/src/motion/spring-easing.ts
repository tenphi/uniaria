/**
 * A spring as a CSS curve (motion spec, Step 1): `linear()` with as few
 * points as follow the spring within half a pixel over 400, and the time it
 * takes. CSS plays it with no script on the page, for a transition whose two
 * ends are known. What is caught and turned around on its way needs
 * `createSpring()`, since a transition starts again from standstill.
 */

import { momentsOf, TOLERANCE, travel } from './curve';
import type { SpringOptions } from './curve';

export interface SpringEasingOptions extends SpringOptions {
  /**
   * The speed it starts with, in distances per ms: a release at 1 px/ms with
   * 200 px to go is 0.005. Defaults to 0.
   */
  readonly velocity?: number;
}

export interface SpringEasing {
  /** A `linear()` easing, for CSS or a keyframe effect. */
  readonly easing: string;
  /** How long it takes, in ms. */
  readonly duration: number;
}

/** Rounds away what a curve can't show; `+` drops the zeros it leaves. */
const round = (value: number, digits: number) => String(+value.toFixed(digits));

/** A spring as a CSS easing and its duration. */
export function springEasing(options: SpringEasingOptions): SpringEasing {
  const spring = travel(options, -1, options.velocity ?? 0)!;
  const duration = spring.end;
  const at = (time: number) =>
    time === duration ? 1 : 1 + spring.position(time);
  const points = momentsOf(duration, [{ at, tolerance: TOLERANCE }]).map(
    (time) => {
      const value = round(at(time), 4);
      return time === 0 || time === duration
        ? value
        : `${value} ${round((time / duration) * 100, 2)}%`;
    },
  );
  return { easing: `linear(${points.join(', ')})`, duration };
}
