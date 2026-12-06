/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/selection/lasso.ts):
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
 * Lasso (issue #122): drawing a rectangle on empty space selects every item
 * it touches, as on a desktop or a design canvas. UI SDK's `createLasso`, on
 * `createDrag`; React Aria and Cube UI Kit have none.
 *
 * - **Start.** A mouse or pen press on the surface itself, not on an item
 *   (`shouldStart`), that moves 3 px. Touch is left out, so a touch still
 *   scrolls the surface.
 * - **Adding.** Shift, or the platform's key for picking items one by one
 *   (Command on Apple platforms, Ctrl elsewhere), adds to the selection the
 *   rectangle started with; otherwise it replaces it.
 * - **While drawing** the rectangle and the keys it would select are state,
 *   so the definition renders them: `style()` for the rectangle's part,
 *   `isTouched(key)` for items. Item boxes are read once, when it starts, in
 *   the surface's content coordinates, so a surface that scrolls while
 *   drawing keeps them right, and the rectangle follows the scroll.
 * - **Scrolling.** Near a scroller's edge, the surface or the page scrolls
 *   (`createAutoScroll`), and the rectangle grows with it.
 * - **End.** The selection changes once, when the pointer lifts; Escape
 *   lets go without selecting.
 */

import { announce } from './announcer';
import { createAutoScroll } from './auto-scroll';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { createDrag } from './drag';
import { isMac } from './platform';
import type { DomHandlers, InteractionContext } from './types';
import { partElement } from './types';

/** A rectangle in the surface's content coordinates, in CSS pixels. */
export interface LassoRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** What a lasso needs of `setup()`'s context. */
export interface LassoContext extends InteractionContext {
  itemElement(part: string, key: string): unknown;
  invalidateItems(keys?: Iterable<string>): void;
}

export interface LassoOptions {
  /** The part the rectangle is drawn on. */
  readonly surface: string;
  /** The item part the rectangle selects. */
  readonly item: string;
  /** The keys of the rendered items. */
  keys(): Iterable<string>;
  /** An item the rectangle can select; every item by default. */
  isSelectable?(key: string): boolean;
  /** The selection now, which Shift adds to. */
  selectedKeys(): Iterable<string>;
  /** The pointer lifted: select these keys. */
  onSelect(keys: string[], event: PointerEvent): void;
  isDisabled?(): boolean;
  /**
   * Whether a press may start a rectangle; one on the surface itself, not
   * on anything inside, by default.
   */
  shouldStart?(event: PointerEvent): boolean;
  /** What screen readers hear when it selects; nothing by default. */
  message?(count: number): string;
  /**
   * How a drag scrolls near a scroller's edge (`createAutoScroll`);
   * `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
}

export interface Lasso {
  /** A rectangle is being drawn. */
  isDrawing(): boolean;
  /** The rectangle, or `null`. */
  rect(): LassoRect | null;
  /** Whether the rectangle would select `key` now, added keys included. */
  isTouched(key: string): boolean;
  /**
   * The rectangle part's style: placed absolutely in the surface, which
   * needs a position, and hidden while none is drawn.
   */
  style(): Record<string, string | undefined>;
  /** `pointerdown`, for the surface (`mergeHandlers()`). */
  readonly handlers: DomHandlers;
  /** Lets go without selecting. */
  cancel(): void;
}

/** How far a press moves before it draws (UI SDK's `dragThreshold`). */
const THRESHOLD = 3;

interface Item {
  readonly key: string;
  readonly rect: LassoRect;
}

const touches = (a: LassoRect, b: LassoRect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export function createLasso(ctx: LassoContext, options: LassoOptions): Lasso {
  const rect = ctx.state<LassoRect | null>(null);
  const touched = ctx.state<ReadonlySet<string>>(new Set());
  let items: Item[] = [];
  let base: ReadonlySet<string> = new Set();
  let start = { x: 0, y: 0 };
  let last = { x: 0, y: 0 };
  let surface: HTMLElement | null = null;
  let scroll: AutoScroll | null = null;

  /** A client point in the surface's content coordinates. */
  const local = (element: HTMLElement, x: number, y: number) => {
    const box = element.getBoundingClientRect();
    return {
      x: x - box.left - element.clientLeft + element.scrollLeft,
      y: y - box.top - element.clientTop + element.scrollTop,
    };
  };

  const setTouched = (next: ReadonlySet<string>) => {
    const previous = touched.get();
    const changed = [...previous].filter((key) => !next.has(key));
    for (const key of next) if (!previous.has(key)) changed.push(key);
    if (changed.length === 0) return;
    touched.set(next);
    ctx.invalidateItems(changed);
  };

  const draw = () => {
    if (!surface) return;
    const point = local(surface, last.x, last.y);
    const next = {
      left: Math.min(start.x, point.x),
      top: Math.min(start.y, point.y),
      right: Math.max(start.x, point.x),
      bottom: Math.max(start.y, point.y),
    };
    const hit = new Set(base);
    for (const item of items) if (touches(next, item.rect)) hit.add(item.key);
    ctx.batch(() => {
      rect.set(next);
      setTouched(hit);
    });
  };

  const onScroll = () => draw();

  const stop = () => {
    scroll?.stop();
    scroll = null;
    surface?.removeEventListener('scroll', onScroll);
    surface = null;
    items = [];
    ctx.batch(() => {
      rect.set(null);
      setTouched(new Set());
    });
  };

  const drag = createDrag(ctx, {
    part: options.surface,
    isDisabled: options.isDisabled,
    threshold: THRESHOLD,
    pointerTypes: ['mouse', 'pen'],
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    shouldStart: (event) =>
      options.shouldStart
        ? options.shouldStart(event)
        : event.target === partElement(ctx, options.surface),
    onDragStart: (detail) => {
      const element = partElement(ctx, options.surface);
      if (!element) return false;
      surface = element;
      const event = detail.event as PointerEvent;
      const view = element.ownerDocument.defaultView;
      const isAdding =
        event.shiftKey || (view && isMac(view) ? event.metaKey : event.ctrlKey);
      base = new Set(isAdding ? options.selectedKeys() : []);
      start = local(
        element,
        detail.x - detail.offsetX,
        detail.y - detail.offsetY,
      );
      last = { x: detail.x, y: detail.y };
      items = [];
      for (const key of options.keys()) {
        if (!(options.isSelectable?.(key) ?? true)) continue;
        const item = ctx.itemElement(options.item, key) as Element | null;
        if (!item) continue;
        const box = item.getBoundingClientRect();
        const from = local(element, box.left, box.top);
        items.push({
          key,
          rect: {
            left: from.x,
            top: from.y,
            right: from.x + box.width,
            bottom: from.y + box.height,
          },
        });
      }
      element.addEventListener('scroll', onScroll, { passive: true });
      const settings = options.autoScroll;
      scroll =
        settings === false
          ? null
          : createAutoScroll({
              ...settings,
              document: element.ownerDocument,
              // The page scrolling moves the surface under a pointer at rest.
              onScroll: () => ctx.batch(draw),
            });
      draw();
      return true;
    },
    onDrag: (detail) => {
      last = { x: detail.x, y: detail.y };
      scroll?.update(detail.x, detail.y);
      draw();
    },
    onDragEnd: (detail) => {
      const keys = [...touched.get()];
      const doc = surface?.ownerDocument;
      stop();
      if (detail.isCanceled) return;
      options.onSelect(keys, detail.event as PointerEvent);
      const message = options.message?.(keys.length);
      if (message) announce(message, { document: doc, politeness: 'polite' });
    },
  });

  return {
    isDrawing: () => rect.get() !== null,
    rect: () => rect.get(),
    isTouched: (key) => touched.get().has(key),
    style: () => {
      const current = rect.get();
      const px = (value: number) => (current ? `${value}px` : undefined);
      return {
        display: current ? undefined : 'none',
        position: 'absolute',
        'pointer-events': 'none',
        left: px(current?.left ?? 0),
        top: px(current?.top ?? 0),
        width: px((current?.right ?? 0) - (current?.left ?? 0)),
        height: px((current?.bottom ?? 0) - (current?.top ?? 0)),
      };
    },
    handlers: drag.handlers,
    cancel: drag.cancel,
  };
}
