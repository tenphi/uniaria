/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/canvas/viewport.ts):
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
 * A viewport onto a canvas larger than the screen (issue #123): a node
 * editor, a whiteboard, a floor plan. UI SDK's `createViewport`.
 *
 * - **One transform.** The world part, which holds every item, gets one
 *   `transform` for the view, so panning lays nothing out and items keep
 *   plain positions in canvas units however far the view goes.
 *   `--canvas-zoom` carries the scale, for styles that counter it.
 * - **Pointer.** The wheel pans, and with Ctrl or ⌘ zooms at the pointer,
 *   as a trackpad pinch does, which browsers send as Ctrl with the wheel.
 *   A press on empty space (`shouldPan()`) that moves 3 px pans, a second
 *   finger pinches, and the middle button, or Space held, pans from
 *   anywhere. The click after a pan is prevented.
 * - **Keyboard.** `+` and `-` zoom at the middle and `0` goes back to
 *   100%, announced; the arrows pan while the surface itself has focus.
 * - **Focus.** Keyboard focus on an item off screen pans the least to show
 *   it (`reveal()`), and a scroll the browser gives the surface, as focus
 *   and `scrollIntoView()` do, turns into a pan once it ends.
 * - **Conversions.** `toCanvas`, `toScreen`, `rectOf` and `visible` turn
 *   screen points into canvas points and back, and `fit` shows a box.
 *
 * Where it differs from UI SDK: the view is the definition's, read through
 * `view()` and asked for through `onViewChange()` with reasons from the
 * shared vocabulary (`scroll` for the wheel and the browser's scrolls,
 * `drag` for a pan or a pinch, `step` for keys, `focus` for a reveal,
 * `action` for calls); a wheel over an area inside the canvas that can
 * still scroll that way scrolls it; the arrows pan the focused surface;
 * focus reveals itself only from the keyboard, so pressing an item at the
 * edge doesn't move it under the pointer; the surface's own scroll becomes
 * a pan instead of a findable pane with a spacer, which would add a node
 * to the consumer's tree; the origin is the surface's padding box, inside
 * its border; and Space and the middle button take a press with
 * `preventDefault()` rather than `stopImmediatePropagation()`, which
 * UniAria never calls, so interactions inside that leave a prevented
 * press (`createMove`, `createResize`, `createSpans`) leave it. React Aria
 * and Cube UI Kit have no canvas.
 */

import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { requestChange } from './change';
import { preventNextClick } from './drag';
import { isComposing } from './events';
import { focusFromPress, isFocusable } from './focusable';
import { modalityTrackerFor } from './modality';
import { isTextEntry } from './shortcuts';
import type { DomHandlers, DomPartProps, InteractionContext } from './types';
import { mergeHandlers, partEffect, partElement } from './types';

/** What a viewport needs of `setup()`'s context. */
export type ViewportContext = InteractionContext;

/**
 * Where the canvas sits on the surface: its origin's offset from the
 * surface's top left, in CSS pixels, and its scale.
 */
export interface CanvasView {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

/** A point, on the canvas or on screen. */
export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

/** A box on the canvas, in canvas units. */
export interface CanvasRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Screen pixels to keep clear around what `fit` and `reveal` show: one
 * number for every side, or one per side, like `{ bottom: 64 }` above a
 * toolbar.
 */
export type ViewportPadding =
  | number
  | {
      readonly top?: number;
      readonly right?: number;
      readonly bottom?: number;
      readonly left?: number;
    };

export interface ViewportOptions {
  /** The part that clips the canvas and takes the gestures. */
  readonly surface: string;
  /** The part inside it that holds every item, panned and zoomed as one. */
  readonly world: string;
  /** The view now; `{ x: 0, y: 0, zoom: 1 }` for none. */
  view(): CanvasView | undefined;
  /**
   * Asks for a new view. Pass `change` on to a bindable's `set()`.
   * Cancelling it refuses the change: `change.cancel()` here, or the
   * bindable's owner cancelling the details it got. A controlled value
   * that arrives on the next render isn't a refusal.
   */
  onViewChange(view: CanvasView, change: ChangeDetails): void;
  /** The smallest zoom; 0.1. */
  minZoom?(): number;
  /** The largest zoom; 4. */
  maxZoom?(): number;
  /**
   * Whether a press pans the canvas: on the surface or the world
   * themselves by default, the empty space between items. A press an item
   * inside took (`preventDefault()`) never pans.
   */
  shouldPan?(event: PointerEvent): boolean;
  /** How far an arrow pans the focused surface, in screen pixels; 40. */
  panStep?(): number;
  /**
   * Whether keyboard focus on an item off screen pans to it, and a scroll
   * the browser gives the surface does; `true`.
   */
  revealsFocus?(): boolean;
  /**
   * What screen readers hear after a zoom key, in the page's language;
   * `viewportMessage` (English) by default. `''` says nothing.
   */
  message?(zoom: number): string;
}

export interface Viewport {
  /** The view now. */
  view(): CanvasView;
  /** A point on screen, like a pointer's `clientX` and `clientY`, in canvas units. */
  toCanvas(clientX: number, clientY: number): CanvasPoint;
  /** A canvas point on screen, in client pixels. */
  toScreen(point: CanvasPoint): CanvasPoint;
  /** Where an element is on the canvas, like a port inside a node, from its box on screen. */
  rectOf(element: Element): CanvasRect;
  /** The part of the canvas on the surface now. */
  visible(): CanvasRect;
  /** Whether a pointer pans or pinches now. */
  isPanning(): boolean;
  /**
   * Moves to a view, its zoom within bounds. Returns `false` when nothing
   * changes or the change is cancelled; the reason is `action` by default.
   */
  setView(view: CanvasView, change?: ChangeOptions): boolean;
  /** Pans by screen pixels. */
  panBy(dx: number, dy: number, change?: ChangeOptions): boolean;
  /** Zooms to a scale, keeping the canvas point under a screen point still; the surface's middle by default. */
  zoomTo(zoom: number, at?: CanvasPoint, change?: ChangeOptions): boolean;
  /** Zooms by a factor, like `1.25` in and `0.8` out. */
  zoomBy(factor: number, at?: CanvasPoint, change?: ChangeOptions): boolean;
  /**
   * Shows a canvas box whole, in the middle of the room `padding` leaves
   * (32 px), zooming in no further than `maxZoom` (1).
   */
  fit(
    rect: CanvasRect,
    options?: { readonly padding?: ViewportPadding; readonly maxZoom?: number },
    change?: ChangeOptions,
  ): boolean;
  /** Pans the least that brings a canvas box into view, with `padding` (24 px) around it. */
  reveal(
    rect: CanvasRect,
    options?: { readonly padding?: ViewportPadding },
    change?: ChangeOptions,
  ): boolean;
  /** The surface's props: `data-panning` while it pans or Space is held, and its handlers. */
  surfaceProps(handlers?: DomHandlers): DomPartProps;
  /** The world's props: its `transform`, `transform-origin` and `--canvas-zoom`. */
  worldProps(): DomPartProps;
  /** Ends a pan or a pinch where it is. */
  cancel(): void;
}

/** The English message `createViewport` announces unless you pass `message`. */
export function viewportMessage(zoom: number): string {
  return `Zoom ${Math.round(zoom * 100)}%`;
}

const NO_VIEW: CanvasView = { x: 0, y: 0, zoom: 1 };

/** How far a press moves before it pans, as for a drag. */
const PAN_THRESHOLD = 3;

/**
 * How long after its last `scroll` event a scroll of the surface counts as
 * done, where `scrollend` isn't supported (it isn't Baseline yet).
 */
const SCROLL_SETTLE = 120;

/** What Space presses, opens or types into when it has focus. */
const TAKES_SPACE =
  'button, input, select, textarea, summary, a[href], [contenteditable]:not([contenteditable="false"]), [role="button"], [role="checkbox"], [role="switch"], [role="radio"], [role="option"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="tab"], [role="treeitem"], [role="textbox"], [role="searchbox"], [role="combobox"], [role="slider"]';

const ZOOM_KEYS: Record<string, number> = {
  '+': 1.25,
  '=': 1.25,
  '-': 0.8,
  _: 0.8,
  '0': 0,
};

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [1, 0],
  ArrowRight: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

const sidesOf = (padding: ViewportPadding) =>
  typeof padding === 'number'
    ? { top: padding, right: padding, bottom: padding, left: padding }
    : {
        top: padding.top ?? 0,
        right: padding.right ?? 0,
        bottom: padding.bottom ?? 0,
        left: padding.left ?? 0,
      };

const centerOf = (points: readonly CanvasPoint[]): CanvasPoint => ({
  x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
  y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
});

const spreadOf = (points: readonly CanvasPoint[]) =>
  points.length > 1
    ? Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y)
    : 0;

/** How far to shift `low` to `high` into `from` to `to`: the middle when it doesn't fit. */
const shiftInto = (low: number, high: number, from: number, to: number) =>
  high - low > to - from
    ? (from + to) / 2 - (low + high) / 2
    : low < from
      ? from - low
      : high > to
        ? to - high
        : 0;

/** The element a key or press started on. */
const targetOf = (event: Event) =>
  (event.composedPath?.()[0] ?? event.target) as Element | null;

/** Pointers down on the surface, and where the pan began. */
interface Gesture {
  readonly down: PointerEvent;
  readonly pointers: Map<number, CanvasPoint>;
  /** The pointers' middle, their spread and the view as the current pointers began. */
  center: CanvasPoint;
  distance: number;
  start: CanvasView;
  hasPanned: boolean;
  stop(): void;
}

export function createViewport(
  ctx: ViewportContext,
  options: ViewportOptions,
): Viewport {
  const isPanning = ctx.state(false);
  const isSpaceHeld = ctx.state(false);
  let gesture: Gesture | null = null;
  /** The last press the surface's capture listener took, so its own handler leaves it. */
  let takenPointer: Event | null = null;

  const surface = () => partElement(ctx, options.surface);
  const world = () => partElement(ctx, options.world);
  const view = () => options.view() ?? NO_VIEW;
  const minZoom = () => options.minZoom?.() ?? 0.1;
  const maxZoom = () => options.maxZoom?.() ?? 4;
  const clampZoom = (zoom: number) =>
    Math.min(maxZoom(), Math.max(minZoom(), zoom));

  /** The surface's padding box on screen, where the canvas's origin sits at view 0, 0. */
  const origin = () => {
    const node = surface();
    if (!node) return { left: 0, top: 0, width: 0, height: 0 };
    const box = node.getBoundingClientRect();
    return {
      left: box.left + node.clientLeft,
      top: box.top + node.clientTop,
      width: node.clientWidth,
      height: node.clientHeight,
    };
  };

  const toCanvas = (clientX: number, clientY: number): CanvasPoint => {
    const { x, y, zoom } = view();
    const box = origin();
    return {
      x: (clientX - box.left - x) / zoom,
      y: (clientY - box.top - y) / zoom,
    };
  };

  const toScreen = (point: CanvasPoint): CanvasPoint => {
    const { x, y, zoom } = view();
    const box = origin();
    return {
      x: point.x * zoom + x + box.left,
      y: point.y * zoom + y + box.top,
    };
  };

  const rectOf = (element: Element): CanvasRect => {
    const box = element.getBoundingClientRect();
    const a = toCanvas(box.left, box.top);
    const b = toCanvas(box.right, box.bottom);
    return { left: a.x, top: a.y, right: b.x, bottom: b.y };
  };

  const visible = (): CanvasRect => {
    const { x, y, zoom } = view();
    const box = origin();
    return {
      left: -x / zoom,
      top: -y / zoom,
      right: (box.width - x) / zoom,
      bottom: (box.height - y) / zoom,
    };
  };

  const setView = (
    next: CanvasView,
    change: ChangeOptions = { reason: 'action' },
  ) =>
    ctx.batch(() => {
      const value = { x: next.x, y: next.y, zoom: clampZoom(next.zoom) };
      if (
        !Number.isFinite(value.x) ||
        !Number.isFinite(value.y) ||
        !Number.isFinite(value.zoom)
      ) {
        return false;
      }
      const now = view();
      if (value.x === now.x && value.y === now.y && value.zoom === now.zoom) {
        return false;
      }
      return requestChange(change, (asked) =>
        options.onViewChange(value, asked),
      );
    });

  const panBy = (dx: number, dy: number, change?: ChangeOptions) => {
    const { x, y, zoom } = view();
    return setView({ x: x + dx, y: y + dy, zoom }, change);
  };

  const zoomTo = (zoom: number, at?: CanvasPoint, change?: ChangeOptions) => {
    const now = view();
    const box = origin();
    const px = (at?.x ?? box.left + box.width / 2) - box.left;
    const py = (at?.y ?? box.top + box.height / 2) - box.top;
    const next = clampZoom(zoom);
    const k = next / now.zoom;
    return setView(
      { x: px - (px - now.x) * k, y: py - (py - now.y) * k, zoom: next },
      change,
    );
  };

  const zoomBy = (factor: number, at?: CanvasPoint, change?: ChangeOptions) =>
    zoomTo(view().zoom * factor, at, change);

  const fit: Viewport['fit'] = (rect, fitOptions = {}, change) => {
    const box = origin();
    const pad = sidesOf(fitOptions.padding ?? 32);
    const roomX = Math.max(box.width - pad.left - pad.right, 1);
    const roomY = Math.max(box.height - pad.top - pad.bottom, 1);
    const width = Math.max(rect.right - rect.left, 1);
    const height = Math.max(rect.bottom - rect.top, 1);
    const zoom = clampZoom(
      Math.min(roomX / width, roomY / height, fitOptions.maxZoom ?? 1),
    );
    return setView(
      {
        x: pad.left + roomX / 2 - (rect.left + width / 2) * zoom,
        y: pad.top + roomY / 2 - (rect.top + height / 2) * zoom,
        zoom,
      },
      change,
    );
  };

  const reveal: Viewport['reveal'] = (rect, revealOptions = {}, change) => {
    const { zoom } = view();
    const seen = visible();
    const pad = sidesOf(revealOptions.padding ?? 24);
    const dx = shiftInto(
      rect.left,
      rect.right,
      seen.left + pad.left / zoom,
      seen.right - pad.right / zoom,
    );
    const dy = shiftInto(
      rect.top,
      rect.bottom,
      seen.top + pad.top / zoom,
      seen.bottom - pad.bottom / zoom,
    );
    return dx || dy ? panBy(dx * zoom, dy * zoom, change) : false;
  };

  const say = (zoom: number) => {
    const text = (options.message ?? viewportMessage)(zoom);
    const node = surface();
    if (text) announce(text, node ? { document: node.ownerDocument } : {});
  };

  // Pointer: pan and pinch.

  const rebase = (current: Gesture) => {
    const points = [...current.pointers.values()];
    current.center = centerOf(points);
    current.distance = spreadOf(points);
    current.start = view();
  };

  const end = (current: Gesture) => {
    if (gesture !== current) return;
    gesture = null;
    current.stop();
    ctx.batch(() => isPanning.set(false));
  };

  const follow = (current: Gesture, move: PointerEvent) => {
    const points = [...current.pointers.values()];
    const center = centerOf(points);
    const { start } = current;
    if (points.length > 1 && current.distance) {
      const zoom = clampZoom(
        (start.zoom * spreadOf(points)) / current.distance,
      );
      const box = origin();
      // The canvas point under the fingers' first middle follows the middle.
      const cx = (current.center.x - box.left - start.x) / start.zoom;
      const cy = (current.center.y - box.top - start.y) / start.zoom;
      setView(
        {
          x: center.x - box.left - cx * zoom,
          y: center.y - box.top - cy * zoom,
          zoom,
        },
        { reason: 'drag', event: move },
      );
    } else {
      setView(
        {
          x: start.x + center.x - current.center.x,
          y: start.y + center.y - current.center.y,
          zoom: start.zoom,
        },
        { reason: 'drag', event: move },
      );
    }
  };

  const startPan = (event: PointerEvent, node: HTMLElement) => {
    // No text selection and no native drag, as for a drag.
    event.preventDefault();
    const doc = node.ownerDocument;
    const onMove = (move: PointerEvent) => {
      if (gesture !== current || !current.pointers.has(move.pointerId)) {
        return;
      }
      // A mouse released outside the window, where no `pointerup` came.
      if (move.pointerType === 'mouse' && move.buttons === 0) {
        return end(current);
      }
      current.pointers.set(move.pointerId, {
        x: move.clientX,
        y: move.clientY,
      });
      if (!current.hasPanned) {
        if (
          current.pointers.size < 2 &&
          Math.abs(move.clientX - event.clientX) < PAN_THRESHOLD &&
          Math.abs(move.clientY - event.clientY) < PAN_THRESHOLD
        ) {
          return;
        }
        current.hasPanned = true;
        try {
          node.setPointerCapture(event.pointerId);
        } catch {
          // A synthetic press has no active pointer to capture.
        }
        ctx.batch(() => isPanning.set(true));
      }
      ctx.batch(() => follow(current, move));
    };
    const onUp = (up: PointerEvent) => {
      if (gesture !== current || !current.pointers.delete(up.pointerId)) {
        return;
      }
      if (current.pointers.size) {
        rebase(current);
        return;
      }
      if (current.hasPanned && up.type === 'pointerup') preventNextClick(doc);
      end(current);
    };
    const listeners = [
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onUp],
    ] as const;
    for (const [type, listener] of listeners) {
      doc.addEventListener(type, listener);
    }
    const current: Gesture = {
      down: event,
      pointers: new Map([
        [event.pointerId, { x: event.clientX, y: event.clientY }],
      ]),
      center: { x: event.clientX, y: event.clientY },
      distance: 0,
      start: view(),
      hasPanned: false,
      stop() {
        for (const [type, listener] of listeners) {
          doc.removeEventListener(type, listener);
        }
        if (node.hasPointerCapture?.(event.pointerId)) {
          node.releasePointerCapture(event.pointerId);
        }
      },
    };
    gesture = current;
  };

  /** A press on empty space, the surface or the world themselves. */
  const isEmptySpace = (event: PointerEvent) => {
    const target = targetOf(event);
    return target !== null && (target === surface() || target === world());
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event === takenPointer || event.defaultPrevented || gesture) return;
    const node = surface();
    if (!node || event.button !== 0) return;
    if (!event.isPrimary && event.pointerType !== 'mouse') return;
    if (!(options.shouldPan?.(event) ?? isEmptySpace(event))) return;
    // A press on the background focuses the surface, as a click would; a
    // pan from an item, with the middle button or Space, leaves focus be.
    if (node.ownerDocument.activeElement !== node && isFocusable(node)) {
      focusFromPress(node);
    }
    startPan(event, node);
  };

  /**
   * Before anything inside hears it: a second finger joins the pan, and
   * the middle button, or the primary one while Space is held, pans from
   * anywhere, prevented so the items leave it.
   */
  const onCapturePointerDown = (event: PointerEvent, node: HTMLElement) => {
    if (gesture) {
      if (
        event.pointerType === 'touch' &&
        gesture.down.pointerType === 'touch' &&
        !gesture.pointers.has(event.pointerId)
      ) {
        takenPointer = event;
        event.preventDefault();
        gesture.pointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
        });
        rebase(gesture);
      }
      return;
    }
    const isMiddle = event.pointerType === 'mouse' && event.button === 1;
    if (!isMiddle && !(isSpaceHeld.get() && event.button === 0)) return;
    takenPointer = event;
    startPan(event, node);
  };

  // Wheel.

  /** Whether an element between the target and the surface can still scroll the way the wheel goes. */
  const scrollsInside = (
    event: WheelEvent,
    node: HTMLElement,
    dx: number,
    dy: number,
  ) => {
    const win = node.ownerDocument.defaultView;
    if (!win) return false;
    for (const each of event.composedPath?.() ?? []) {
      if (each === node) return false;
      const element = each as HTMLElement;
      if (element.nodeType !== 1) continue;
      const style = win.getComputedStyle(element);
      if (
        dy &&
        /auto|scroll/.test(style.overflowY) &&
        (dy < 0
          ? element.scrollTop > 0.5
          : element.scrollTop + element.clientHeight <
            element.scrollHeight - 0.5)
      ) {
        return true;
      }
      if (dx && /auto|scroll/.test(style.overflowX)) {
        const room = element.scrollWidth - element.clientWidth;
        // Right to left, `scrollLeft` runs from 0 down to minus the room.
        const low = style.direction === 'rtl' ? -room : 0;
        if (
          dx < 0
            ? element.scrollLeft > low + 0.5
            : element.scrollLeft < low + room - 0.5
        ) {
          return true;
        }
      }
    }
    return false;
  };

  const onWheel = (event: WheelEvent, node: HTMLElement) => {
    if (event.defaultPrevented || gesture) return;
    const isZoom = event.ctrlKey || event.metaKey;
    // Shift with a wheel that only turns pans across, as page scrolling does.
    const [dx, dy] =
      event.shiftKey && !event.deltaX
        ? [event.deltaY, 0]
        : [event.deltaX, event.deltaY];
    if (!isZoom && scrollsInside(event, node, dx, dy)) return;
    event.preventDefault();
    const unit =
      event.deltaMode === 1
        ? 16
        : event.deltaMode === 2
          ? node.clientHeight
          : 1;
    const change = { reason: 'scroll', event } as const;
    if (isZoom) {
      const delta = Math.max(-50, Math.min(50, event.deltaY * unit));
      zoomBy(
        Math.exp(-delta * 0.01),
        { x: event.clientX, y: event.clientY },
        change,
      );
    } else {
      panBy(-dx * unit, -dy * unit, change);
    }
  };

  // Keyboard and focus.

  /** Whether Space on the target presses, opens or types into something inside the surface. */
  const takesSpace = (event: KeyboardEvent, node: HTMLElement) => {
    for (const each of event.composedPath?.() ?? []) {
      if (each === node) return false;
      if ((each as Element).matches?.(TAKES_SPACE)) return true;
    }
    return false;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const node = surface();
    if (!node || event.defaultPrevented || isComposing(event)) return;
    if (event.key === ' ') {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      if (takesSpace(event, node)) return;
      event.preventDefault();
      isSpaceHeld.set(true);
      return;
    }
    const target = targetOf(event);
    if (event.altKey || event.ctrlKey || event.metaKey || isTextEntry(target)) {
      return;
    }
    const factor = ZOOM_KEYS[event.key];
    if (factor !== undefined) {
      event.preventDefault();
      const change = { reason: 'step', event } as const;
      // What was asked for: a controlled view may show it a render later.
      const zoom = clampZoom(factor ? view().zoom * factor : 1);
      if (zoomTo(zoom, undefined, change)) say(zoom);
      return;
    }
    const arrow = ARROWS[event.key];
    if (!arrow || target !== node) return;
    event.preventDefault();
    const step = (options.panStep?.() ?? 40) * (event.shiftKey ? 5 : 1);
    panBy(arrow[0] * step, arrow[1] * step, { reason: 'step', event });
  };

  const onFocusIn = (event: FocusEvent) => {
    const node = surface();
    const target = targetOf(event);
    if (!node || !target || target === node) return;
    if (!(options.revealsFocus?.() ?? true)) return;
    if (!world()?.contains(target)) return;
    // A press focuses what it pressed where it is: moving it would slide
    // it out from under the pointer.
    if (modalityTrackerFor(node)?.isFocusVisible() === false) return;
    reveal(rectOf(target), {}, { reason: 'focus', event });
  };

  partEffect(ctx, options.surface, (node) => {
    const doc = node.ownerDocument;
    const win = doc.defaultView;
    // A finger pans and pinches the canvas, not the page.
    const hasOwnTouchAction = node.style.touchAction !== '';
    if (!hasOwnTouchAction) node.style.touchAction = 'none';
    const wheel = (event: WheelEvent) => onWheel(event, node);
    const press = (event: PointerEvent) =>
      ctx.batch(() => onCapturePointerDown(event, node));
    // Focus and `scrollIntoView()` scroll even a surface that hides its
    // overflow; the scroll becomes a pan, so nothing moves on screen. It
    // waits for the scroll to end: putting it back at once would stop a
    // smooth `scrollIntoView()` a few pixels in. Without `revealsFocus`,
    // the scroll only goes back, so focus moves nothing.
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const settle = (event: Event) => {
      clearTimeout(settleTimer);
      settleTimer = undefined;
      const dx = node.scrollLeft;
      const dy = node.scrollTop;
      if (!dx && !dy) return;
      node.scrollLeft = 0;
      node.scrollTop = 0;
      if (!(options.revealsFocus?.() ?? true)) return;
      panBy(-dx, -dy, { reason: 'scroll', event });
    };
    const scroll = (event: Event) => {
      if (!node.scrollLeft && !node.scrollTop) return;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => settle(event), SCROLL_SETTLE);
    };
    const release = (event: KeyboardEvent) => {
      if (event.key === ' ' && isSpaceHeld.get()) {
        ctx.batch(() => isSpaceHeld.set(false));
      }
    };
    const blur = () => {
      if (isSpaceHeld.get()) ctx.batch(() => isSpaceHeld.set(false));
    };
    // Not passive, so the wheel can be kept from scrolling the page.
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('pointerdown', press, true);
    node.addEventListener('scroll', scroll);
    node.addEventListener('scrollend', settle);
    doc.addEventListener('keyup', release, true);
    win?.addEventListener('blur', blur);
    return () => {
      node.removeEventListener('wheel', wheel);
      node.removeEventListener('pointerdown', press, true);
      node.removeEventListener('scroll', scroll);
      node.removeEventListener('scrollend', settle);
      clearTimeout(settleTimer);
      doc.removeEventListener('keyup', release, true);
      win?.removeEventListener('blur', blur);
      if (!hasOwnTouchAction && node.style.touchAction === 'none') {
        node.style.removeProperty('touch-action');
      }
    };
  });

  // Stopping mid-pan ends it where it is.
  ctx.effect(() => () => {
    if (gesture) end(gesture);
    if (isSpaceHeld.get()) isSpaceHeld.set(false);
  });

  const surfaceHandlers = {
    pointerdown: onPointerDown,
    keydown: onKeyDown,
    focusin: onFocusIn,
  } satisfies DomHandlers;

  return {
    view,
    toCanvas,
    toScreen,
    rectOf,
    visible,
    isPanning: () => isPanning.get(),
    setView,
    panBy,
    zoomTo,
    zoomBy,
    fit,
    reveal,
    surfaceProps: (handlers = {}) => ({
      attrs: {
        'data-panning': isPanning.get() || isSpaceHeld.get() ? '' : undefined,
      },
      on: mergeHandlers(surfaceHandlers, handlers),
    }),
    worldProps() {
      const { x, y, zoom } = view();
      return {
        attrs: {},
        style: {
          transform: `translate(${x}px, ${y}px) scale(${zoom})`,
          'transform-origin': '0 0',
          '--canvas-zoom': String(zoom),
        },
      };
    },
    cancel() {
      if (gesture) end(gesture);
    },
  };
}
