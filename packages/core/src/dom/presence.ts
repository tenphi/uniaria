/**
 * Presence: an overlay's enter and exit phases (Dialog spec, Resolved
 * questions 5). Opening shows the part at once and marks the first frames
 * as entering, so CSS can transition from them. Closing keeps it shown,
 * marked as exiting, until the finite animations running on the part and
 * its subtree (pseudo-elements such as `::backdrop` included) finish, read
 * through `getAnimations()` as React Aria does; then it hides. Inside the
 * part, only animations the close started or turned around count: one that
 * just goes on there (a progress bar in an "Uploading" dialog) is no exit
 * animation, and waiting for it would keep a closed dialog modal for seconds.
 * Durations
 * are the stylesheet's: nothing waits for a fixed time, and a part with no
 * running animation hides in the next frame, or without one on a page that
 * gets none. On a hidden page no exit animation counts.
 *
 * Reopening while exiting cancels the exit. Infinite animations (a spinner
 * inside) are not waited for. Without `getAnimations()` (old engines, a DOM
 * without layout) nothing is waited for.
 *
 * Until it first starts, it follows `isOpen()` as it is now, not as it was
 * at setup: an owner that React's or Vue's context links after setup (a
 * disclosure's group) can open it on the first render, which the server
 * renders too.
 */

import { afterFrame } from './after-frame';
import type { InteractionContext } from './types';
import { partElement } from './types';

export interface PresenceOptions {
  /** The part that animates, such as a dialog. */
  readonly part: string;
  isOpen(): boolean;
  /**
   * Read as it closes: `true` hides it at once, with no exit phase, as a
   * tooltip that another one replaces (Tooltip spec, Warm-up).
   */
  shouldSkipExit?(): boolean;
  /**
   * Read as it opens: `true` marks no entering frames, for a part that was
   * already shown, as a popover the browser opened before UniAria started
   * (Popover's native markup spec).
   */
  shouldSkipEnter?(): boolean;
}

export interface Presence {
  /** Open, or closed but still exiting. */
  isShown(): boolean;
  /** The first frames after opening. */
  isEntering(): boolean;
  /** Closed, and waiting for its exit animations. */
  isExiting(): boolean;
}

/** The finite animations running on `element` and its subtree. */
export function finiteAnimations(element: Element): Animation[] {
  if (typeof element.getAnimations !== 'function') return [];
  return element.getAnimations({ subtree: true }).filter((animation) => {
    if (animation.playState !== 'running') return false;
    const end = animation.effect?.getComputedTiming().endTime;
    return typeof end === 'number' && Number.isFinite(end);
  });
}

/** Which way an animation runs: an exit can turn an entering one around. */
const directionOf = (animation: Animation): string =>
  `${animation.effect?.getTiming().direction} ${animation.playbackRate}`;

/** What runs on `element` as it closes, for `exitAnimations()`. */
export const animationsBefore = (
  element: Element | null,
): ReadonlyMap<Animation, string> =>
  new Map(
    (element ? finiteAnimations(element) : []).map((animation) => [
      animation,
      directionOf(animation),
    ]),
  );

/**
 * The animations an exit started on `element`: those not running `before`
 * it, or running the other way then, since an exit that reverses an entering
 * animation keeps its object. What the element itself was playing counts
 * whichever way it runs; so does its backdrop's,
 * but no other pseudo-element's (a toast's progress bar). None on a hidden
 * page: nobody sees them, and without frames they never finish.
 */
export function exitAnimations(
  element: Element,
  before: ReadonlyMap<Animation, string>,
): Animation[] {
  if (element.ownerDocument.hidden) return [];
  return finiteAnimations(element).filter((animation) => {
    if (before.get(animation) !== directionOf(animation)) return true;
    const effect = animation.effect as KeyframeEffect | null;
    const pseudo = effect?.pseudoElement;
    return effect?.target === element && (!pseudo || pseudo === '::backdrop');
  });
}

export function createPresence(
  ctx: InteractionContext,
  options: PresenceOptions,
): Presence {
  const isOpenAtStart = options.isOpen();
  const shown = ctx.state(isOpenAtStart);
  const entering = ctx.state(isOpenAtStart);
  const exiting = ctx.state(false);
  // Bumped by every change, so a stale wait or frame does nothing.
  let generation = 0;
  // Before it, nothing has changed the state: `isOpen()` is what renders.
  let hasStarted = false;

  const view = (): Window | null => {
    const element = partElement(ctx, options.part);
    return element?.ownerDocument.defaultView ?? null;
  };

  /** Runs `then` after two frames, unless something changed since. */
  const afterTwoFrames = (then: () => void) => {
    const current = generation;
    const target = view();
    if (!target) return then();
    target.requestAnimationFrame(() => {
      if (current !== generation) return;
      target.requestAnimationFrame(() => {
        if (current === generation) then();
      });
    });
  };

  const enter = () => {
    generation++;
    const isEntering = !options.shouldSkipEnter?.();
    ctx.batch(() => {
      exiting.set(false);
      entering.set(isEntering);
      shown.set(true);
    });
    // Two frames: the entering styles are computed in the first, so a
    // transition starts from them when they go. Frames, not a time: a page
    // that gets none plays it once it does.
    if (isEntering) afterTwoFrames(() => entering.set(false));
  };

  const exit = () => {
    generation++;
    const current = generation;
    // Read before the exiting attribute is written: what runs inside now
    // isn't an exit animation, unless the close turns it around.
    const before = animationsBefore(partElement(ctx, options.part));
    ctx.batch(() => {
      entering.set(false);
      exiting.set(true);
    });
    const finish = () => {
      if (current !== generation) return;
      ctx.batch(() => {
        exiting.set(false);
        shown.set(false);
      });
    };
    if (options.shouldSkipExit?.()) return finish();
    // Read in the next frame, once every adapter has written the exiting
    // attribute; `getAnimations()` computes styles, which starts transitions.
    const check = () => {
      if (current !== generation) return;
      const element = partElement(ctx, options.part);
      const animations = element ? exitAnimations(element, before) : [];
      if (animations.length === 0) return finish();
      void Promise.all(
        animations.map((animation) =>
          animation.finished.catch(() => undefined),
        ),
      ).then(finish);
    };
    const target = view();
    if (target) afterFrame(target, check);
    else check();
  };

  ctx.watch(options.isOpen, (isOpen) => {
    if (isOpen) enter();
    else if (shown.get()) exit();
  });
  // On start, catch up with a change made while stopped, and run the first
  // frames of an instance that starts open; on stop, drop pending frames.
  ctx.effect(() => {
    hasStarted = true;
    if (options.isOpen()) {
      if (!shown.get() || entering.get() || exiting.get()) enter();
    } else if (shown.get()) {
      exit();
    }
    return () => {
      generation++;
    };
  });

  return {
    isShown: () => (hasStarted ? shown.get() : options.isOpen()),
    isEntering: () => (hasStarted ? entering.get() : options.isOpen()),
    isExiting: () => hasStarted && exiting.get(),
  };
}
