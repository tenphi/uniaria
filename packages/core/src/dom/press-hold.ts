/*
 * Portions adapted from React Spectrum (usePress.ts):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Long press for the press engine (`press-engine.ts`): a press held over
 * its target for long enough ends without `press`, and the click or the key
 * that follows its release does nothing. `press.ts` describes the behavior.
 */

import { focusFromPress, isFocusable } from './focusable';
import type { PointerType } from './press';
import type { PressEngine, PressListener, PressSource } from './press-engine';
import { hasNativeActivation } from './press-keys';
import { restoreTextSelection } from './text-selection';

export interface PressHoldOptions {
  readonly longPressDelay?: number | undefined;
  readonly longPressPointerTypes?: readonly PointerType[] | undefined;
}

export interface PressHold {
  /** What waits for a long press, or `null`. */
  holdingKey(): string | null;
  /** What a long press fired on, until its pointer or key is released. */
  heldKey(): string | null;
  /** Starts the wait, for the active press over its target. */
  start(event: Event): void;
  /** Ends the wait. */
  end(event?: Event): void;
  /** Lets go of what a long press still prevents. */
  release(): void;
  /** Ends everything, reporting nothing. */
  abandon(): void;
  /** The click is a long press's release: prevented. */
  takesClick(event: MouseEvent): boolean;
  /** The key a long press fired from, still down: prevented. */
  takesKey(event: KeyboardEvent): boolean;
}

const LONG_PRESS_DELAY = 500;
const TOUCH_CALLOUT = '-webkit-touch-callout';

/**
 * After a long press, how long the click or context menu its release may
 * cause is still prevented (React Aria's 100 ms).
 */
const LONG_PRESS_LINGER = 100;
/**
 * Pixels a pointer may move before a long press is off (UI Kit's and UI
 * SDK's 10), for parts whose `touch-action: none` means no `pointercancel`
 * ends the press when a finger drags.
 */
const LONG_PRESS_TOLERANCE = 10;
const LONG_PRESS_POINTERS = ['mouse', 'pen', 'touch'] as const;

/** With a long press, iOS shows no callout: a link's preview. */
function turnOffCallout({ style }: HTMLElement): (() => void) | undefined {
  if (style.getPropertyValue(TOUCH_CALLOUT) !== '') return undefined;
  style.setProperty(TOUCH_CALLOUT, 'none');
  return () => {
    if (style.getPropertyValue(TOUCH_CALLOUT) === 'none') {
      style.removeProperty(TOUCH_CALLOUT);
    }
  };
}

/**
 * Gives an engine's press a long press, while `listener` hears
 * `onLongPress`. Call it in `setup()`.
 */
export function createPressHold(
  engine: PressEngine,
  options: PressHoldOptions,
  listener: PressListener = engine.options.listener,
): PressHold {
  const { ctx } = engine;
  const pointers: readonly PointerType[] =
    options.longPressPointerTypes ?? LONG_PRESS_POINTERS;
  const holdingKey = ctx.state<string | null>(null);
  const heldKey = ctx.state<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The press waiting for a long press, between its start and end. */
  let waiting: PressSource | null = null;
  let stopWatching: (() => void) | undefined;
  // From a touch press to just after the release of a long press: what
  // prevents the context menu and the click.
  const lingering: (() => void)[] = [];
  let shouldPreventClick = false;
  /** The key a long press fired from, swallowed until it comes up. */
  let swallowed: string | null = null;

  const end = (event?: Event) => {
    clearTimeout(timer);
    timer = undefined;
    stopWatching?.();
    stopWatching = undefined;
    const press = waiting;
    waiting = null;
    holdingKey.set(null);
    if (press) engine.report('onLongPressEnd', press, event, listener);
  };

  const release = () => {
    for (const remove of lingering.splice(0)) remove();
    shouldPreventClick = false;
    swallowed = null;
    heldKey.set(null);
  };

  /**
   * Swallows the key a long press fired from until it comes up: Enter's
   * repeats and Space's keyup would press or click again (UI SDK's
   * `swallowKey`). Focus leaving gives up waiting for it.
   */
  const swallow = (target: HTMLElement, key: string) => {
    swallowed = key;
    const doc = target.ownerDocument;
    const stop = () => {
      doc.removeEventListener('keyup', onKeyUp, true);
      target.removeEventListener('blur', onBlur);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== key) return;
      event.preventDefault();
      engine.keys?.ignoreNextClick();
      onBlur();
    };
    const onBlur = () => {
      stop();
      ctx.batch(release);
    };
    doc.addEventListener('keyup', onKeyUp, true);
    target.addEventListener('blur', onBlur);
    lingering.push(stop);
  };

  /** Prevents the click of a pointer's release, until just after it. */
  const awaitRelease = (press: PressSource, doc: Document) => {
    shouldPreventClick = true;
    const onRelease = (event: PointerEvent) => {
      if (
        press.pointerId !== undefined &&
        event.pointerId !== press.pointerId
      ) {
        return;
      }
      stop();
      ctx.batch(() => heldKey.set(null));
      const linger = setTimeout(() => ctx.batch(release), LONG_PRESS_LINGER);
      lingering.push(() => clearTimeout(linger));
    };
    const stop = () => {
      doc.removeEventListener('pointerup', onRelease);
      doc.removeEventListener('pointercancel', onRelease);
    };
    doc.addEventListener('pointerup', onRelease);
    doc.addEventListener('pointercancel', onRelease);
    lingering.push(stop);
  };

  /** A long press: the press ends without `press`, and its click is prevented. */
  const longPress = (event: Event) => {
    const press = engine.active();
    if (!press?.isOver) return;
    // The item went away while it was held (#607).
    if (!engine.options.element(press.key)) return end(event);
    const target = engine.targetOf(press);
    const isKey = press.pointerType === 'keyboard';
    // Text stays unselectable until the finger lifts, as in UI Kit: the
    // press ends here, but the touch goes on.
    const unselectable = engine.takeUnselectable();
    engine.drop(event);
    if (unselectable) lingering.push(() => restoreTextSelection(unselectable));
    // What a long press opens takes focus from the target, as in React
    // Aria, even when a press leaves focus alone: a touch focuses only on
    // release.
    if (target.ownerDocument.activeElement !== target && isFocusable(target)) {
      if (isKey) target.focus({ preventScroll: true });
      else focusFromPress(target);
    }
    engine.pressedKey.set(null);
    heldKey.set(press.key);
    engine.report('onPressEnd', press, event);
    if (isKey) swallow(target, press.pressKey!);
    else awaitRelease(press, target.ownerDocument);
    engine.report('onLongPress', press, event, listener);
  };

  const start = (event: Event) => {
    const press = engine.active();
    if (!press || !listener('onLongPress')) return;
    const { pointerType } = press;
    if (!pointers.includes(pointerType)) return;
    const target = engine.targetOf(press);
    if (pointerType === 'keyboard' && hasNativeActivation(target)) return;
    end(event);
    waiting = press;
    holdingKey.set(press.key);
    engine.report('onLongPressStart', press, event, listener);
    timer = setTimeout(
      () => ctx.batch(() => longPress(event)),
      options.longPressDelay ?? LONG_PRESS_DELAY,
    );
    // A pointer that drags away from where it went down isn't holding.
    const from = event as PointerEvent;
    if (typeof from.clientX === 'number') {
      const doc = target.ownerDocument;
      const onMove = (move: PointerEvent) => {
        if (move.pointerId !== from.pointerId) return;
        const distance = Math.hypot(
          move.clientX - from.clientX,
          move.clientY - from.clientY,
        );
        if (distance > LONG_PRESS_TOLERANCE) ctx.batch(() => end(move));
      };
      doc.addEventListener('pointermove', onMove);
      stopWatching = () => doc.removeEventListener('pointermove', onMove);
    } else if (pointerType === 'keyboard') {
      // Focus leaving gives a key's hold up, as in UI SDK.
      const onBlur = (blur: FocusEvent) => ctx.batch(() => end(blur));
      target.addEventListener('blur', onBlur);
      stopWatching = () => target.removeEventListener('blur', onBlur);
    }
    // A long touch or pen press opens the context menu where it would be
    // long pressed.
    const isTouchLike = pointerType === 'touch' || pointerType === 'pen';
    if (isTouchLike && lingering.length === 0) {
      const prevent = (menu: Event) => menu.preventDefault();
      target.addEventListener('contextmenu', prevent);
      lingering.push(() => target.removeEventListener('contextmenu', prevent));
    }
  };

  engine.options.onElement((element) =>
    listener('onLongPress') ? turnOffCallout(element) : undefined,
  );
  const hold: PressHold = {
    holdingKey: () => holdingKey.get(),
    heldKey: () => heldKey.get(),
    start,
    end,
    release,
    abandon() {
      waiting = null;
      end();
      release();
    },
    takesClick(event) {
      if (!shouldPreventClick) return false;
      shouldPreventClick = false;
      event.preventDefault();
      return true;
    },
    takesKey(event) {
      if (event.key !== swallowed) return false;
      event.preventDefault();
      return true;
    },
  };
  engine.hold = hold;
  return hold;
}
