/**
 * One element moved by springs that can be interrupted (motion spec,
 * Step 2): a sheet follows the finger, is let go at a speed, and is caught
 * again halfway.
 *
 * - **Where it is** comes from the spring's own math at the time its
 *   animation shows, never from the computed style: interrupting forces no
 *   style or layout, and what follows starts exactly where the last frame
 *   was, at the speed it had.
 * - **The browser plays it.** Each property gets a keyframe animation with
 *   the few moments a spring needs (`curve.ts`), off the main thread for
 *   `translate`, `scale`, `rotate` and `opacity`. Presence finds it through
 *   `getAnimations()`, so an overlay that closes waits for it. `x` and `y`
 *   are one property to CSS: setting one plays both again, the other from
 *   where it is.
 * - **A CSS variable** isn't registered, so the browser jumps from one
 *   keyframe to the next: it gets one for every frame of a 120 Hz screen.
 * - **The end value is the element's inline style from the start,** under
 *   the animation, so nothing is left to do when it ends, or when the page
 *   was hidden and it never drew a frame.
 * - **Reduced motion,** and a DOM without the Web Animations API, land at
 *   once.
 */

import { warn } from '#dev';

import { prefersReducedMotion } from '../dom/motion';
import { momentsOf, TOLERANCE, travel } from './curve';
import type { SpringOptions, Travel } from './curve';

/** What a spring can move an element by. */
export type SpringValueName =
  'x' | 'y' | 'scale' | 'rotate' | 'opacity' | `--${string}`;

/**
 * Values by name: `x` and `y` in px, `scale`, `rotate` in degrees,
 * `opacity`, and any CSS variable, written as a plain number
 * (`calc(var(--panel-height) * 1px)`).
 */
export type SpringValues = Readonly<Partial<Record<SpringValueName, number>>>;

export interface SpringMotionOptions {
  /**
   * The speed each value starts with, in its unit per ms, as
   * `createVelocityTracker` reads a release. Without it, a value goes on at
   * the speed it has.
   */
  readonly velocity?: SpringValues;
  /** How long to wait before moving, in ms. Defaults to 0. */
  readonly delay?: number;
}

export interface ElementSpring {
  /** Puts values there at once, as while a finger holds the element. */
  set(values: SpringValues): void;
  /** Springs values to where they should be, from where they are now. */
  to(values: SpringValues, options?: SpringMotionOptions): void;
  /** Where a value is now, also on its way. */
  value(name: SpringValueName): number;
  /** How fast a value moves now, in its unit per ms. */
  velocity(name: SpringValueName): number;
  /**
   * Resolves once nothing moves: the springs came to rest, or were stopped.
   * A spring sent elsewhere meanwhile is waited for too.
   */
  readonly settled: Promise<void>;
  /** Stops where it is now, and keeps the element there. */
  stop(): void;
  /**
   * Stops, and takes away every inline style it wrote: the element is where
   * its CSS puts it.
   */
  cancel(): void;
}

/** An element with inline styles: HTML or SVG. */
export type SpringElement = Element & ElementCSSInlineStyle;

/** A frame of a 120 Hz screen, in ms: how often a CSS variable changes. */
const FRAME = 1000 / 120;

/** One value on its way, or at rest on its target. */
interface Track {
  target: number;
  travel: Travel | null;
  /**
   * How far into its spring the running animation starts. Below 0 it waits
   * first.
   */
  offset: number;
}

/** A CSS property, with the animation that plays it. */
interface Property {
  readonly animation: Animation | null;
  /** What the element had inline before. */
  readonly before: string;
}

const propertyOf = (name: SpringValueName) =>
  name === 'x' || name === 'y' ? 'translate' : name;
const namesOf = (property: string) =>
  (property === 'translate' ? ['x', 'y'] : [property]) as SpringValueName[];

const RESTS_AT_ONE: ReadonlySet<string> = new Set(['scale', 'opacity']);

/** Every frame of `duration`, both ends kept. */
const framesOf = (duration: number) => {
  const count = Math.ceil(duration / FRAME);
  return Array.from({ length: count + 1 }, (_, i) => (duration * i) / count);
};

/** Where a value is `time` ms into the animation that plays it. */
function valueAt({ target, travel, offset }: Track, time: number): number {
  const at = Math.max(0, offset + time);
  return travel && at < travel.end ? target + travel.position(at) : target;
}

/** How fast a value moves `time` ms into the animation that plays it. */
function speedAt({ travel, offset }: Track, time: number): number {
  const at = offset + time;
  return travel && at >= 0 && at < travel.end ? travel.velocity(at) : 0;
}

/**
 * Springs for one element. Pass a function when the element comes later, or
 * is replaced: it is read at each call.
 */
export function createSpring(
  element: SpringElement | (() => SpringElement | null),
  options: SpringOptions,
): ElementSpring {
  const read = typeof element === 'function' ? element : () => element;
  const tracks = new Map<SpringValueName, Track>();
  const properties = new Map<string, Property>();
  let current: SpringElement | null = null;
  let settled = Promise.resolve();
  let settle: (() => void) | null = null;

  const trackOf = (name: SpringValueName): Track => {
    let track = tracks.get(name);
    if (!track) {
      const target = RESTS_AT_ONE.has(name) ? 1 : 0;
      tracks.set(name, (track = { target, travel: null, offset: 0 }));
    }
    return track;
  };

  /** How long the animation of a property has shown, in ms. */
  const elapsed = (property: string) =>
    Number(properties.get(property)?.animation?.currentTime ?? 0);

  const cssOf = (property: string, time: number) => {
    const value = (name: SpringValueName) => valueAt(trackOf(name), time);
    return property === 'translate'
      ? `${value('x')}px ${value('y')}px`
      : value(property as SpringValueName) +
          (property === 'rotate' ? 'deg' : '');
  };

  const settleIfStill = () => {
    if ([...properties.values()].some(({ animation }) => animation)) return;
    settle?.();
    settle = null;
  };

  /** Ends a property's animation; its springs go on from this moment. */
  const pause = (property: string, target: SpringElement) => {
    const time = elapsed(property);
    const { animation, before } = properties.get(property) ?? {
      animation: null,
      before: target.style.getPropertyValue(property),
    };
    for (const track of namesOf(property).map(trackOf)) {
      track.offset += time;
      if (track.travel && track.offset >= track.travel.end) track.travel = null;
    }
    animation?.cancel();
    properties.set(property, { animation: null, before });
  };

  /** Writes where a property ends, and plays it there if it moves. */
  const play = (property: string, target: SpringElement) => {
    const moving = namesOf(property)
      .map(trackOf)
      .filter(({ travel }) => travel);
    const duration = Math.max(
      0,
      ...moving.map(({ travel, offset }) => travel!.end - offset),
    );
    const isStill =
      duration === 0 ||
      typeof target.animate !== 'function' ||
      prefersReducedMotion(target);
    if (isStill) for (const track of moving) track.travel = null;
    target.style.setProperty(property, cssOf(property, duration));
    if (isStill) return;
    const moments = property.startsWith('--')
      ? framesOf(duration)
      : momentsOf(
          duration,
          moving.map((track) => ({
            at: (time) => valueAt(track, time),
            tolerance: track.travel!.amplitude * TOLERANCE,
          })),
        );
    const animation = target.animate(
      moments.map((time) => ({
        offset: time / duration,
        [property]: cssOf(property, time),
      })),
      duration,
    );
    const { before } = properties.get(property)!;
    properties.set(property, { animation, before });
    animation.onfinish = () => {
      if (properties.get(property)?.animation !== animation) return;
      pause(property, target);
      settleIfStill();
    };
  };

  /** Leaves the element: its animations go, its inline styles stay. */
  const leave = () => {
    for (const { animation } of properties.values()) animation?.cancel();
    tracks.clear();
    properties.clear();
  };

  /** Runs `change` for each value, then plays the properties it changed. */
  const move = (
    values: SpringValues,
    change: (track: Track, value: number, name: SpringValueName) => void,
  ) => {
    const target = read();
    if (target !== current) {
      leave();
      current = target;
    }
    if (!target) {
      warn(
        'A spring has no element to move yet. Call set() and to() once it is on the page: from an event or an effect.',
      );
      return;
    }
    const entries = Object.entries(values).filter(
      (entry): entry is [SpringValueName, number] => entry[1] !== undefined,
    );
    for (const [name, value] of entries) {
      if (!Number.isFinite(value)) {
        throw new RangeError(`A spring can't move ${name} to ${value}.`);
      }
    }
    const changed = new Set(entries.map(([name]) => propertyOf(name)));
    for (const property of changed) pause(property, target);
    for (const [name, value] of entries) change(trackOf(name), value, name);
    for (const property of changed) play(property, target);
  };

  return {
    set(values) {
      try {
        move(values, (track, value) => {
          track.target = value;
          track.travel = null;
        });
      } finally {
        settleIfStill();
      }
    },
    to(values, { velocity = {}, delay = 0 } = {}) {
      if (!settle) settled = new Promise((resolve) => (settle = resolve));
      try {
        move(values, (track, value, name) => {
          const from = valueAt(track, 0);
          const speed = velocity[name] ?? speedAt(track, 0);
          track.travel = travel(options, from - value, speed);
          track.target = value;
          track.offset = -delay;
        });
      } finally {
        // Nothing may move: no element, reduced motion, or already there.
        settleIfStill();
      }
    },
    value: (name) => valueAt(trackOf(name), elapsed(propertyOf(name))),
    velocity: (name) => speedAt(trackOf(name), elapsed(propertyOf(name))),
    get settled() {
      return settled;
    },
    stop() {
      if (!current) return;
      for (const property of properties.keys()) {
        pause(property, current);
        for (const track of namesOf(property).map(trackOf)) {
          track.target = valueAt(track, 0);
          track.travel = null;
        }
        play(property, current);
      }
      settleIfStill();
    },
    cancel() {
      const written = [...properties];
      leave();
      for (const [property, { before }] of written) {
        current!.style.setProperty(property, before);
      }
      current = null;
      settleIfStill();
    },
  };
}
