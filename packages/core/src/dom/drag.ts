/*
 * Portions adapted from React Spectrum (useMove.ts):
 * Copyright 2020 Adobe. All rights reserved.
 * Portions adapted from UI SDK (packages/core/src/foundation/drag-and-drop/pointer.ts):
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
 * Drag (issue #111): a part follows the pointer that pressed it until it
 * lifts, and the arrow keys move it a step at a time, for a splitter, a
 * column resizer, a slider's thumb or an item dragged to a new place. React
 * Aria's `useMove`, which Cube UI Kit's resizable panels and column resizers
 * are built on, with UI SDK's `bindDrag` additions.
 *
 * - **Pointer.** The main button of a mouse, or a primary touch or pen,
 *   starts it. The press's default is prevented, as in React Aria, so the
 *   browser neither selects text nor starts its own drag; focus still moves
 *   to the part when it can take focus, as a press would. A touch keeps
 *   text unselectable until it lifts. One drag at a time: a new press of
 *   the same kind ends one whose release the page missed.
 * - **Threshold.** With `threshold`, the pointer moves that far along either
 *   axis before the drag starts, so a press that barely moves stays a click
 *   (UI SDK). `onDragStart` returning `false` lets the press go.
 * - **Capture.** The part captures the pointer once the drag starts, and
 *   the document is listened to as well, so the drag goes on outside the
 *   part and the window. A mouse moving with no button down ends it (a
 *   release the page missed); `pointercancel` cancels it.
 * - **The click after.** A drag that moved 3 px or more from the press
 *   prevents the click its release causes, so a drag never follows a link
 *   or toggles what it ends on (UI SDK), also when Escape or `cancel()`
 *   ended it before the release.
 * - **Escape.** With `shouldCancelOnEscape()`, Escape cancels a pointer drag
 *   and its default is prevented, so a layer around skips it (UI SDK, which
 *   also stops it; UniAria never stops propagation).
 * - **Losing focus.** The window losing focus cancels a pointer drag, so
 *   none goes on where nobody sees it (dnd-kit cancels when the page is
 *   hidden; React Aria and UI SDK don't).
 * - **Why it ended.** `dragend` says what ended it in `cause`, besides
 *   `isCanceled`, so a definition can treat cancels apart, as Slider and
 *   Area do: Escape and the window losing focus put back what the drag
 *   moved, while `pointercancel` (a touch scroll, a system gesture) and a
 *   stop keep what it reached.
 * - **Keys.** Each arrow is a drag of its own, one step along its axis
 *   (`deltaX` or `deltaY` of ±1), as in React Aria; the definition scales
 *   it. Arrows are physical: Left is -1 in either reading direction.
 * - **Moves** are measured from `clientX` and `clientY`, as React Aria
 *   does: `movementX` is 0 in Safari and scaled on Android Chrome.
 * - **Pointer lock.** With `shouldLockPointer()`, a mouse drag asks for
 *   pointer lock once it starts, where the browser has it
 *   (`supportsPointerLock()`: not Baseline, no Safari on iOS), so it can go
 *   on past the screen's edges (UI SDK, for a number field's scrub area).
 *   While locked, the pointer stays where it was and its moves come from
 *   `movementX` and `movementY`; the offsets go on from where they were
 *   either way. A refusal, thrown or rejected, leaves the drag unlocked.
 *   The lock is released when the drag ends, and one granted after it, at
 *   once. Only a lock the drag asked for counts: one held for something
 *   else is left alone.
 *
 * Parts get `touch-action: none` inline, unless they have an inline value
 * of their own or touch doesn't drag (`pointerTypes`), so a touch drags
 * instead of scrolling. `shouldStart` refuses a press before anything
 * happens to it, as a lasso does for one on an item. Merge `handlers` into
 * the part's props with `mergeHandlers()`.
 */

import { isComposing } from './events';
import { focusFromPress, isFocusable } from './focusable';
import type { PointerType } from './press';
import { supportsPointerLock } from './support';
import { disableTextSelection, restoreTextSelection } from './text-selection';
import type { DomPartProps, InteractionContext } from './types';
import { partEffect, partElement } from './types';

/**
 * What ended a drag: `release` when it finished (the pointer lifted, a
 * mouse moved with no button down, as after a release the page missed, or
 * an arrow key's step), and the rest when it was canceled. `pointercancel`:
 * the browser canceled the pointer, as when a touch turns into a scroll or
 * a system gesture takes it. `press`: a new press of the same kind, so the
 * drag missed its release. `escape`: Escape, with `shouldCancelOnEscape()`.
 * `blur`: the window lost focus. `cancel`: `cancel()`. `disabled`:
 * `isDisabled()` turned true. `stop`: the instance stopped.
 */
export type DragEndCause =
  | 'release'
  | 'pointercancel'
  | 'press'
  | 'escape'
  | 'blur'
  | 'cancel'
  | 'disabled'
  | 'stop';

export interface DragDetail {
  readonly type: 'dragstart' | 'drag' | 'dragend';
  /** `keyboard` for an arrow key. */
  readonly pointerType: Exclude<PointerType, 'virtual'>;
  /** The part. */
  readonly target: Element;
  /** Movement since the last report, in CSS pixels; ±1 for a key. */
  readonly deltaX: number;
  readonly deltaY: number;
  /**
   * Movement since the press, so a slow drag doesn't add up rounding: a
   * size is its value at the start plus the offset.
   */
  readonly offsetX: number;
  readonly offsetY: number;
  /**
   * Where the pointer is, in client coordinates; the part's center for a
   * key. While the pointer is locked, where it was locked.
   */
  readonly x: number;
  readonly y: number;
  /**
   * The pointer is locked (`shouldLockPointer()`): the browser hides it, and
   * the moves come from `movementX` and `movementY`.
   */
  readonly isPointerLocked: boolean;
  /**
   * On `dragend`: Escape, `pointercancel`, the window losing focus,
   * `cancel()`, disabling or a stop ended it; `cause` says which.
   */
  readonly isCanceled: boolean;
  /**
   * On `dragend`: what ended it; `isCanceled` unless `release`. `undefined`
   * on `dragstart` and `drag`.
   */
  readonly cause?: DragEndCause;
  /**
   * The event behind the report, for `changeOf()`: the last pointer event,
   * the key's `keydown`, or on a `dragend` Escape ended, its `keydown`.
   */
  readonly event: PointerEvent | KeyboardEvent;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
}

export interface DragOptions {
  /** The part that is dragged: a handle, a thumb. */
  readonly part?: string;
  /**
   * The element that is dragged, in place of `part`, for one that changes,
   * like the item a press landed on. It gets no `touch-action`: set it on
   * the items.
   */
  element?(): HTMLElement | null;
  isDisabled?(): boolean;
  /** CSS pixels the pointer moves, along either axis, before the drag starts; 0. */
  readonly threshold?: number;
  /** Escape cancels a pointer drag. */
  shouldCancelOnEscape?(): boolean;
  /**
   * A mouse drag asks for pointer lock once it starts, where the browser
   * has it, and gives it back when it ends.
   */
  shouldLockPointer?(): boolean;
  /** The arrow keys move one step each; `true`. */
  allowsKeyboard?(): boolean;
  /**
   * The pointers that drag; all three. Without touch, the part gets no
   * `touch-action`, so a touch still scrolls.
   */
  readonly pointerTypes?: readonly ('mouse' | 'touch' | 'pen')[];
  /**
   * Whether a press may start a drag, before anything happens to it: a
   * press it refuses is left alone, its default and focus included.
   */
  shouldStart?(event: PointerEvent): boolean;
  /**
   * Whether the press focuses the part, when it can take focus; `true`. Two
   * parts one press drags can't both have it.
   */
  shouldFocus?(): boolean;
  /** The drag starts; `false` lets the press go, like a drag that can't start. */
  onDragStart?(detail: DragDetail): boolean | void;
  onDrag?(detail: DragDetail): void;
  /**
   * The drag ends, `isCanceled` when it didn't finish, and `cause` saying
   * what ended it.
   */
  onDragEnd?(detail: DragDetail): void;
}

export interface Drag {
  /** A pointer drag is in progress. */
  isDragging(): boolean;
  /** `pointerdown` and `keydown`, for the part's props (`mergeHandlers()`). */
  readonly handlers: NonNullable<DomPartProps['on']>;
  /** Ends the drag in progress as canceled, with the `cancel` cause. */
  cancel(): void;
}

/** How far a press moves before its release is no click (UI SDK). */
const CLICK_DISTANCE = 3;
const TOUCH_ACTION = 'none';
const ALL_POINTERS = ['mouse', 'touch', 'pen'] as const;

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

interface Running {
  readonly down: PointerEvent;
  element: HTMLElement;
  readonly pointerType: Exclude<PointerType, 'virtual' | 'keyboard'>;
  hasStarted: boolean;
  hasMovedFar: boolean;
  /** Movement since the press. */
  offsetX: number;
  offsetY: number;
  /** The offsets at the last report. */
  reportedX: number;
  reportedY: number;
  /** Where unlocked offsets count from: the press, moved by any lock. */
  baseX: number;
  baseY: number;
  isLocked: boolean;
  /** Set once this drag asked for pointer lock: releases it. */
  releaseLock: (() => void) | undefined;
  last: PointerEvent;
  /** Goes on with the part's new element. */
  follow(element: HTMLElement): void;
  stop(): void;
}

/** The element holding pointer lock in `element`'s root, if any. */
function lockedIn(element: Element): Element | null {
  const root = element.getRootNode() as Partial<DocumentOrShadowRoot>;
  return root.pointerLockElement ?? null;
}

/**
 * Asks for pointer lock on `element`, quietly: a refusal throws in some
 * browsers and rejects in others. Returns what the drag calls as it ends:
 * it releases the lock, or one granted later at once. The listeners go as
 * soon as nothing more can come, also when the lock ends mid-drag, so a
 * later request's grant never reaches them.
 */
function requestLock(element: HTMLElement): () => void {
  const doc = element.ownerDocument;
  let isOver = false;
  let wasGranted = false;
  const onChange = () => {
    if (lockedIn(element) === element) {
      wasGranted = true;
      if (!isOver) return;
      forget();
      doc.exitPointerLock();
    } else if (wasGranted) {
      forget();
    }
  };
  const forget = () => {
    doc.removeEventListener('pointerlockchange', onChange);
    doc.removeEventListener('pointerlockerror', forget);
  };
  doc.addEventListener('pointerlockchange', onChange);
  doc.addEventListener('pointerlockerror', forget);
  try {
    Promise.resolve(element.requestPointerLock() as unknown).catch(forget);
  } catch {
    forget();
  }
  return () => {
    isOver = true;
    onChange();
  };
}

export function createDrag(
  ctx: InteractionContext,
  options: DragOptions,
): Drag {
  const isDragging = ctx.state(false);
  let running: Running | null = null;

  const isDisabled = () => options.isDisabled?.() ?? false;
  const pointerTypes = () => options.pointerTypes ?? ALL_POINTERS;
  const dragged = () =>
    options.element
      ? options.element()
      : options.part === undefined
        ? null
        : partElement(ctx, options.part);

  const detail = (
    type: DragDetail['type'],
    pointerType: DragDetail['pointerType'],
    target: Element,
    event: PointerEvent | KeyboardEvent,
    moves: {
      deltaX: number;
      deltaY: number;
      offsetX: number;
      offsetY: number;
      x: number;
      y: number;
      isPointerLocked?: boolean;
    },
    cause?: DragEndCause,
  ): DragDetail => ({
    type,
    pointerType,
    target,
    isPointerLocked: false,
    ...moves,
    isCanceled: cause !== undefined && cause !== 'release',
    cause,
    event,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    metaKey: event.metaKey,
    altKey: event.altKey,
  });

  /** `pointer` places it; `event` is behind it, Escape's key on a cancel. */
  const pointerDetail = (
    type: DragDetail['type'],
    drag: Running,
    pointer: PointerEvent,
    cause?: DragEndCause,
    event: PointerEvent | KeyboardEvent = pointer,
  ) =>
    detail(
      type,
      drag.pointerType,
      drag.element,
      event,
      {
        deltaX: drag.offsetX - drag.reportedX,
        deltaY: drag.offsetY - drag.reportedY,
        offsetX: drag.offsetX,
        offsetY: drag.offsetY,
        x: pointer.clientX,
        y: pointer.clientY,
        isPointerLocked: drag.isLocked,
      },
      cause,
    );

  /**
   * Moves the offsets by a pointer event: by its movement while the
   * pointer is locked, else to its position, counted from where the press
   * was, or where the offsets stood when a lock ended.
   */
  const track = (drag: Running, event: PointerEvent) => {
    // Only a lock this drag asked for: one held for something else isn't
    // its business.
    const isLocked =
      drag.releaseLock !== undefined && lockedIn(drag.element) === drag.element;
    if (isLocked) {
      drag.offsetX += event.movementX;
      drag.offsetY += event.movementY;
    } else {
      if (drag.isLocked) {
        drag.baseX = event.clientX - drag.offsetX;
        drag.baseY = event.clientY - drag.offsetY;
      }
      drag.offsetX = event.clientX - drag.baseX;
      drag.offsetY = event.clientY - drag.baseY;
    }
    drag.isLocked = isLocked;
  };

  /**
   * Ends the drag; `pointer` is the last pointer event, and `event` the
   * one that ended it, if not that one.
   */
  const end = (
    drag: Running,
    pointer: PointerEvent,
    cause: DragEndCause,
    event: PointerEvent | KeyboardEvent = pointer,
  ) => {
    if (running !== drag) return;
    running = null;
    if (pointer !== drag.last) track(drag, pointer);
    drag.stop();
    ctx.batch(() => {
      isDragging.set(false);
      if (!drag.hasStarted) return;
      options.onDragEnd?.({
        ...pointerDetail('dragend', drag, pointer, cause, event),
        deltaX: 0,
        deltaY: 0,
      });
    });
  };

  const onPointerDown = (event: PointerEvent) => {
    // Not `currentTarget`: a custom element's listeners sit on its root.
    const element = dragged();
    if (!element || isDisabled() || event.button !== 0) return;
    // A second finger or pen; a mouse is always primary.
    if (!event.isPrimary && event.pointerType !== 'mouse') return;
    const pointerType =
      event.pointerType === 'touch' || event.pointerType === 'pen'
        ? event.pointerType
        : 'mouse';
    if (!pointerTypes().includes(pointerType)) return;
    if (running) {
      // The press that started it, bubbling to a part around.
      if (running.down === event) return;
      // A press of the same kind means the drag missed its release. It
      // ends before `shouldStart` hears the new press, so a definition
      // that keeps a gesture per press never ends the new one with it.
      if (running.down.pointerType !== event.pointerType) return;
      end(running, running.last, 'press');
    }
    if (options.shouldStart?.(event) === false) return;
    // No text selection and no native drag, as in React Aria; focus moves
    // as a press's would.
    event.preventDefault();
    if (
      (options.shouldFocus?.() ?? true) &&
      element.ownerDocument.activeElement !== element &&
      isFocusable(element)
    ) {
      focusFromPress(element);
    }
    const doc = element.ownerDocument;
    const threshold = options.threshold ?? 0;

    const capture = () => {
      try {
        drag.element.setPointerCapture(event.pointerId);
      } catch {
        // A synthetic press has no active pointer to capture.
      }
    };

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== event.pointerId || running !== drag) return;
      if (move.pointerType === 'mouse' && move.buttons === 0) {
        return end(drag, move, 'release');
      }
      drag.last = move;
      track(drag, move);
      const { offsetX, offsetY } = drag;
      if (
        Math.abs(offsetX) >= CLICK_DISTANCE ||
        Math.abs(offsetY) >= CLICK_DISTANCE
      ) {
        drag.hasMovedFar = true;
      }
      if (!drag.hasStarted) {
        if (Math.abs(offsetX) < threshold && Math.abs(offsetY) < threshold) {
          return;
        }
        if (offsetX === 0 && offsetY === 0) return;
        drag.hasStarted = true;
        const isStarted = ctx.batch(() => {
          const start = {
            ...pointerDetail('dragstart', drag, move),
            deltaX: 0,
            deltaY: 0,
          };
          if (options.onDragStart?.(start) === false) return false;
          isDragging.set(true);
          return true;
        });
        if (!isStarted) {
          drag.hasStarted = false;
          running = null;
          drag.stop();
          return;
        }
        capture();
        if (
          drag.pointerType === 'mouse' &&
          options.shouldLockPointer?.() &&
          view &&
          supportsPointerLock(view)
        ) {
          drag.releaseLock = requestLock(element);
        }
      }
      if (drag.offsetX === drag.reportedX && drag.offsetY === drag.reportedY) {
        return;
      }
      ctx.batch(() => options.onDrag?.(pointerDetail('drag', drag, move)));
      drag.reportedX = drag.offsetX;
      drag.reportedY = drag.offsetY;
    };
    const onUp = (up: PointerEvent) => {
      if (up.pointerId !== event.pointerId) return;
      if (drag.hasMovedFar) preventNextClick(doc);
      end(drag, up, 'release');
    };
    const onCancel = (cancel: PointerEvent) => {
      if (cancel.pointerId === event.pointerId) {
        end(drag, cancel, 'pointercancel');
      }
    };
    const onKeyDown = (key: KeyboardEvent) => {
      if (key.key !== 'Escape' || !drag.hasStarted) return;
      if (!(options.shouldCancelOnEscape?.() ?? false)) return;
      key.preventDefault();
      abandon(drag, 'escape', key);
    };
    // The window lost focus (another window, a system dialog): the drag
    // goes on where nobody sees it, so it ends as canceled.
    const view = doc.defaultView;
    const onBlur = (blur: Event) => {
      if (blur.target === view) abandon(drag, 'blur');
    };

    const listeners = [
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onCancel],
    ] as const;
    for (const [type, listener] of listeners) {
      doc.addEventListener(type, listener);
    }
    doc.addEventListener('keydown', onKeyDown, true);
    view?.addEventListener('blur', onBlur);
    if (pointerType === 'touch') disableTextSelection(element);

    const drag: Running = {
      down: event,
      element,
      pointerType,
      hasStarted: false,
      hasMovedFar: false,
      offsetX: 0,
      offsetY: 0,
      reportedX: 0,
      reportedY: 0,
      baseX: event.clientX,
      baseY: event.clientY,
      isLocked: false,
      releaseLock: undefined,
      last: event,
      follow(next) {
        drag.element = next;
        capture();
      },
      stop() {
        for (const [type, listener] of listeners) {
          doc.removeEventListener(type, listener);
        }
        doc.removeEventListener('keydown', onKeyDown, true);
        view?.removeEventListener('blur', onBlur);
        if (drag.element.hasPointerCapture?.(event.pointerId)) {
          drag.element.releasePointerCapture(event.pointerId);
        }
        drag.releaseLock?.();
        if (pointerType === 'touch') restoreTextSelection(element);
      },
    };
    running = drag;
    // Without a threshold the press is the drag's start, and capturing at
    // once keeps every move; with one, the capture waits, so a press that
    // lifts first clicks what it pressed.
    if (threshold === 0) capture();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = ARROWS[event.key];
    if (!step || event.defaultPrevented || isComposing(event)) return;
    if (isDisabled() || running || !(options.allowsKeyboard?.() ?? true)) {
      return;
    }
    const element = dragged();
    if (!element) return;
    event.preventDefault();
    const box = element.getBoundingClientRect();
    const [deltaX, deltaY] = step;
    const moves = {
      deltaX,
      deltaY,
      offsetX: deltaX,
      offsetY: deltaY,
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
    };
    ctx.batch(() => {
      const start = detail('dragstart', 'keyboard', element, event, {
        ...moves,
        deltaX: 0,
        deltaY: 0,
        offsetX: 0,
        offsetY: 0,
      });
      if (options.onDragStart?.(start) === false) return;
      options.onDrag?.(detail('drag', 'keyboard', element, event, moves));
      options.onDragEnd?.(
        detail(
          'dragend',
          'keyboard',
          element,
          event,
          { ...moves, deltaX: 0, deltaY: 0 },
          'release',
        ),
      );
    });
  };

  /**
   * Cancels a drag whose pointer is still down (Escape, the window losing
   * focus, `cancel()`, disabled, stopped): the click its release causes is
   * still the drag's.
   */
  const abandon = (
    drag: Running,
    cause: DragEndCause,
    event?: KeyboardEvent,
  ) => {
    if (drag.hasMovedFar) {
      preventReleaseClick(drag.element.ownerDocument, drag.down.pointerId);
    }
    end(drag, drag.last, cause, event);
  };

  const cancelWith = (cause: DragEndCause) => {
    if (running) abandon(running, cause);
  };

  ctx.watch(isDisabled, (disabled) => {
    if (disabled) cancelWith('disabled');
  });
  // The part or the item gets another element in the middle of a drag, or
  // none. A touch sends its pointer events to what it pressed, and the page
  // hears none once that is gone, unless something else captures it (#607).
  ctx.watch(
    () => (isDragging.get() ? dragged() : null),
    (element) => {
      if (!running || running.element.isConnected) return;
      running.follow(element ?? running.element.ownerDocument.documentElement);
    },
  );
  // Stopping mid-drag ends it as canceled, with the `stop` cause, so the
  // definition decides whether to keep or put back what it moved.
  ctx.effect(() => () => cancelWith('stop'));

  const { part } = options;
  if (part !== undefined) {
    partEffect(ctx, part, (element) => {
      if (!pointerTypes().includes('touch')) return;
      const hasOwnTouchAction = element.style.touchAction !== '';
      if (!hasOwnTouchAction) element.style.touchAction = TOUCH_ACTION;
      return () => {
        if (!hasOwnTouchAction && element.style.touchAction === TOUCH_ACTION) {
          element.style.removeProperty('touch-action');
        }
      };
    });
  }

  return {
    isDragging: () => isDragging.get(),
    handlers: {
      pointerdown: onPointerDown,
      keydown: onKeyDown,
    },
    cancel: () => cancelWith('cancel'),
  };
}

/**
 * Prevents the click that the release of `pointerId` causes, for a drag
 * that ended before it: the next `pointerup` of that pointer, forgotten on
 * its `pointercancel` or a new press of it (a release the page missed).
 */
function preventReleaseClick(doc: Document, pointerId: number): void {
  const onUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    forget();
    preventNextClick(doc);
  };
  const onEnd = (event: PointerEvent) => {
    if (event.pointerId === pointerId) forget();
  };
  const forget = () => {
    doc.removeEventListener('pointerup', onUp, true);
    doc.removeEventListener('pointercancel', onEnd, true);
    doc.removeEventListener('pointerdown', onEnd, true);
  };
  doc.addEventListener('pointerup', onUp, true);
  doc.addEventListener('pointercancel', onEnd, true);
  doc.addEventListener('pointerdown', onEnd, true);
}

/**
 * Prevents the click a drag's release causes, in the release's task, so a
 * later click goes through. Only its default: UniAria never stops
 * propagation, so listeners still hear it.
 */
export function preventNextClick(doc: Document): void {
  const view = doc.defaultView;
  const prevent = (event: Event) => {
    event.preventDefault();
    forget();
  };
  const forget = () => {
    doc.removeEventListener('click', prevent, true);
    doc.removeEventListener('auxclick', prevent, true);
  };
  doc.addEventListener('click', prevent, true);
  doc.addEventListener('auxclick', prevent, true);
  view?.setTimeout(forget);
}
