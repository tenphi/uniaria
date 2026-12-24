/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/direct-manipulation/resize.ts):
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
 * Resizing boxes by their edges and corners (issue #123): a crop on an
 * image, a window on a desktop, a widget on a dashboard. UI SDK's
 * `createResize`, on `createDrag`.
 *
 * - **Placement.** Each box part carries `--resize-x`, `--resize-y`,
 *   `--resize-width` and `--resize-height` in pixels, from its box, or from
 *   the draft while a pointer drags it. The binder writes them straight to
 *   the element, so one CSS rule places every box and a drag renders
 *   nothing.
 * - **Pointer.** A press on a handle that moves 3 px drags its edges, and
 *   one on the box itself moves it (`allowsMove()`). Shift on a corner
 *   keeps the ratio the box started with, unless `aspect()` sets one. The
 *   drop asks for the boxes once, through `onResize()`, with the reason
 *   `drag`, unless `boxes()` lost the box mid-drag; Escape puts the box
 *   back. `draw()` pulls a new box out of a press on empty space.
 * - **Keyboard.** Arrows on a focused handle move its edges a `step()`,
 *   Shift a `largeStep()`; an edge handle answers along its own axis only,
 *   but for two: Right and Left on the bottom edge, and Up and Down on the
 *   left one, make the box larger and smaller, for VoiceOver (see
 *   `ORIENTATIONS`).
 *   On an edge handle, Home and End take the box to its smallest and
 *   largest size, as on a slider, and Page Up and Page Down move the edge
 *   a `largeStep()`. Alt with an arrow on the box moves it, as on
 *   `createMove`'s items. The reason is `step`. Arrows are physical, as
 *   positions are.
 * - **Landing.** A drop or a key puts the edges it moved on the `step()`
 *   grid, then inside the limits (`min()`, `max()`, `bounds()`,
 *   `aspect()`), so a box never lands outside them. A call from code
 *   (`resizeTo`, `resizeBy`) lands where it asks, inside the limits.
 * - **Assistive technology.** Edge and corner handles are sliders, as in
 *   UI SDK's image cropper, so a screen reader in browse mode passes the
 *   arrows on: the value is the width (the height on `n` and `s`), with
 *   the size as its text. Their value follows the committed box, not the
 *   draft, so a drag is heard once. A move, a drawn box and a call from
 *   code are announced (`resizeMessage`, English, or `message()`), since
 *   no focused slider speaks for them.
 * - **Touch.** Handles, and boxes that move, get `touch-action: none`
 *   inline unless they have an inline value.
 * - **Scrolling.** Near a scroller's edge, a drag scrolls it
 *   (`createAutoScroll`), and the draft follows the content, a drawing
 *   surface's own included.
 *
 * Where it differs from UI SDK: the box is placed by custom properties
 * the binder always writes, not an inline `left` and `top`; a drop or a
 * key lands the moved edges on the grid and inside the limits again,
 * rather than rounding the whole box; handles are sliders and carry no
 * cursor (styling is the consumer's: `resizeCursors` lists them); and
 * `isDisabled()` stops the user only, as on `createMove`, so code can
 * still resize. React Aria has no box resizing.
 */

import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { createAutoScroll, scrolledAround } from './auto-scroll';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { isComposing } from './events';
import type { MoveContext, SnapGuide } from './move';
import { isTextEntry } from './shortcuts';
import type {
  DomHandlers,
  DomItemHandlers,
  DomKeyedPartProps,
  DomPartProps,
} from './types';
import { mergeHandlers } from './types';

/** What a resize needs of `setup()`'s context: the same as a move's. */
export type ResizeContext = MoveContext;

/** Where a box sits and how big it is, in the units your boxes use, usually CSS pixels. */
export interface ResizeBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The edge or corner a handle drags, by compass point, or `move` for the whole box. */
export type ResizeHandle =
  'n' | 'e' | 's' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'move';

/** A width and a height. */
export interface ResizeSize {
  readonly width: number;
  readonly height: number;
}

/** An area a box stays inside, by its edges. */
export interface ResizeBounds {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** The limits `resizeBox` keeps a box within. */
export interface ResizeLimits {
  /** The area the box stays inside. */
  readonly bounds?: ResizeBounds;
  /** The smallest it gets; 1 by 1. */
  readonly min?: ResizeSize;
  /** The largest it gets. */
  readonly max?: ResizeSize;
  /** Width over height, kept while it resizes. */
  readonly aspect?: number;
}

/** The box a pointer is changing. */
export interface ResizeDraft {
  readonly key: string;
  readonly handle: ResizeHandle;
  readonly box: ResizeBox;
  /** The lines `snap()` says the box lines up with now. */
  readonly guides?: readonly SnapGuide[];
}

/** A change, for the message screen readers hear. */
export interface ResizeMessage {
  readonly key: string;
  /** What the box is called: `label(key)`, else its `aria-label` or text. */
  readonly label: string;
  readonly handle: ResizeHandle;
  readonly box: ResizeBox;
}

export interface ResizeOptions {
  /** The box part. */
  readonly item: string;
  /** The handle part, an item part keyed by `handleKey()`. */
  readonly handle: string;
  /** The key of a box's handle among the handle part's items; `` `${key}:${handle}` ``. */
  handleKey?(key: string, handle: ResizeHandle): string;
  /** Every box now, by key. */
  boxes(): Readonly<Record<string, ResizeBox>>;
  /**
   * Asks for new boxes, once per drop, key or call. Pass `change` on to a
   * bindable's `set()`: `(boxes, change) => ctx.props.boxes.set(boxes, change)`.
   * Cancelling it refuses the change: `change.cancel()` here, or the
   * bindable's owner cancelling the details it got. A controlled value
   * that arrives on the next render isn't a refusal.
   */
  onResize(
    boxes: Readonly<Record<string, ResizeBox>>,
    change: ChangeDetails,
  ): void;
  /** A box the user can't resize or move. */
  isDisabled?(key: string): boolean;
  /** Whether a press on the box, or Alt with an arrow, moves it; `true`. */
  allowsMove?(key: string): boolean;
  /** The smallest a box gets; 1 by 1. */
  min?(key: string): ResizeSize | undefined;
  /** The largest a box gets. */
  max?(key: string): ResizeSize | undefined;
  /** The area a box stays inside, like the image under a crop. */
  bounds?(key: string): ResizeBounds | undefined;
  /**
   * Width over height to keep, like `16 / 9`. Without one, Shift on a
   * corner keeps the ratio the box had as the drag started.
   */
  aspect?(key: string): number | undefined;
  /** The grid a drop or a key lands on, and how far an arrow moves; 1. */
  step?(): number;
  /** How far Shift with an arrow, or a Page key, moves; ten steps. */
  largeStep?(): number;
  /** Screen pixels per unit, like a canvas's zoom, so an edge keeps up with the pointer; 1. */
  scale?(): number;
  /**
   * Changes the box a drag makes on every step, to pull its edges onto
   * something near, like another box's edge. It gets the box inside the
   * limits; return the box to use, and the guides to show. `details.event`
   * is the pointer move, to read a held key from, like Alt to size freely.
   */
  snap?(
    box: ResizeBox,
    details: {
      readonly key: string;
      readonly handle: ResizeHandle;
      readonly event: PointerEvent;
    },
  ): ResizeBox & { readonly guides?: readonly SnapGuide[] };
  /**
   * Hears the draft as a drag starts, on every step, and `null` as it
   * ends, before the drop asks for the boxes: for something outside to
   * follow the drag, like another person's screen.
   */
  onDraftChange?(draft: ResizeDraft | null): void;
  /** The name screen readers hear for a box; its `aria-label` or text by default. */
  label?(key: string): string | undefined;
  /**
   * What screen readers hear after a move, a drawn box or a call from
   * code, in the page's language; `resizeMessage` (English) by default.
   * `''` says nothing.
   */
  message?(message: ResizeMessage): string;
  /** A handle's value text, in the page's language; `` `${width} by ${height}` `` by default. */
  valueText?(box: ResizeBox, key: string): string;
  /** A handle's `aria-roledescription`; `'resize handle'`. */
  roleDescription?(): string;
  /**
   * How a drag scrolls near a scroller's edge (`createAutoScroll`);
   * `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
}

export interface Resize {
  /** What a pointer drags now, or `null`. */
  draft(): ResizeDraft | null;
  /** The box as it shows now: the draft's while a pointer drags it, else its own. */
  box(key: string): ResizeBox | null;
  /** Whether a pointer drags the box, by a handle or to move it. */
  isDragging(key: string): boolean;
  /**
   * A box's props: `--resize-x`, `--resize-y`, `--resize-width` and
   * `--resize-height`, `data-dragging` with the handle a pointer drags,
   * and its handlers. Pass the box's other handlers in: a drag ends their
   * press with their `dragstart`.
   */
  itemProps(key: string, handlers?: DomItemHandlers): DomKeyedPartProps;
  /**
   * A handle's props: `data-handle`, `data-dragging` while it drags, and
   * for an edge or a corner the slider's role and values.
   */
  handleProps(key: string, handle: ResizeHandle): DomPartProps;
  /**
   * Sets a box at once, inside the limits; the reason is `action` by
   * default. With `aspect()`, the size that changed more leads and the
   * other follows the ratio. Returns `false` when nothing changes or the
   * change is cancelled.
   */
  resizeTo(key: string, box: ResizeBox, change?: ChangeOptions): boolean;
  /** Moves a handle's edges by an offset, inside the limits, as a key does but off the grid. */
  resizeBy(
    key: string,
    handle: ResizeHandle,
    dx: number,
    dy: number,
    change?: ChangeOptions,
  ): boolean;
  /**
   * Draws a new box under `key` from a press on empty space, once the
   * pointer moves 3 px: the drag pulls a corner out from `at`, the press
   * in box units, Shift keeps it square, and the drop asks for it with the
   * reason `drag`. Call it from the surface's `pointerdown`, with the
   * surface's element: a press a box or a handle took, bubbling on, or one
   * that was prevented, is left alone. Until the drop, the box is only the
   * draft.
   */
  draw(
    event: PointerEvent,
    key: string,
    at: { readonly x: number; readonly y: number },
    element: HTMLElement,
  ): void;
  /** Ends a drag and puts its box back. */
  cancel(): void;
}

/** The English messages `createResize` announces unless you pass `message`. */
export function resizeMessage({ label, handle, box }: ResizeMessage): string {
  return handle === 'move'
    ? `${label} moved to ${box.x}, ${box.y}.`
    : `${label} resized to ${box.width} by ${box.height}.`;
}

/** The cursor that shows what each handle does, for the consumer's CSS. */
export const resizeCursors: Readonly<Record<ResizeHandle, string>> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
  move: 'move',
};

const HANDLES: readonly ResizeHandle[] = [
  'n',
  'e',
  's',
  'w',
  'ne',
  'nw',
  'se',
  'sw',
  'move',
];

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/**
 * Which way an edge handle says it moves. WebKit turns VoiceOver's "more"
 * into an arrow key: Up for a slider that says it is vertical, Right for any
 * other. The bottom edge doesn't say it, and the left one says it though it
 * moves sideways, or "more" would make the box smaller (owner, 2026-12-24,
 * #530).
 */
const ORIENTATIONS: Partial<Record<ResizeHandle, 'horizontal' | 'vertical'>> = {
  n: 'vertical',
  e: 'horizontal',
  w: 'vertical',
};

/** The keys an edge handle takes besides the arrows. */
const PAGE_AND_ENDS: Readonly<Record<string, true>> = {
  Home: true,
  End: true,
  PageUp: true,
  PageDown: true,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** A multiple of `step`, without the float noise of 0.1 steps. */
function onGrid(value: number, step: number): number {
  return Math.round(Math.round(value / step) * step * 1e6) / 1e6;
}

const sides = (handle: ResizeHandle) => ({
  west: handle.includes('w'),
  east: handle.includes('e'),
  north: handle.includes('n'),
  south: handle.includes('s'),
});

/**
 * The box a handle makes when its edges move by `dx` and `dy` from `from`,
 * within the limits, as a drag of that handle makes it. `move` moves the
 * whole box inside the bounds.
 */
export function resizeBox(
  from: ResizeBox,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  limits: ResizeLimits = {},
): ResizeBox {
  const area = limits.bounds;
  const left = area?.left ?? -Infinity;
  const top = area?.top ?? -Infinity;
  const right = area?.right ?? Infinity;
  const bottom = area?.bottom ?? Infinity;
  if (handle === 'move') {
    return {
      ...from,
      x: clamp(from.x + dx, left, Math.max(left, right - from.width)),
      y: clamp(from.y + dy, top, Math.max(top, bottom - from.height)),
    };
  }
  const min = limits.min ?? { width: 1, height: 1 };
  const max = limits.max ?? { width: Infinity, height: Infinity };
  const { west, east, north, south } = sides(handle);
  // The edges that stay put, and how far the moving ones may go.
  const anchorX = west ? from.x + from.width : from.x;
  const anchorY = north ? from.y + from.height : from.y;
  const roomX = Math.min(max.width, west ? anchorX - left : right - anchorX);
  const roomY = Math.min(max.height, north ? anchorY - top : bottom - anchorY);
  let width = west ? from.width - dx : east ? from.width + dx : from.width;
  let height = north
    ? from.height - dy
    : south
      ? from.height + dy
      : from.height;
  const ratio = limits.aspect;
  if (ratio) {
    // A corner follows whichever edge moved further; an edge sets the
    // other side. Only the width counts: the height follows it below.
    if ((west || east) && (north || south)) {
      const doesWidthLead =
        from.width && from.height
          ? Math.abs(width / from.width - 1) >=
            Math.abs(height / from.height - 1)
          : width >= height * ratio;
      if (!doesWidthLead) width = height * ratio;
    } else if (!(west || east)) {
      width = height * ratio;
    }
    // An edge grows the other side about the box's middle, so it needs
    // room on both sides of it.
    const middleY = from.y + from.height / 2;
    const middleX = from.x + from.width / 2;
    const fitY =
      north || south
        ? roomY
        : 2 * Math.min(middleY - top, bottom - middleY, max.height / 2);
    const fitX =
      west || east
        ? roomX
        : 2 * Math.min(middleX - left, right - middleX, max.width / 2);
    width = clamp(
      width,
      Math.max(min.width, min.height * ratio),
      Math.min(fitX, fitY * ratio),
    );
    height = width / ratio;
  } else {
    width = clamp(width, min.width, Math.max(min.width, roomX));
    height = clamp(height, min.height, Math.max(min.height, roomY));
  }
  const x = west
    ? anchorX - width
    : east
      ? anchorX
      : from.x + (from.width - width) / 2;
  const y = north
    ? anchorY - height
    : south
      ? anchorY
      : from.y + (from.height - height) / 2;
  return { x, y, width, height };
}

const isSameBox = (a: ResizeBox | undefined, b: ResizeBox | undefined) =>
  a === b ||
  (!!a &&
    !!b &&
    a.x === b.x &&
    a.y === b.y &&
    a.width === b.width &&
    a.height === b.height);

/** What a press would drag: a box's handle, or a new box. */
interface Pressed {
  readonly key: string;
  readonly handle: ResizeHandle;
  readonly element: HTMLElement | null;
  /** The press point, for a box `draw()` pulls out. */
  readonly at?: { readonly x: number; readonly y: number };
}

export function createResize(
  ctx: ResizeContext,
  options: ResizeOptions,
): Resize {
  const draft = ctx.state<ResizeDraft | null>(null);
  /** The press the drag took, on a handle, a box or empty board. */
  let pressed: Pressed | null = null;
  /**
   * A press being offered to the drag, until it takes or leaves it: a
   * second finger, which it leaves, never replaces the first's.
   */
  let offered: Pressed | null = null;
  /** The last events a handle took, so the box around it leaves them. */
  let handlePointer: Event | null = null;
  let handleKey: Event | null = null;
  /** The last press the drag took, so `draw()` leaves it as it bubbles on. */
  let taken: Event | null = null;
  /** Each box's other handlers, for the `dragstart` that ends a press. */
  const boxHandlers = new Map<string, DomItemHandlers>();

  const element = (key: string) =>
    (ctx.itemElement(options.item, key) as HTMLElement | null) ?? null;
  const keyOf = (key: string, handle: ResizeHandle) =>
    options.handleKey?.(key, handle) ?? `${key}:${handle}`;
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  const allowsMove = (key: string) => options.allowsMove?.(key) ?? true;
  const step = () => options.step?.() || 1;
  const largeStep = () => options.largeStep?.() ?? step() * 10;
  const label = (key: string) => {
    const node = element(key);
    return (
      options.label?.(key) ??
      (node?.getAttribute('aria-label') || node?.textContent?.trim() || key)
    );
  };
  const limits = (key: string, aspect?: number): ResizeLimits => {
    const bounds = options.bounds?.(key);
    const min = options.min?.(key);
    const max = options.max?.(key);
    const ratio = options.aspect?.(key) ?? aspect;
    return {
      ...(bounds ? { bounds } : {}),
      ...(min ? { min } : {}),
      ...(max ? { max } : {}),
      ...(ratio ? { aspect: ratio } : {}),
    };
  };
  const handleKeys = (key: string) =>
    HANDLES.map((handle) => keyOf(key, handle));

  const setDraft = (next: ResizeDraft | null) => {
    const previous = draft.get();
    draft.set(next);
    const keys = new Set<string>();
    for (const each of [previous, next]) {
      if (!each) continue;
      keys.add(each.key);
      // The dragged handle's `data-dragging` changes only as a drag starts and ends.
      if (previous?.key !== next?.key || previous?.handle !== next?.handle) {
        keys.add(keyOf(each.key, each.handle));
      }
    }
    ctx.invalidateItems(keys);
    options.onDraftChange?.(next);
  };

  // Handles show the committed box, so they follow every change of it.
  ctx.watch(
    () => options.boxes(),
    (next, previous) => {
      const keys: string[] = [];
      for (const key of new Set([
        ...Object.keys(next),
        ...Object.keys(previous),
      ])) {
        if (!isSameBox(next[key], previous[key])) {
          keys.push(key, ...handleKeys(key));
        }
      }
      if (keys.length) ctx.invalidateItems(keys);
    },
  );

  /**
   * The box `handle` makes from `from` when its edges move by `dx` and
   * `dy`, with the edges it moves on the grid, then inside the limits.
   */
  const settle = (
    key: string,
    from: ResizeBox,
    handle: ResizeHandle,
    dx: number,
    dy: number,
    aspect?: number,
  ) => {
    const grid = step();
    const { west, east, north, south } = sides(handle);
    const edge = (start: number, by: number) =>
      onGrid(start + by, grid) - start;
    const isMove = handle === 'move';
    const moveX =
      isMove || west
        ? edge(from.x, dx)
        : east
          ? edge(from.x + from.width, dx)
          : 0;
    const moveY =
      isMove || north
        ? edge(from.y, dy)
        : south
          ? edge(from.y + from.height, dy)
          : 0;
    return resizeBox(from, handle, moveX, moveY, limits(key, aspect));
  };

  const commit = (
    key: string,
    box: ResizeBox,
    change: ChangeOptions,
    handle: ResizeHandle,
    shouldAnnounce: boolean,
  ) => {
    const current = options.boxes();
    if (isSameBox(current[key], box)) return false;
    const boxes = { ...current, [key]: box };
    if (!requestChange(change, (asked) => options.onResize(boxes, asked))) {
      return false;
    }
    if (shouldAnnounce) {
      const text = (options.message ?? resizeMessage)({
        key,
        label: label(key),
        handle,
        box,
      });
      const node = element(key) ?? pressed?.element ?? null;
      if (text) announce(text, node ? { document: node.ownerDocument } : {});
    }
    return true;
  };

  /** The drag's start, pointer and scrolling, to place it again as content scrolls. */
  let follow: {
    readonly key: string;
    readonly handle: ResizeHandle;
    readonly from: ResizeBox;
    readonly isDrawing: boolean;
    offsetX: number;
    offsetY: number;
    event: PointerEvent;
    scrollX: number;
    scrollY: number;
    aspect: number | undefined;
    readonly scroll: AutoScroll | null;
  } | null = null;

  const stopFollowing = () => {
    follow?.scroll?.stop();
    follow = null;
  };

  /** Sets the draft for the pointer's offset and the content's scroll. */
  const update = () => {
    if (!follow || !draft.get()) return;
    const scale = options.scale?.() || 1;
    const dx = (follow.offsetX + follow.scrollX) / scale;
    const dy = (follow.offsetY + follow.scrollY) / scale;
    const { key, from, event } = follow;
    let handle = follow.handle;
    const isCorner = handle.length === 2;
    if (follow.isDrawing) {
      handle = `${dy < 0 ? 'n' : 's'}${dx < 0 ? 'w' : 'e'}` as ResizeHandle;
      follow.aspect = event.shiftKey ? 1 : undefined;
    } else {
      follow.aspect =
        isCorner && event.shiftKey && from.height
          ? from.width / from.height
          : undefined;
    }
    const box = resizeBox(from, handle, dx, dy, limits(key, follow.aspect));
    const snapped: ResizeBox & { readonly guides?: readonly SnapGuide[] } =
      options.snap?.(box, { key, handle, event }) ?? box;
    setDraft({
      key,
      handle,
      box: {
        x: snapped.x,
        y: snapped.y,
        width: snapped.width,
        height: snapped.height,
      },
      ...(snapped.guides ? { guides: snapped.guides } : {}),
    });
  };

  const drag = createDrag(ctx, {
    element: () => (offered ?? pressed)?.element ?? null,
    threshold: 3,
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    // A press a control inside the box handled, or one in a text field,
    // where it places the caret, stays theirs.
    shouldStart: (event) => {
      const isTaken =
        offered !== null &&
        draft.get() === null &&
        !isDisabled(offered.key) &&
        !event.defaultPrevented &&
        !isTextEntry(event.composedPath?.()[0] ?? event.target);
      if (isTaken) {
        taken = event;
        pressed = offered;
      }
      return isTaken;
    },
    onDragStart: (detail) => {
      if (!pressed) return false;
      const { key, handle, at } = pressed;
      const from = at
        ? { x: at.x, y: at.y, width: 0, height: 0 }
        : options.boxes()[key];
      if (!from) return false;
      // A press on the box, or on a handle inside it, ends without
      // pressing, as when the browser's own drag takes over.
      if (!at) {
        boxHandlers
          .get(key)
          ?.dragstart?.(detail.event as unknown as DragEvent, key);
      }
      setDraft({ key, handle, box: from });
      const settings = options.autoScroll;
      const node = pressed.element;
      follow = {
        key,
        handle,
        from,
        isDrawing: !!at,
        offsetX: 0,
        offsetY: 0,
        event: detail.event as PointerEvent,
        scrollX: 0,
        scrollY: 0,
        aspect: undefined,
        scroll:
          settings === false || !node
            ? null
            : createAutoScroll({
                ...settings,
                document: node.ownerDocument,
                ignore: () => element(key),
                onScroll: ({ scrolled }) => {
                  if (!follow) return;
                  const box = element(key);
                  const moved = scrolledAround(box ?? node, scrolled);
                  // A box drawn on a surface that scrolls itself sits in
                  // its content, so that scroll counts too.
                  const own =
                    at && !box
                      ? scrolled.find((each) => each.scroller === node)
                      : undefined;
                  follow.scrollX = moved.x + (own?.x ?? 0);
                  follow.scrollY = moved.y + (own?.y ?? 0);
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
      const started = follow;
      stopFollowing();
      const current = draft.get();
      if (!current || !started) {
        pressed = null;
        return;
      }
      setDraft(null);
      const { key, from, isDrawing, aspect } = started;
      const { box, handle } = current;
      // A box that went mid-drag, like one another person deleted, stays
      // gone: asking for it would bring it back.
      const isGone = !isDrawing && !(key in options.boxes());
      if (detail.isCanceled || isSameBox(box, from) || isGone) {
        pressed = null;
        return;
      }
      // The grid puts a drawn box's corner where the press was, too.
      const start = isDrawing
        ? {
            x: onGrid(from.x, step()),
            y: onGrid(from.y, step()),
            width: 0,
            height: 0,
          }
        : from;
      const { west, north } = sides(handle);
      const isMove = handle === 'move';
      const dx =
        isMove || west
          ? box.x - start.x
          : box.x + box.width - (start.x + start.width);
      const dy =
        isMove || north
          ? box.y - start.y
          : box.y + box.height - (start.y + start.height);
      const settled = settle(key, start, handle, dx, dy, aspect);
      // A focused slider speaks its new value; a move and a drawn box have none.
      commit(
        key,
        settled,
        changeOf('drag', detail.event),
        handle,
        isMove || isDrawing,
      );
      pressed = null;
    },
  });

  // Stopping mid-drag puts the box back.
  ctx.effect(() => () => {
    drag.cancel();
    stopFollowing();
    pressed = null;
    if (draft.get()) setDraft(null);
  });

  // A finger on a handle, or on a box that moves, drags rather than scrolls.
  const holdTouch = (node: HTMLElement) => {
    if (node.style.touchAction !== '') return;
    node.style.touchAction = 'none';
    return () => {
      if (node.style.touchAction === 'none') {
        node.style.removeProperty('touch-action');
      }
    };
  };
  ctx.itemEffect(options.handle, (_key, node) =>
    holdTouch(node as HTMLElement),
  );
  ctx.itemEffect(options.item, (key, node) =>
    allowsMove(key) ? holdTouch(node as HTMLElement) : undefined,
  );

  const press = (next: Pressed, event: PointerEvent) => {
    offered = next;
    try {
      drag.handlers.pointerdown?.(event as never);
    } finally {
      offered = null;
    }
  };

  /** The handle element a press went through: the part with its `data-handle`. */
  const handleElement = (event: Event, handle: ResizeHandle) => {
    for (const node of event.composedPath?.() ?? []) {
      const each = node as Element;
      if (each.getAttribute?.('data-handle') === handle) {
        return each as HTMLElement;
      }
    }
    return null;
  };

  const keyBox = (key: string, handle: ResizeHandle, event: KeyboardEvent) => {
    const from = options.boxes()[key];
    if (!from) return null;
    const { west, east, north, south } = sides(handle);
    const isEdge = handle.length === 1;
    if (isEdge && event.key in PAGE_AND_ENDS) {
      if (event.key === 'Home' || event.key === 'End') {
        // Toward the box's smallest size for Home, its largest for End.
        const grow = event.key === 'End' ? Infinity : -Infinity;
        const box = resizeBox(
          from,
          handle,
          west ? -grow : east ? grow : 0,
          north ? -grow : south ? grow : 0,
          limits(key),
        );
        return Number.isFinite(box.width) && Number.isFinite(box.height)
          ? box
          : null;
      }
      // Page Up moves a top or bottom edge up, and grows a box from a side.
      const by = (event.key === 'PageUp' ? 1 : -1) * largeStep();
      return settle(
        key,
        from,
        handle,
        west ? -by : east ? by : 0,
        north || south ? -by : 0,
      );
    }
    const direction = ARROWS[event.key];
    if (!direction) return null;
    let [x, y] = direction;
    if (isEdge) {
      // By the size, for VoiceOver's "more" (`ORIENTATIONS`).
      if (handle === 's' && x) [x, y] = [0, x];
      else if (handle === 'w' && y) [x, y] = [y, 0];
      // The others move along their own axis only.
      else if (north || south ? x : y) return null;
    }
    const by = event.shiftKey ? largeStep() : step();
    return settle(key, from, handle, x * by, y * by);
  };

  const isOwnKey = (event: KeyboardEvent) =>
    !event.defaultPrevented &&
    !isComposing(event) &&
    !isTextEntry(event.composedPath?.()[0] ?? event.target);

  const onHandleKeyDown = (
    key: string,
    handle: ResizeHandle,
    event: KeyboardEvent,
  ) => {
    handleKey = event;
    if (
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !isOwnKey(event) ||
      isDisabled(key)
    ) {
      return;
    }
    const box = keyBox(key, handle, event);
    if (!box) return;
    event.preventDefault();
    commit(key, box, changeOf('step', event), handle, handle === 'move');
  };

  const onBoxKeyDown = (key: string, event: KeyboardEvent) => {
    const direction = ARROWS[event.key];
    if (
      event === handleKey ||
      !direction ||
      !event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !isOwnKey(event) ||
      isDisabled(key) ||
      !allowsMove(key)
    ) {
      return;
    }
    const from = options.boxes()[key];
    if (!from) return;
    event.preventDefault();
    const by = event.shiftKey ? largeStep() : step();
    commit(
      key,
      settle(key, from, 'move', direction[0] * by, direction[1] * by),
      changeOf('step', event),
      'move',
      true,
    );
  };

  const shown = (key: string) => {
    const current = draft.get();
    return current?.key === key ? current.box : (options.boxes()[key] ?? null);
  };

  /** Each handle's handlers, kept per handle key. */
  const handleHandlers = new Map<string, DomHandlers>();

  return {
    draft: () => draft.get(),
    box: shown,
    isDragging: (key) => draft.get()?.key === key,
    itemProps(key, handlers = {}) {
      boxHandlers.set(key, handlers);
      const current = draft.get();
      const box = shown(key);
      const { keydown, ...rest } = handlers;
      return {
        key,
        attrs: {
          'data-dragging': current?.key === key ? current.handle : undefined,
        },
        style: {
          '--resize-x': box ? `${box.x}px` : undefined,
          '--resize-y': box ? `${box.y}px` : undefined,
          '--resize-width': box ? `${box.width}px` : undefined,
          '--resize-height': box ? `${box.height}px` : undefined,
        },
        on: {
          ...mergeHandlers(
            {
              pointerdown: (event) => {
                if (event === handlePointer || !allowsMove(key)) return;
                press({ key, handle: 'move', element: element(key) }, event);
              },
            },
            rest,
          ),
          keydown: (event) => {
            const wasPrevented = event.defaultPrevented;
            onBoxKeyDown(key, event);
            if (event.defaultPrevented && !wasPrevented) return;
            keydown?.(event, key);
          },
        },
      };
    },
    handleProps(key, handle) {
      const id = keyOf(key, handle);
      let on = handleHandlers.get(id);
      if (!on) {
        on = {
          pointerdown: (event) => {
            handlePointer = event;
            press(
              {
                key,
                handle,
                element: handleElement(event, handle) ?? element(key),
              },
              event,
            );
          },
          keydown: (event) => onHandleKeyDown(key, handle, event),
        } satisfies DomHandlers;
        handleHandlers.set(id, on);
      }
      const current = draft.get();
      const isDisabledNow = isDisabled(key);
      const attrs: Record<string, string | undefined> = {
        'data-handle': handle,
        'data-dragging':
          current?.key === key && current.handle === handle ? '' : undefined,
        'data-disabled': isDisabledNow ? '' : undefined,
      };
      const box = options.boxes()[key];
      if (handle !== 'move' && box) {
        const isVertical = handle === 'n' || handle === 's';
        const size = (each: ResizeBox) =>
          isVertical ? each.height : each.width;
        const { west, east, north, south } = sides(handle);
        const toward = (grow: number) =>
          resizeBox(
            box,
            handle,
            west ? -grow : east ? grow : 0,
            north ? -grow : south ? grow : 0,
            limits(key),
          );
        const largest = size(toward(Infinity));
        Object.assign(attrs, {
          role: 'slider',
          tabindex: '0',
          'aria-roledescription':
            options.roleDescription?.() ?? 'resize handle',
          'aria-orientation': ORIENTATIONS[handle],
          'aria-valuenow': String(size(box)),
          'aria-valuemin': String(size(toward(-Infinity))),
          'aria-valuemax': Number.isFinite(largest)
            ? String(largest)
            : undefined,
          'aria-valuetext':
            options.valueText?.(box, key) ?? `${box.width} by ${box.height}`,
          'aria-disabled': isDisabledNow ? 'true' : undefined,
        });
      }
      return { attrs, on };
    },
    resizeTo(key, box, change = { reason: 'action' }) {
      const { bounds, min, max, aspect: ratio } = limits(key);
      const least = min ?? { width: 1, height: 1 };
      const room = (most: number | undefined, from?: number, to?: number) =>
        Math.min(
          most ?? Infinity,
          from === undefined || to === undefined ? Infinity : to - from,
        );
      const roomX = room(max?.width, bounds?.left, bounds?.right);
      const roomY = room(max?.height, bounds?.top, bounds?.bottom);
      const current = options.boxes()[key];
      let width: number;
      let height: number;
      if (ratio) {
        // The size that changed more leads and the other follows, as a
        // corner's edges do in a drag (`resizeBox`); then both fit.
        const doesWidthLead =
          current?.width && current.height
            ? Math.abs(box.width / current.width - 1) >=
              Math.abs(box.height / current.height - 1)
            : box.width >= box.height * ratio;
        width = clamp(
          doesWidthLead ? box.width : box.height * ratio,
          Math.max(least.width, least.height * ratio),
          Math.min(roomX, roomY * ratio),
        );
        height = width / ratio;
      } else {
        width = clamp(box.width, least.width, Math.max(least.width, roomX));
        height = clamp(box.height, least.height, Math.max(least.height, roomY));
      }
      const x = bounds
        ? clamp(box.x, bounds.left, Math.max(bounds.left, bounds.right - width))
        : box.x;
      const y = bounds
        ? clamp(box.y, bounds.top, Math.max(bounds.top, bounds.bottom - height))
        : box.y;
      // A box that only changes place is announced as moved.
      const handle =
        current?.width === width && current.height === height ? 'move' : 'se';
      return commit(key, { x, y, width, height }, change, handle, true);
    },
    resizeBy(key, handle, dx, dy, change = { reason: 'action' }) {
      const from = options.boxes()[key];
      if (!from) return false;
      return commit(
        key,
        resizeBox(from, handle, dx, dy, limits(key)),
        change,
        handle,
        true,
      );
    },
    draw(event, key, at, node) {
      // A press a box or a handle took, bubbling on to the surface, stays
      // theirs, as does one a control prevented (UI SDK's `accepts`).
      if (event.defaultPrevented || event === taken) return;
      press({ key, handle: 'se', element: node, at }, event);
    },
    cancel: () => drag.cancel(),
  };
}
