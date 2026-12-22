/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/direct-manipulation/swipe-actions.ts):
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
 * Actions behind a list's rows (issue #123), as mail apps have: archive
 * and delete in an inbox, clear on a notification. UI SDK's
 * `createSwipeActions`, on `createDrag` and the gesture math.
 *
 * - **Swiping.** A press on a row that moves 8 px across, more than up or
 *   down, swipes it; one that moves up or down first stays a scroll. The
 *   row's `content` part follows through `--swipe-x`, which the binder
 *   writes straight to the element, so a swipe renders nothing.
 * - **Settling.** A release past half the actions' width leaves them open;
 *   a flick (0.3 px/ms) opens or closes them whichever way it went. Past
 *   its actions, a row resists (`rubberBand`), or with `onFullSwipe` moves
 *   on toward `fullSwipe()` of its width, where a release runs the action.
 *   Escape, or a cancelled pointer, puts the row back as it was.
 * - **In a spring,** when the consumer passes one (`spring`, motion spec):
 *   a row goes on at the speed it was let go with, and can be caught again
 *   on its way. The spring plays `translate` over the consumer's CSS, which
 *   `--swipe-x` has at the end already, and leaves it once it is there.
 *   Without one, a CSS transition settles the row, from standstill.
 * - **One row at a time.** Opening a row closes the one before; a press
 *   outside the open row, or a tap on its content, closes it.
 * - **Keyboard.** Left and Right open the actions on the side the row
 *   would swipe toward and focus the first, then move between them; the
 *   arrow toward the content from the action beside it closes them, and
 *   Escape closes them and puts focus back on the row. Swapped right to
 *   left, as the sides are.
 * - **Hidden actions.** A side's actions are `inert` until it opens, so Tab
 *   and screen readers skip buttons nobody can see.
 * - **Touch.** Rows get `touch-action: pan-y` inline unless they have an
 *   inline value, so a finger swipes across while the list still scrolls.
 *
 * Beyond UI SDK: `onOpenChange` reports each change with its details, the
 * start and end actions are two item parts rather than one with a side,
 * and Escape and a cancelled pointer put the row back rather than settle
 * it. React Aria and Cube UI Kit have no swipe actions to compare with.
 */

import { createVelocityTracker, rubberBand } from '../gesture/gesture';
import type { ChangeOptions, ChangeReason } from '../runtime';
import { changeOf } from './change';
import { createDrag } from './drag';
import { isComposing } from './events';
import { focusableWalker } from './focusable';
import { isRtl } from './locale';
import { isTextEntry } from './shortcuts';
import type {
  DomItemHandlers,
  DomKeyedPartProps,
  DomPartProps,
  InteractionContext,
} from './types';
import { mergeHandlers } from './types';

/** How far a press moves before it swipes, and how fast a release is a flick (px/ms). */
const SLOP = 8;
const FLICK = 0.3;

/**
 * The side of a row its actions sit on: `start` actions show when the row
 * swipes toward the end, left to right in English.
 */
export type SwipeSide = 'start' | 'end';

/** The row whose actions show, and on which side. */
export interface SwipeOpen {
  readonly key: string;
  readonly side: SwipeSide;
}

/** A row a pointer swipes. */
export interface SwipeDraft {
  readonly key: string;
  /** How far the row has moved, in px, positive to the right. */
  readonly x: number;
  /** The side whose actions show. */
  readonly side: SwipeSide;
  /** Whether letting go now runs the action of `onFullSwipe`. */
  readonly isFull: boolean;
}

/**
 * What settles a row: `createSpring()` of `@uniaria/core/motion` returns
 * one. Passed in, so a page without springs doesn't load them.
 */
export interface SwipeSpring {
  set(values: { readonly x: number }): void;
  to(
    values: { readonly x: number },
    options?: { readonly velocity?: { readonly x?: number } },
  ): void;
  value(name: 'x'): number;
  readonly settled: Promise<void>;
  cancel(): void;
}

/** What swipe actions need of `setup()`'s context. */
export interface SwipeActionsContext extends InteractionContext {
  itemElement(part: string, key: string): unknown;
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
  invalidateItems(keys?: Iterable<string>): void;
}

export interface SwipeActionsOptions {
  /** The row part: what a press swipes and the keys go to. */
  readonly row: string;
  /** The part inside each row that moves aside. */
  readonly content: string;
  /** The part holding a row's `start` actions, under the content. */
  readonly startActions?: string;
  /** The part holding a row's `end` actions, under the content. */
  readonly endActions?: string;
  /** A row that can't be swiped or opened. */
  isDisabled?(key: string): boolean;
  /**
   * Runs a side's action when a swipe is let go past `fullSwipe()` of the
   * row's width. Return `false` to refuse, and the row settles as after a
   * shorter swipe. Without it, a row resists past its actions.
   */
  onFullSwipe?(key: string, side: SwipeSide, event: Event): boolean | void;
  /** How far across the row a full swipe goes, as a share of its width; 0.6. */
  fullSwipe?(): number;
  /**
   * Makes the spring that settles a row's content, as
   * `(content) => createSpring(content, { response: 0.35, dampingRatio: 0.85 })`.
   * Then place the content with `translate: var(--swipe-x)`, and without a
   * CSS transition on it.
   */
  spring?(content: HTMLElement): SwipeSpring;
  /** Hears the open row change, with why: `drag`, `navigation`, `escape`, `outside`, `press` or `action`. */
  onOpenChange?(open: SwipeOpen | null, change: ChangeOptions): void;
}

export interface SwipeActions {
  /** The row whose actions show, or `null`. */
  open(): SwipeOpen | null;
  /** The row a pointer swipes now, or `null`. */
  draft(): SwipeDraft | null;
  /** How far a row has moved, in px, positive to the right. */
  offset(key: string): number;
  /**
   * A row's props: its pointer, key and click handlers. Pass the row's
   * other handlers in, so a key or a tap the row takes doesn't reach them,
   * and a swipe ends their press with their `dragstart`.
   */
  rowProps(key: string, handlers?: DomItemHandlers): DomKeyedPartProps;
  /**
   * The content's props: `--swipe-x`, `data-swipe` (the side that shows),
   * `data-swiping` while a pointer moves it and `data-full` while letting
   * go would run the action of `onFullSwipe`.
   */
  contentProps(key: string): DomPartProps;
  /** A side's actions' props: `data-side`, and `inert` until that side opens. */
  actionsProps(key: string, side: SwipeSide): DomPartProps;
  /**
   * Opens a row's actions on a side, closing any other row's, and with
   * `shouldFocus` focuses the first action. Returns whether it opened: not
   * for a disabled row, or a side without actions.
   */
  show(
    key: string,
    side: SwipeSide,
    options?: {
      readonly shouldFocus?: boolean;
      readonly change?: ChangeOptions;
    },
  ): boolean;
  /**
   * Closes the open row, and with `shouldFocus` focuses the row, as Escape
   * does. Returns whether a row was open.
   */
  close(options?: {
    readonly shouldFocus?: boolean;
    readonly change?: ChangeOptions;
  }): boolean;
  /** Ends a swipe and puts the row back. */
  cancel(): void;
}

interface Shown extends SwipeOpen {
  /** Its offset, measured as it opened. */
  readonly x: number;
}

interface Press {
  readonly key: string;
  /** Where the row started: its open offset, or 0. */
  readonly from: number;
  readonly before: Shown | null;
  /** A tap on an open row's content closes it. */
  readonly closesOnTap: boolean;
}

export function createSwipeActions(
  ctx: SwipeActionsContext,
  options: SwipeActionsOptions,
): SwipeActions {
  const shown = ctx.state<Shown | null>(null);
  const draft = ctx.state<SwipeDraft | null>(null);
  const tracker = createVelocityTracker();
  /** The press the drag took. */
  let pressed: Press | null = null;
  /** A press being offered to the drag, until it takes or leaves it. */
  let offered: Press | null = null;
  /** A tap that closed an open row, whose click stays with it. */
  let tapped: string | null = null;
  let offOutside: (() => void) | null = null;

  const row = (key: string) =>
    (ctx.itemElement(options.row, key) as HTMLElement | null) ?? null;
  const actionsPart = (side: SwipeSide) =>
    side === 'start' ? options.startActions : options.endActions;
  const actions = (key: string, side: SwipeSide) => {
    const part = actionsPart(side);
    return part
      ? ((ctx.itemElement(part, key) as HTMLElement | null) ?? null)
      : null;
  };
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  const isRowRtl = (key: string) => isRtl(row(key));
  /** Which way a side's actions push the row: `start` to the right, left to right. */
  const sign = (key: string, side: SwipeSide) =>
    (side === 'start') !== isRowRtl(key) ? 1 : -1;
  const sideOf = (key: string, x: number): SwipeSide =>
    x > 0 !== isRowRtl(key) ? 'start' : 'end';
  const width = (key: string, side: SwipeSide) =>
    actions(key, side)?.getBoundingClientRect().width ?? 0;
  const buttons = (key: string, side: SwipeSide) => {
    const element = actions(key, side);
    if (!element) return [];
    const walker = focusableWalker(element);
    const list: HTMLElement[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      list.push(node as HTMLElement);
    }
    return list;
  };

  const offset = (key: string) => {
    const current = draft.get();
    if (current?.key === key) return current.x;
    const open = shown.get();
    return open?.key === key ? open.x : 0;
  };

  /** The springs of the rows on their way. */
  const springs = new Map<string, SwipeSpring>();

  /** Where a row shows now, which a spring may still be moving. */
  const showing = (key: string) => springs.get(key)?.value('x') ?? offset(key);

  /** Settles a row that showed at `from` where it is now, if a spring does. */
  const settle = (key: string, from: number, speed?: number) => {
    const content = ctx.itemElement(options.content, key) as HTMLElement | null;
    const to = offset(key);
    let spring = springs.get(key);
    if (!options.spring || !content || (from === to && !spring)) return;
    if (!spring) {
      springs.set(key, (spring = options.spring(content)));
      spring.set({ x: from });
    }
    spring.to({ x: to }, speed === undefined ? {} : { velocity: { x: speed } });
    const { settled } = spring;
    void settled.then(() => {
      // Sent elsewhere meanwhile, or caught: not this one's to end.
      if (springs.get(key) === spring && spring.settled === settled) {
        release(key);
      }
    });
  };

  /** Hands a row back to `--swipe-x`. */
  const release = (key: string) => {
    springs.get(key)?.cancel();
    springs.delete(key);
  };

  const invalidate = (...keys: (string | undefined)[]) =>
    ctx.invalidateItems(keys.filter((key) => key !== undefined));

  const setDraft = (next: SwipeDraft | null) => {
    const previous = draft.get();
    draft.set(next);
    invalidate(next?.key, previous?.key);
  };

  const listenOutside = (next: Shown | null) => {
    offOutside?.();
    offOutside = null;
    const doc = next ? row(next.key)?.ownerDocument : undefined;
    if (!next || !doc) return;
    // A press anywhere but the open row closes it; a second finger while
    // one swipes doesn't.
    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      if (row(next.key)?.contains(event.target as Node)) return;
      ctx.batch(() => setShown(null, changeOf('outside', event)));
    };
    doc.addEventListener('pointerdown', onPointerDown, true);
    offOutside = () =>
      doc.removeEventListener('pointerdown', onPointerDown, true);
  };

  const setShown = (
    next: Shown | null,
    change: ChangeOptions,
    speed?: number,
  ) => {
    const previous = shown.get();
    const swiped = draft.get()?.key;
    const moved = new Map(
      [swiped, previous?.key, next?.key]
        .filter((key) => key !== undefined)
        .map((key) => [key, showing(key)]),
    );
    shown.set(next);
    if (draft.get()) setDraft(null);
    for (const [key, from] of moved) {
      settle(key, from, key === swiped ? speed : undefined);
    }
    invalidate(next?.key, previous?.key);
    listenOutside(next);
    const isSame = previous?.key === next?.key && previous?.side === next?.side;
    if (!isSame) {
      options.onOpenChange?.(
        next ? { key: next.key, side: next.side } : null,
        change,
      );
    }
  };

  const open = (key: string, side: SwipeSide, change: ChangeOptions) => {
    const room = width(key, side);
    if (!room || isDisabled(key)) return false;
    setShown({ key, side, x: sign(key, side) * room }, change);
    return true;
  };

  const focusAfterFlush = (target: () => HTMLElement | null | undefined) => {
    ctx.afterFlush(() => target()?.focus());
  };

  const place = (press: Press, dx: number, rowWidth: number) => {
    const { key } = press;
    const raw = press.from + dx;
    const side = sideOf(key, raw);
    const room = width(key, side);
    const canRunFull = !!options.onFullSwipe && room > 0;
    // Past its actions a row moves on toward a full swipe, or resists.
    const limit = canRunFull ? rowWidth : room;
    const past = Math.abs(raw) - limit;
    const x =
      past > 0 ? Math.sign(raw) * (limit + rubberBand(past, rowWidth)) : raw;
    const share = options.fullSwipe?.() ?? 0.6;
    setDraft({
      key,
      x,
      side,
      isFull: canRunFull && Math.abs(raw) >= rowWidth * share,
    });
  };

  let rowWidth = 1;
  /** Each row's other handlers, for the `dragstart` that ends a press. */
  const innerHandlers = new Map<string, DomItemHandlers>();

  const drag = createDrag(ctx, {
    element: () => {
      const press = offered ?? pressed;
      return press ? row(press.key) : null;
    },
    threshold: SLOP,
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    shouldStart: (event) => {
      const press = offered;
      if (!press || draft.get() || isDisabled(press.key)) return false;
      const target = event.composedPath?.()[0] ?? event.target;
      if (event.defaultPrevented || isTextEntry(target)) return false;
      const before = press.before;
      // A press on the open actions is a press on one of them.
      if (
        before?.key === press.key &&
        actions(press.key, before.side)?.contains(target as Node)
      ) {
        return false;
      }
      const isTaken =
        press.from !== 0 ||
        width(press.key, 'start') > 0 ||
        width(press.key, 'end') > 0;
      if (isTaken) pressed = press;
      return isTaken;
    },
    onDragStart: (detail) => {
      // A press that moves up or down first is a scroll, not a swipe.
      if (!pressed || Math.abs(detail.offsetY) >= Math.abs(detail.offsetX)) {
        return false;
      }
      tapped = null;
      // Caught on its way, a row follows from where it shows.
      pressed = { ...pressed, from: showing(pressed.key) };
      release(pressed.key);
      // A press on the row ends without pressing, as when the browser's
      // own drag takes over.
      innerHandlers
        .get(pressed.key)
        ?.dragstart?.(detail.event as unknown as DragEvent, pressed.key);
      rowWidth = row(pressed.key)?.getBoundingClientRect().width || 1;
      tracker.reset();
      tracker.add(detail.event.timeStamp, detail.x);
      place(pressed, detail.offsetX, rowWidth);
      return true;
    },
    onDrag: (detail) => {
      if (!pressed || !draft.get()) return;
      tracker.add(detail.event.timeStamp, detail.x);
      place(pressed, detail.offsetX, rowWidth);
    },
    onDragEnd: (detail) => {
      const press = pressed;
      pressed = null;
      tapped = null;
      const current = draft.get();
      if (!press || !current) return;
      const change = changeOf('drag', detail.event);
      if (detail.isCanceled) {
        // Escape, or the browser took the pointer: back as it was.
        setDraft(null);
        settle(press.key, current.x);
        return;
      }
      const speed = tracker.velocity(detail.event.timeStamp);
      if (isDisabled(press.key)) return setShown(null, change, speed);
      const { x, side, isFull } = current;
      if (
        isFull &&
        options.onFullSwipe?.(press.key, side, detail.event as Event) !== false
      ) {
        return setShown(null, change, speed);
      }
      const room = width(press.key, side);
      // A flick decides whichever way it went; otherwise past half the
      // actions stays open.
      const isOpening =
        Math.abs(speed) >= FLICK
          ? Math.sign(speed) === Math.sign(x)
          : Math.abs(x) >= room / 2;
      if (isOpening && room && x) {
        setShown(
          { key: press.key, side, x: sign(press.key, side) * room },
          change,
          speed,
        );
      } else {
        setShown(null, change, speed);
      }
    },
  });

  // Stopping mid-swipe puts the row back; the open row stays open.
  ctx.effect(() => {
    listenOutside(shown.get());
    return () => {
      drag.cancel();
      pressed = null;
      if (draft.get()) setDraft(null);
      for (const key of [...springs.keys()]) release(key);
      offOutside?.();
      offOutside = null;
    };
  });

  if (options.spring) {
    ctx.itemEffect(options.content, (key) => () => release(key));
  }

  // A finger swipes a row across while the list still scrolls.
  ctx.itemEffect(options.row, (_key, node) => {
    const target = node as HTMLElement;
    if (target.style.touchAction !== '') return;
    target.style.touchAction = 'pan-y';
    return () => {
      if (target.style.touchAction === 'pan-y') {
        target.style.removeProperty('touch-action');
      }
    };
  });

  const show: SwipeActions['show'] = (
    key,
    side,
    { shouldFocus, change } = {},
  ) => {
    if (!open(key, side, change ?? { reason: 'action' })) return false;
    if (shouldFocus) focusAfterFlush(() => buttons(key, side)[0]);
    return true;
  };

  const close: SwipeActions['close'] = ({ shouldFocus, change } = {}) => {
    const current = shown.get();
    if (!current) return false;
    setShown(null, change ?? { reason: 'action' });
    if (shouldFocus) focusAfterFlush(() => row(current.key));
    return true;
  };

  const onPointerDown = (key: string, event: PointerEvent) => {
    // A second finger neither swipes a row nor taps one closed.
    if (!event.isPrimary && event.pointerType !== 'mouse') return;
    const before = shown.get();
    const isOpen = before?.key === key;
    const target = event.composedPath?.()[0] ?? event.target;
    const press: Press = {
      key,
      from: isOpen ? before.x : 0,
      before,
      closesOnTap:
        isOpen && !actions(key, before.side)?.contains(target as Node),
    };
    offered = press;
    try {
      drag.handlers.pointerdown?.(event as never);
    } finally {
      offered = null;
    }
    // After the drag ended a stale one of its own, which forgets taps.
    tapped = press.closesOnTap ? key : null;
  };

  const onKeyDown = (key: string, event: KeyboardEvent): boolean => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      isComposing(event) ||
      isTextEntry(event.composedPath?.()[0] ?? event.target)
    ) {
      return false;
    }
    const current = shown.get()?.key === key ? shown.get() : null;
    const reason = (name: ChangeReason) => changeOf(name, event);
    if (event.key === 'Escape') {
      if (!current) return false;
      event.preventDefault();
      return close({ shouldFocus: true, change: reason('escape') });
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return false;
    // Left would swipe the row left, showing the actions on its right.
    const dx = event.key === 'ArrowRight' ? 1 : -1;
    if (!current) {
      if (
        !show(key, sideOf(key, dx), {
          shouldFocus: true,
          change: reason('navigation'),
        })
      ) {
        return false;
      }
      event.preventDefault();
      return true;
    }
    event.preventDefault();
    const list = buttons(key, current.side);
    const index = list.indexOf(event.target as HTMLElement);
    const towardContent = dx === sign(key, current.side);
    const next = index === -1 ? 0 : index + (isRowRtl(key) ? -dx : dx);
    if (index === -1 ? towardContent : next < 0 || next >= list.length) {
      // The content lies the way the row moved: heading there closes.
      if (towardContent) {
        close({ shouldFocus: true, change: reason('navigation') });
      }
      return true;
    }
    list[next]?.focus();
    return true;
  };

  return {
    open: () => {
      const current = shown.get();
      return current ? { key: current.key, side: current.side } : null;
    },
    draft: () => draft.get(),
    offset,
    rowProps(key, handlers = {}) {
      innerHandlers.set(key, handlers);
      const { keydown, click, ...rest } = handlers;
      return {
        key,
        attrs: {},
        on: {
          ...mergeHandlers(
            { pointerdown: (event) => onPointerDown(key, event) },
            rest,
          ),
          keydown: (event) => {
            if (onKeyDown(key, event)) return;
            keydown?.(event, key);
          },
          click: (event) => {
            // A tap on an open row's content closes it, and only that.
            if (tapped === key && shown.get()?.key === key) {
              tapped = null;
              event.preventDefault();
              // The row's press waits for this click and would click by
              // itself without it: end it without pressing, as a swipe does.
              handlers.dragstart?.(event as unknown as DragEvent, key);
              close({ change: changeOf('press', event) });
              return;
            }
            click?.(event, key);
          },
        },
      };
    },
    contentProps(key) {
      const current = draft.get();
      const isSwiping = current?.key === key;
      const x = offset(key);
      return {
        attrs: {
          'data-swipe': x ? sideOf(key, x) : undefined,
          'data-swiping': isSwiping ? '' : undefined,
          'data-full': isSwiping && current.isFull ? '' : undefined,
        },
        style: { '--swipe-x': x ? `${x}px` : undefined },
      };
    },
    actionsProps(key, side) {
      const current = shown.get();
      const isShown = current?.key === key && current.side === side;
      return {
        attrs: { 'data-side': side, inert: isShown ? undefined : '' },
      };
    },
    show,
    close,
    cancel: () => drag.cancel(),
  };
}
