/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/direct-manipulation/move.ts):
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
 * Moving items in two dimensions (issue #123): cards on a board, nodes on
 * a canvas, windows on a desktop. UI SDK's `createMove`, on `createDrag`.
 *
 * - **Pointer.** A press on an item that moves 3 px drags it, or every item
 *   of its `group()`, through a draft offset the item parts get as
 *   `--move-x` and `--move-y`, which the binder writes straight to the
 *   elements, so a drag renders nothing. The drop asks for every position
 *   at once, through `onMove()`, with the reason `drag`; Escape puts the
 *   items back. The click after a drag is prevented (`createDrag`).
 * - **Keyboard.** Alt with an arrow nudges the focused item's group a
 *   `step()`, Shift too a `largeStep()`, with the reason `step`; plain
 *   arrows stay with the roving focus. Arrows are physical, as positions
 *   are. A key pressed in a text field inside the item is left to it.
 * - **Landing.** A drop or a nudge lands on the `step()` grid (whole units
 *   for 0, as in `createResize`) and inside `bounds()`. The draft and a
 *   nudge stay inside the bounds for the whole group, so nothing jumps back
 *   as it drops and a group at a bound keeps its gaps; both leave out the
 *   group's keys `positions()` lacks. A call from code (`moveBy`,
 *   `moveTo`) lands where it asks, each item inside its bounds.
 * - **Snapping.** `snap()` may pull the draft onto something near and say
 *   which guides to draw; the drop still lands on the grid.
 * - **Touch.** Items, or their `handle` parts, get `touch-action: none`
 *   inline unless they have an inline value, so a finger drags instead of
 *   scrolling.
 * - **Announcements.** Each move is announced (`moveMessage`, English, or
 *   `message()`), since nothing else tells a screen reader where it went.
 * - **Scrolling.** Near a scroller's edge, a drag scrolls it
 *   (`createAutoScroll`), and the draft grows by how far the content around
 *   the pressed item went, so the items stay under a pointer at rest.
 *
 * Resizing boxes is `createResize`. Not built: a floating preview.
 */

import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { createAutoScroll, scrolledAround } from './auto-scroll';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { isComposing } from './events';
import { isTextEntry } from './shortcuts';
import type {
  DomHandlers,
  DomItemHandlers,
  DomKeyedPartProps,
  DomPartProps,
  InteractionContext,
} from './types';
import { mergeHandlers } from './types';

/** What a move needs of `setup()`'s context. */
export interface MoveContext extends InteractionContext {
  itemElement(part: string, key: string): unknown;
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
  invalidateItems(keys?: Iterable<string>): void;
  watchItems<T>(
    read: () => T,
    keys?: (value: T, previous: T) => Iterable<string>,
  ): void;
}

/** Where an item is, in the units your positions use, usually CSS pixels. */
export interface MovePoint {
  readonly x: number;
  readonly y: number;
}

/** A box an item's position stays inside. */
export interface MoveBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** A line a dragged item lines up with, for a guide drawn while it holds. */
export interface SnapGuide {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

/** The items a pointer drags, and how far. */
export interface MoveDraft {
  readonly keys: readonly string[];
  readonly dx: number;
  readonly dy: number;
  /** The lines `snap()` says the items line up with now. */
  readonly guides?: readonly SnapGuide[];
}

/** A move, for the message screen readers hear. */
export interface MoveMessage {
  /** The keys that moved. */
  readonly keys: readonly string[];
  /** What the first is called: `label(key)`, else its text. */
  readonly label: string;
  /** Where the first is now. */
  readonly at: MovePoint;
}

export interface MoveOptions {
  /** The item part. */
  readonly item: string;
  /**
   * A part inside each item to drag it by, rather than the whole item. It
   * gets `touch-action: none` in the item's place.
   */
  readonly handle?: string;
  /** Every item's position now, by key. */
  positions(): Readonly<Record<string, MovePoint>>;
  /**
   * Asks for new positions, once per drop or nudge. Pass `change` on to a
   * bindable's `set()`:
   * `(positions, change) => ctx.props.positions.set(positions, change)`.
   * Cancelling it refuses the change: `change.cancel()` here, or the
   * bindable's owner cancelling the details it got. A controlled value
   * that arrives on the next render isn't a refusal.
   */
  onMove(
    positions: Readonly<Record<string, MovePoint>>,
    change: ChangeDetails,
  ): void;
  /** The keys that move with `key`, like the selection; `key` alone by default. */
  group?(key: string): Iterable<string>;
  /** An item that can't be moved by the user. */
  isDisabled?(key: string): boolean;
  /** The grid a drop or a nudge lands on, and how far Alt with an arrow moves; 1. */
  step?(): number;
  /** How far Alt with Shift and an arrow moves; ten steps. */
  largeStep?(): number;
  /** Screen pixels per unit of position, like a canvas's zoom, so a drag keeps up with the pointer; 1. */
  scale?(): number;
  /** The box an item's position stays inside, like the board's size less the card's. */
  bounds?(key: string): MoveBounds | undefined;
  /**
   * Changes how far a drag moves its items, to pull them onto something
   * near, like another item's edge. Return the offset to use, and the
   * guides to show. `details.event` is the pointer move, to read a held
   * key from, like Alt to place freely.
   */
  snap?(
    offset: { readonly dx: number; readonly dy: number },
    details: { readonly keys: readonly string[]; readonly event: PointerEvent },
  ): { dx: number; dy: number; guides?: readonly SnapGuide[] };
  /**
   * Hears the draft as a drag starts, on every step, and `null` as it
   * ends, before the drop asks for the positions: for something outside to
   * follow the drag, like another person's screen.
   */
  onDraftChange?(draft: MoveDraft | null): void;
  /** The name screen readers hear for an item; its text by default. */
  label?(key: string): string | undefined;
  /**
   * What screen readers hear after a move, in the page's language;
   * `moveMessage` (English) by default. `''` says nothing.
   */
  message?(message: MoveMessage): string;
  /**
   * How a drag scrolls near a scroller's edge (`createAutoScroll`);
   * `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
}

export interface Move {
  /** What a pointer drags now, or `null`. */
  draft(): MoveDraft | null;
  /** Whether a pointer drags the item, by itself or with its group. */
  isDragging(key: string): boolean;
  /**
   * Each item's props: `data-dragging`, `--move-x` and `--move-y` while it
   * is dragged, and its handlers. Pass the item's other handlers in.
   */
  itemProps(key: string, handlers?: DomItemHandlers): DomKeyedPartProps;
  /** A handle's props. */
  handleProps(key: string): DomPartProps;
  /**
   * Moves items by an offset at once; the reason is `action` by default.
   * Returns `false` when nothing changes or the change is cancelled.
   */
  moveBy(
    keys: Iterable<string>,
    dx: number,
    dy: number,
    change?: ChangeOptions,
  ): boolean;
  /**
   * Moves one item to a point at once. Returns `false` when nothing changes
   * or the change is cancelled.
   */
  moveTo(key: string, point: MovePoint, change?: ChangeOptions): boolean;
  /** Ends a drag and puts its items back. */
  cancel(): void;
}

/** The English messages `createMove` announces unless you pass `message`. */
export function moveMessage({ keys, label, at }: MoveMessage): string {
  return `${keys.length > 1 ? `${keys.length} items` : label} moved to ${at.x}, ${at.y}.`;
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/** A multiple of `step`, without the float noise of 0.1 steps. */
function onGrid(value: number, step: number): number {
  return Math.round(Math.round(value / step) * step * 1e6) / 1e6;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createMove(ctx: MoveContext, options: MoveOptions): Move {
  const draft = ctx.state<MoveDraft | null>(null);
  /** The key the drag took a press on, which it moves. */
  let pressed: string | null = null;
  /**
   * The key of a press being offered to the drag, until it takes or leaves
   * it: a second finger, which it leaves, never replaces the first's.
   */
  let offered: string | null = null;

  const element = (key: string) =>
    (ctx.itemElement(options.item, key) as HTMLElement | null) ?? null;
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  // A grid of 0 would put every drop at NaN: it is no grid, as in resize.
  const step = () => options.step?.() || 1;
  const group = (key: string) =>
    [...(options.group?.(key) ?? [key])].filter((each) => !isDisabled(each));
  const label = (key: string) =>
    options.label?.(key) ?? (element(key)?.textContent?.trim() || key);

  // The dragged items' offsets are written again on every step. Invalidated
  // here rather than in a watcher, which doesn't run once the instance has
  // stopped, as when it stops mid-drag.
  const setDraft = (next: MoveDraft | null) => {
    const previous = draft.get();
    draft.set(next);
    ctx.invalidateItems([...(next?.keys ?? []), ...(previous?.keys ?? [])]);
    options.onDraftChange?.(next);
  };

  /** Where `key` lands at `x`, `y`: on the grid, then inside its bounds. */
  const place = (key: string, x: number, y: number, grid: number | null) => {
    const point =
      grid === null ? { x, y } : { x: onGrid(x, grid), y: onGrid(y, grid) };
    const box = options.bounds?.(key);
    if (!box) return point;
    return {
      x: clamp(point.x, box.minX, box.maxX),
      y: clamp(point.y, box.minY, box.maxY),
    };
  };

  /** The offset the whole group can move by and stay inside its bounds. */
  const bounded = (keys: readonly string[], dx: number, dy: number) => {
    const positions = options.positions();
    let [minX, maxX, minY, maxY] = [-Infinity, Infinity, -Infinity, Infinity];
    for (const key of keys) {
      const box = options.bounds?.(key);
      const at = positions[key];
      if (!box || !at) continue;
      minX = Math.max(minX, box.minX - at.x);
      maxX = Math.min(maxX, box.maxX - at.x);
      minY = Math.max(minY, box.minY - at.y);
      maxY = Math.min(maxY, box.maxY - at.y);
    }
    return {
      dx: minX > maxX ? dx : clamp(dx, minX, maxX),
      dy: minY > maxY ? dy : clamp(dy, minY, maxY),
    };
  };

  const commit = (
    keys: readonly string[],
    dx: number,
    dy: number,
    change: ChangeOptions,
    grid: number | null,
  ) => {
    const current = options.positions();
    const next: Record<string, MovePoint> = { ...current };
    for (const key of keys) {
      const at = current[key] ?? { x: 0, y: 0 };
      next[key] = place(key, at.x + dx, at.y + dy, grid);
    }
    if (
      keys.every(
        (key) =>
          next[key]!.x === current[key]?.x && next[key]!.y === current[key]?.y,
      )
    ) {
      return false;
    }
    if (!requestChange(change, (asked) => options.onMove(next, asked))) {
      return false;
    }
    const first = keys[0];
    if (first !== undefined) {
      const text = (options.message ?? moveMessage)({
        keys,
        label: label(first),
        at: next[first]!,
      });
      const node = element(first);
      if (text) announce(text, node ? { document: node.ownerDocument } : {});
    }
    return true;
  };

  /** The drag's pointer and scrolling, to place it again as content scrolls. */
  let follow: {
    offsetX: number;
    offsetY: number;
    event: PointerEvent;
    scrollX: number;
    scrollY: number;
    readonly scroll: AutoScroll | null;
  } | null = null;

  const stopFollowing = () => {
    follow?.scroll?.stop();
    follow = null;
  };

  /** Sets the draft for the pointer's offset and the content's scroll. */
  const update = () => {
    const current = draft.get();
    if (!current || !follow) return;
    const scale = options.scale?.() || 1;
    const offset = {
      dx: (follow.offsetX + follow.scrollX) / scale,
      dy: (follow.offsetY + follow.scrollY) / scale,
    };
    const snapped: { dx: number; dy: number; guides?: readonly SnapGuide[] } =
      options.snap?.(offset, { keys: current.keys, event: follow.event }) ??
      offset;
    const { dx, dy } = bounded(current.keys, snapped.dx, snapped.dy);
    setDraft({
      keys: current.keys,
      dx,
      dy,
      ...(snapped.guides ? { guides: snapped.guides } : {}),
    });
  };

  const drag = createDrag(ctx, {
    element: () => {
      const key = offered ?? pressed;
      return key === null ? null : element(key);
    },
    threshold: 3,
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    // A press a control inside the item handled, or one in a text field,
    // where it places the caret, stays theirs.
    shouldStart: (event) => {
      if (
        offered === null ||
        draft.get() !== null ||
        isDisabled(offered) ||
        event.defaultPrevented ||
        isTextEntry(event.composedPath?.()[0] ?? event.target)
      ) {
        return false;
      }
      pressed = offered;
      return true;
    },
    onDragStart: (detail) => {
      // The item the pointer holds, which scrolling follows: the group's
      // first may have no element, like a selected item off the board.
      const held = pressed;
      const keys = held === null ? [] : group(held);
      if (held === null || !keys.length) return false;
      // A press on the item ends without pressing, as when the browser's
      // own drag takes over.
      innerHandlers
        .get(held)
        ?.dragstart?.(detail.event as unknown as DragEvent, held);
      setDraft({ keys, dx: 0, dy: 0 });
      const settings = options.autoScroll;
      const node = element(held);
      follow = {
        offsetX: 0,
        offsetY: 0,
        event: detail.event as PointerEvent,
        scrollX: 0,
        scrollY: 0,
        scroll:
          settings === false || !node
            ? null
            : createAutoScroll({
                ...settings,
                document: node.ownerDocument,
                ignore: () => element(held),
                onScroll: ({ scrolled }) => {
                  if (!follow) return;
                  const moved = scrolledAround(element(held), scrolled);
                  follow.scrollX = moved.x;
                  follow.scrollY = moved.y;
                  ctx.batch(update);
                },
              }),
      };
      return true;
    },
    onDrag: (detail) => {
      if (!follow) return;
      follow.offsetX = detail.offsetX;
      follow.offsetY = detail.offsetY;
      follow.event = detail.event as PointerEvent;
      follow.scroll?.update(detail.x, detail.y);
      update();
    },
    onDragEnd: (detail) => {
      pressed = null;
      stopFollowing();
      const current = draft.get();
      if (!current) return;
      setDraft(null);
      const positions = options.positions();
      const keys = current.keys.filter((key) => key in positions);
      if (detail.isCanceled || (!current.dx && !current.dy) || !keys.length) {
        return;
      }
      commit(
        keys,
        current.dx,
        current.dy,
        changeOf('drag', detail.event),
        step(),
      );
    },
  });

  // Stopping mid-drag puts the items back.
  ctx.effect(() => () => {
    drag.cancel();
    stopFollowing();
    pressed = null;
    if (draft.get()) setDraft(null);
  });

  // A finger on an item, or its handle, drags it rather than scrolling.
  ctx.itemEffect(options.handle ?? options.item, (_key, node) => {
    const target = node as HTMLElement;
    if (target.style.touchAction !== '') return;
    target.style.touchAction = 'none';
    return () => {
      if (target.style.touchAction === 'none') {
        target.style.removeProperty('touch-action');
      }
    };
  });

  const onPointerDown = (key: string, event: PointerEvent) => {
    offered = key;
    try {
      drag.handlers.pointerdown?.(event as never);
    } finally {
      offered = null;
    }
  };

  const onKeyDown = (key: string, event: KeyboardEvent) => {
    const direction = ARROWS[event.key];
    if (
      !direction ||
      !event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.defaultPrevented ||
      isComposing(event) ||
      isDisabled(key) ||
      isTextEntry(event.composedPath?.()[0] ?? event.target)
    ) {
      return;
    }
    event.preventDefault();
    const by = event.shiftKey ? (options.largeStep?.() ?? step() * 10) : step();
    // A key the group names that has no position, like one deleted while
    // selected, stays out, as on a drop, rather than appearing at 0, 0.
    const positions = options.positions();
    const keys = group(key).filter((each) => each in positions);
    if (!keys.length) return;
    // The whole group stops at a bound, as a drag's draft does, rather
    // than each item alone, which would close the gaps between them.
    const { dx, dy } = bounded(keys, direction[0] * by, direction[1] * by);
    commit(keys, dx, dy, changeOf('step', event), step());
  };

  /** Each item's other handlers, for the `dragstart` that ends a press. */
  const innerHandlers = new Map<string, DomItemHandlers>();
  const handleHandlers = new Map<string, DomHandlers>();

  const isDragging = (key: string) => draft.get()?.keys.includes(key) ?? false;

  return {
    draft: () => draft.get(),
    isDragging,
    itemProps(key, handlers = {}) {
      innerHandlers.set(key, handlers);
      const current = draft.get();
      const dragging = current?.keys.includes(key) ?? false;
      const { keydown, ...rest } = handlers;
      return {
        key,
        attrs: { 'data-dragging': dragging ? '' : undefined },
        style: {
          '--move-x': dragging ? `${current!.dx}px` : undefined,
          '--move-y': dragging ? `${current!.dy}px` : undefined,
        },
        on: {
          ...mergeHandlers(
            options.handle
              ? {}
              : { pointerdown: (event) => onPointerDown(key, event) },
            rest,
          ),
          keydown: (event) => {
            const wasPrevented = event.defaultPrevented;
            onKeyDown(key, event);
            if (event.defaultPrevented && !wasPrevented) return;
            keydown?.(event, key);
          },
        },
      };
    },
    handleProps(key) {
      let on = handleHandlers.get(key);
      if (!on) {
        on = {
          pointerdown: (event) => onPointerDown(key, event),
        } satisfies DomHandlers;
        handleHandlers.set(key, on);
      }
      return { attrs: {}, on };
    },
    moveBy: (keys, dx, dy, change = { reason: 'action' }) =>
      commit([...keys], dx, dy, change, null),
    moveTo(key, point, change = { reason: 'action' }) {
      const at = options.positions()[key] ?? { x: 0, y: 0 };
      return commit([key], point.x - at.x, point.y - at.y, change, null);
    },
    cancel: () => drag.cancel(),
  };
}
