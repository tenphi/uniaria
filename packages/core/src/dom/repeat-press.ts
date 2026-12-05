/**
 * Press and hold that repeats (issue #116): a stepper's buttons, a scroll
 * button, a carousel's arrows. NumberField's steppers follow it, as React
 * Aria's `useSpinButton` does:
 *
 * - A mouse, pen, key or screen-reader press steps at once, then after
 *   `delay` (400 ms) once every `interval` (60 ms) while it is held.
 *   Holding Space or Enter repeats too, since a keyboard press lasts until
 *   the key goes up.
 * - A touch steps nothing at once, so a scroll that starts on the button
 *   doesn't step: it repeats after `touchDelay` (600 ms), and a release that
 *   never repeated steps once.
 * - `onStep()` returns whether it stepped: `false` stops repeating, as at a
 *   bound, and the press goes on. It gets the step's number in the hold,
 *   from 1, so a consumer can take bigger steps the longer it is held (UI
 *   SDK's `count`).
 * - A held press opens no context menu, which a long touch would.
 * - The window losing focus, Escape, or a mouse moving with no button down
 *   (a release the page missed) stops it, as UI SDK's hold does, so a
 *   repeat never runs away.
 *
 * It returns press callbacks for `createPress` or a composed Button, so one
 * repeat press can serve several buttons, one held at a time: pressing
 * another stops the first, as on a spin button.
 */

import type { PressEvent } from './press';
import type { DomHandlers, InteractionContext } from './types';

export interface RepeatPressOptions {
  /**
   * Takes one step; returns whether it did, `false` stopping the repeat.
   * `count` is the step's number in this hold, from 1.
   */
  onStep(event: PressEvent, count: number): boolean;
  /** Milliseconds a held press waits before it repeats; 400. */
  readonly delay?: number;
  /** The same for a touch, which steps nothing at once; 600. */
  readonly touchDelay?: number;
  /** Milliseconds between repeats; 60. */
  readonly interval?: number;
}

export interface RepeatPress {
  /** Press callbacks: pass them to `createPress` or a composed Button. */
  onPressStart(event: PressEvent): void;
  onPressEnd(event: PressEvent): void;
  onPress(event: PressEvent): void;
  /** A press is held now. Read it in a handler: it isn't state. */
  isHeld(): boolean;
  /** Handlers for each pressable part: no context menu while held. */
  readonly handlers: DomHandlers;
}

export function createRepeatPress(
  ctx: Pick<InteractionContext, 'batch' | 'effect'>,
  options: RepeatPressOptions,
): RepeatPress {
  const { delay = 400, touchDelay = 600, interval = 60 } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isHeld = false;
  let didRepeat = false;
  let count = 0;
  let stopWatching: (() => void) | undefined;
  const step = (event: PressEvent) => options.onStep(event, ++count);

  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const release = () => {
    stop();
    isHeld = false;
    stopWatching?.();
    stopWatching = undefined;
  };
  // Ended by something other than its release, a touch hold adds no step
  // when the finger lifts.
  const cancel = () => {
    didRepeat = true;
    release();
  };
  /** Ends a hold the press itself may never end. */
  const watch = (event: PressEvent) => {
    const doc = (event.target as Partial<Element>).ownerDocument;
    if (!doc) return;
    const view = doc.defaultView;
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') cancel();
    };
    const onPointerMove = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerType === 'mouse' && pointerEvent.buttons === 0) {
        cancel();
      }
    };
    view?.addEventListener('blur', cancel);
    doc.addEventListener('keydown', onKeyDown, true);
    doc.addEventListener('pointermove', onPointerMove, true);
    stopWatching = () => {
      view?.removeEventListener('blur', cancel);
      doc.removeEventListener('keydown', onKeyDown, true);
      doc.removeEventListener('pointermove', onPointerMove, true);
    };
  };
  const repeat = (event: PressEvent, wait: number) => {
    timer = setTimeout(() => {
      // Timers run outside part handlers, so batch the step here.
      ctx.batch(() => {
        if (!step(event)) return stop();
        didRepeat = true;
        repeat(event, interval);
      });
    }, wait);
  };
  ctx.effect(() => release);

  return {
    onPressStart(event) {
      release();
      isHeld = true;
      didRepeat = false;
      count = 0;
      watch(event);
      if (event.pointerType === 'touch') return repeat(event, touchDelay);
      if (step(event)) repeat(event, delay);
    },
    onPressEnd: release,
    onPress(event) {
      if (event.pointerType === 'touch' && !didRepeat) step(event);
    },
    isHeld: () => isHeld,
    handlers: {
      contextmenu(event) {
        if (isHeld) event.preventDefault();
      },
    },
  };
}
