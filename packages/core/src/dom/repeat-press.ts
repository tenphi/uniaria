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
 *   bound, and the press goes on.
 * - A held press opens no context menu, which a long touch would.
 *
 * It returns press callbacks for `createPress` or a composed Button, so one
 * repeat press can serve several buttons, one held at a time: pressing
 * another stops the first, as on a spin button.
 */

import type { PressEvent } from './press';
import type { DomHandlers, InteractionContext } from './types';

export interface RepeatPressOptions {
  /** Takes one step; returns whether it did, `false` stopping the repeat. */
  onStep(event: PressEvent): boolean;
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

  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const release = () => {
    stop();
    isHeld = false;
  };
  const repeat = (event: PressEvent, wait: number) => {
    timer = setTimeout(() => {
      // Timers run outside part handlers, so batch the step here.
      ctx.batch(() => {
        if (!options.onStep(event)) return stop();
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
      if (event.pointerType === 'touch') return repeat(event, touchDelay);
      if (options.onStep(event)) repeat(event, delay);
    },
    onPressEnd: release,
    onPress(event) {
      if (event.pointerType === 'touch' && !didRepeat) options.onStep(event);
    },
    isHeld: () => isHeld,
    handlers: {
      contextmenu(event) {
        if (isHeld) event.preventDefault();
      },
    },
  };
}
