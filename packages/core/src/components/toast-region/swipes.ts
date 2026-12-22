/**
 * Swiping toasts away (spec, Pointer and touch), on `createDrag`: a press on
 * a toast that moves 8 px along an axis with an allowed direction moves the
 * toast, straight in the DOM. Letting go past half its size, or with a flick
 * that way, closes it, and it stays where it was let go, so its exit
 * animation goes on from there.
 *
 * - **What isn't a swipe:** a press on a button, a field or anything else
 *   that takes focus, a drag that starts along another axis (a finger
 *   scrolls then), and a mouse on text it can select.
 * - **`touch-action`** on a toast that can be swiped leaves the browser the
 *   axes nobody swipes along. A consumer's inline value wins.
 *
 * Unlike `createSwipeActions`, which opens a row and leaves it there, a
 * toast goes or comes back, and in four directions.
 */

import { createDrag, isRtl } from '../../dom';
import type { DragDetail } from '../../dom';
import { isFocusable } from '../../dom/focusable';
import type { InteractionContext } from '../../dom/types';
import { createVelocityTracker, rubberBand } from '../../gesture/gesture';

/** Where a toast can be swiped to; `start` and `end` follow the writing direction. */
export type ToastSwipeDirection = 'start' | 'end' | 'up' | 'down';

/** How far a press moves before it swipes, and how fast a release is a flick (px/ms). */
const SLOP = 8;
const FLICK = 0.3;

/** Where a swipe has a toast. */
export interface ToastSwipe {
  readonly x: number;
  readonly y: number;
  /** A pointer moves it now. */
  readonly isSwiping: boolean;
  /** The direction it left in. */
  readonly direction?: ToastSwipeDirection;
}

export interface SwipesContext extends InteractionContext {
  invalidateItems(keys?: Iterable<string>): void;
}

export interface SwipesOptions {
  toast(key: string): HTMLElement | null;
  directions(): readonly ToastSwipeDirection[];
  canDismiss(key: string): boolean;
  onDismiss(key: string, event: Event): void;
}

export interface Swipes {
  isSwiping(): boolean;
  /** Where a swipe has a toast; `undefined` at rest. */
  of(key: string): ToastSwipe | undefined;
  onPointerDown(key: string, event: PointerEvent): void;
  /** A toast closes on its own: it leaves from where a swipe has it. */
  release(key: string): void;
  /** A toast is back where the region puts it. */
  forget(key: string): void;
  /** Forgets where the toasts were that aren't in `keys`. */
  keep(keys: readonly string[]): void;
  /** Ends a swipe and puts the toast back. */
  cancel(): void;
  /** Writes a toast's `touch-action`, or takes it off again. */
  followTouch(key: string): void;
}

interface Axis {
  readonly name: 'x' | 'y';
  /** The directions along it, by the sign of the movement. */
  readonly ways: ReadonlyMap<number, ToastSwipeDirection>;
}

/** Whether the point is on text the browser would select. */
function isOnText(element: Element, x: number, y: number): boolean {
  const style = getComputedStyle(element);
  if ((style.userSelect || style.webkitUserSelect) === 'none') return false;
  const range = element.ownerDocument.createRange();
  for (const node of element.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (
        x >= rect.left &&
        x <= rect.right &&
        y >= rect.top &&
        y <= rect.bottom
      ) {
        return true;
      }
    }
  }
  return false;
}

export function createSwipes(
  ctx: SwipesContext,
  options: SwipesOptions,
): Swipes {
  /** The toast a pointer moves. */
  const swiping = ctx.state<string | null>(null);
  const places = new Map<string, ToastSwipe>();
  /** The `touch-action` this wrote, as the browser spells it. */
  const written = new WeakMap<HTMLElement, string>();
  /** The toast under the press the drag follows. */
  let pressed: string | null = null;
  let axis: Axis | null = null;
  let size = 1;
  const tracker = createVelocityTracker();

  const axisOf = (name: 'x' | 'y', element: Element): Axis => {
    const allowed = options.directions();
    const isRight = !isRtl(element);
    const all: readonly (readonly [ToastSwipeDirection, number])[] =
      name === 'x'
        ? [
            ['start', isRight ? -1 : 1],
            ['end', isRight ? 1 : -1],
          ]
        : [
            ['up', -1],
            ['down', 1],
          ];
    return {
      name,
      ways: new Map(
        all
          .filter(([direction]) => allowed.includes(direction))
          .map(([direction, sign]) => [sign, direction]),
      ),
    };
  };

  const place = (key: string, next: ToastSwipe | undefined) => {
    if (next) places.set(key, next);
    else places.delete(key);
    ctx.invalidateItems([key]);
  };

  const follow = (detail: DragDetail) => {
    if (pressed === null || !axis) return;
    const isAcross = axis.name === 'x';
    tracker.add(detail.event.timeStamp, isAcross ? detail.x : detail.y);
    const moved = isAcross ? detail.offsetX : detail.offsetY;
    const shown = axis.ways.has(Math.sign(moved))
      ? moved
      : Math.sign(moved) * rubberBand(Math.abs(moved), size);
    place(pressed, {
      x: isAcross ? shown : 0,
      y: isAcross ? 0 : shown,
      isSwiping: true,
    });
  };

  const drag = createDrag(ctx, {
    element: () => (pressed === null ? null : options.toast(pressed)),
    threshold: SLOP,
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    shouldStart(event) {
      const element = pressed === null ? null : options.toast(pressed);
      if (!element || event.defaultPrevented) return false;
      const path = event.composedPath() as Element[];
      const inside = path.slice(0, path.indexOf(element));
      if (inside.some((each) => each instanceof Element && isFocusable(each))) {
        return false;
      }
      return !(
        event.pointerType === 'mouse' &&
        isOnText(path[0]!, event.clientX, event.clientY)
      );
    },
    onDragStart(detail) {
      const key = pressed;
      const element = key === null ? null : options.toast(key);
      if (key === null || !element || !options.canDismiss(key)) return false;
      const isAcross = Math.abs(detail.offsetX) > Math.abs(detail.offsetY);
      axis = axisOf(isAcross ? 'x' : 'y', element);
      if (axis.ways.size === 0) return false;
      const rect = element.getBoundingClientRect();
      size = (isAcross ? rect.width : rect.height) || 1;
      tracker.reset();
      swiping.set(key);
      follow(detail);
      return true;
    },
    onDrag: follow,
    onDragEnd(detail) {
      const key = pressed;
      const along = axis;
      pressed = null;
      axis = null;
      if (key === null || !along || swiping.get() !== key) return;
      swiping.set(null);
      const isAcross = along.name === 'x';
      const moved = isAcross ? detail.offsetX : detail.offsetY;
      const speed = tracker.velocity(detail.event.timeStamp);
      const direction = along.ways.get(Math.sign(moved));
      // A flick decides whichever way it went; else half its size does.
      const isAway =
        Math.abs(speed) >= FLICK
          ? Math.sign(speed) === Math.sign(moved)
          : Math.abs(moved) >= size / 2;
      if (
        detail.isCanceled ||
        !direction ||
        !isAway ||
        !options.canDismiss(key)
      ) {
        place(key, undefined);
        return;
      }
      place(key, { ...places.get(key)!, isSwiping: false, direction });
      options.onDismiss(key, detail.event);
    },
  });

  const touchAction = (key: string, element: Element): string => {
    if (!options.canDismiss(key)) return '';
    const across = axisOf('x', element).ways.size > 0;
    const upright = axisOf('y', element).ways.size > 0;
    if (!across && !upright) return '';
    return [!across && 'pan-x', !upright && 'pan-y', 'pinch-zoom']
      .filter(Boolean)
      .join(' ');
  };

  return {
    isSwiping: () => swiping.get() !== null,
    of: (key) => places.get(key),
    onPointerDown(key, event) {
      // A second finger doesn't swipe.
      if (swiping.get() !== null) return;
      pressed = key;
      drag.handlers.pointerdown?.(event as never);
    },
    release(key) {
      if (swiping.get() !== key) return;
      const { x, y } = places.get(key)!;
      drag.cancel();
      place(key, { x, y, isSwiping: false });
    },
    forget: (key) => place(key, undefined),
    keep(keys) {
      for (const key of places.keys()) {
        if (!keys.includes(key)) places.delete(key);
      }
    },
    cancel: () => drag.cancel(),
    followTouch(key) {
      const element = options.toast(key);
      if (!element) return;
      const { style } = element;
      const before = written.get(element) ?? '';
      if (style.touchAction !== before) return;
      style.touchAction = touchAction(key, element);
      written.set(element, style.touchAction);
      if (style.touchAction === '') style.removeProperty('touch-action');
    },
  };
}
