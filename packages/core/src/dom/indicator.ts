/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/selection/indicator.ts and
 * packages/core/src/foundation/platform/layout.ts):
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
 * A selection indicator's box (owner, 2026-12-08, #362; the Tabs spec,
 * Selection indicator): the box of one element of a list, the selected tab,
 * measured against the list, so the consumer's CSS draws an underline or a
 * pill that slides between items. Nothing renders: the definition writes
 * the box as CSS variables through the binder.
 *
 * - **What is measured.** The target's border box against the container's
 *   padding box, which is where an absolutely positioned child of the
 *   container is placed, over its scrolled content: offsets add the
 *   container's scroll, so a list that scrolls moves the indicator with its
 *   items. They are layout pixels: the rects are scaled back by the ratio
 *   of the container's rect to its layout size, so a `transform: scale()`
 *   on it or around it changes nothing. The target's size is its layout
 *   size and its place is kept by its rect's center, so a transform on the
 *   target itself that keeps its center (a pressed item scaled down) is
 *   left out too. `start` and `end` are inline edges: from the right in
 *   right-to-left text.
 * - **When.** `measure()` on a change the definition knows of (the target
 *   changed, items or orientation changed), once the binder has written it;
 *   and on its own when the container or an item changes size (one
 *   `ResizeObserver` per indicator, whose first report is the first
 *   measurement), when an item's element detaches (the target may be gone
 *   while its item stays), and when a `dir` attribute changes around the
 *   container, which moves items without resizing one (UI SDK's
 *   `bindIndicator`). `dir` is watched by one observer per root node
 *   (`watchDirection()` in `locale.ts`), shared by every indicator in it.
 * - **Hidden containers** (`checkVisibility()` false: `display: none`
 *   around it, a closed `<details>` or dialog) keep the last box, so
 *   showing one again doesn't animate from nothing; its next size change
 *   measures again (UI SDK).
 * - **No target**: the box is `null`, and the variables go away.
 *
 * `directionBetween()` says which way the selection moved on screen, from
 * the two elements' boxes, as UI SDK's function of the same name.
 */

import { isRtl, watchDirection } from './locale';
import type { ItemInteractionContext } from './types';
import { partEffect, partElement } from './types';

/** An element's box in its container, in layout pixels. */
export interface IndicatorBox {
  /** From the container's inline start edge to the element's. */
  readonly start: number;
  /** From the element's inline end edge to the container's. */
  readonly end: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

/** Which way a selection moved on screen; `none` before the first move. */
export type ActivationDirection = 'none' | 'left' | 'right' | 'up' | 'down';

/**
 * An element's border box size in layout pixels, keeping the fraction
 * `offsetWidth` rounds away. An inline element has no computed size, so it
 * falls back to the offsets.
 */
function layoutSize(element: HTMLElement): { width: number; height: number } {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  if (!style)
    return { width: element.offsetWidth, height: element.offsetHeight };
  const sum = (...names: string[]) =>
    names.reduce(
      (total, name) => total + (parseFloat(style.getPropertyValue(name)) || 0),
      0,
    );
  const isContentBox = style.boxSizing !== 'border-box';
  const width =
    parseFloat(style.width) +
    (isContentBox
      ? sum(
          'padding-left',
          'padding-right',
          'border-left-width',
          'border-right-width',
        )
      : 0);
  const height =
    parseFloat(style.height) +
    (isContentBox
      ? sum(
          'padding-top',
          'padding-bottom',
          'border-top-width',
          'border-bottom-width',
        )
      : 0);
  return {
    width: Number.isFinite(width) ? width : element.offsetWidth,
    height: Number.isFinite(height) ? height : element.offsetHeight,
  };
}

/** `target`'s box in `container` (see the module notes). */
export function measureBox(
  target: HTMLElement,
  container: HTMLElement,
): IndicatorBox {
  const containerRect = container.getBoundingClientRect();
  const containerSize = layoutSize(container);
  // Scale and any other transform around both: back to layout pixels.
  const scaleX =
    containerSize.width > 0 ? containerRect.width / containerSize.width : 1;
  const scaleY =
    containerSize.height > 0 ? containerRect.height / containerSize.height : 1;
  const rect = target.getBoundingClientRect();
  const { width, height } = layoutSize(target);
  // From the rect's center, so the target's own transform is left out.
  const centerX =
    (rect.left + rect.width / 2 - containerRect.left) / (scaleX || 1);
  const centerY =
    (rect.top + rect.height / 2 - containerRect.top) / (scaleY || 1);
  // In the padding box, over the scrolled content. Right to left,
  // `scrollLeft` is negative from the start, which this keeps right.
  const left =
    centerX - width / 2 - container.clientLeft + container.scrollLeft;
  const top = centerY - height / 2 - container.clientTop + container.scrollTop;
  const start = isRtl(container) ? container.clientWidth - left - width : left;
  return {
    start,
    end: container.clientWidth - start - width,
    top,
    bottom: container.clientHeight - top - height,
    width,
    height,
  };
}

/**
 * Which way `to` lies from `from` on screen, along `orientation`: physical,
 * so it is right in right-to-left text without a rule. `none` when either
 * is missing or they are level.
 */
export function directionBetween(
  from: Element | null,
  to: Element | null,
  orientation: 'horizontal' | 'vertical',
): ActivationDirection {
  if (!from || !to || from === to) return 'none';
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (orientation === 'vertical') {
    const delta = b.top + b.height / 2 - (a.top + a.height / 2);
    return delta === 0 ? 'none' : delta > 0 ? 'down' : 'up';
  }
  const delta = b.left + b.width / 2 - (a.left + a.width / 2);
  return delta === 0 ? 'none' : delta > 0 ? 'right' : 'left';
}

/** A length in CSS pixels, without float noise. */
const px = (value: number) => `${Math.round(value * 1000) / 1000}px`;

/**
 * The box as CSS variables named `--<prefix>-start` and the rest; `null`
 * removes them.
 */
export function indicatorStyle(
  prefix: string,
  box: IndicatorBox | null,
): Record<string, string | undefined> {
  return {
    [`--${prefix}-start`]: box ? px(box.start) : undefined,
    [`--${prefix}-end`]: box ? px(box.end) : undefined,
    [`--${prefix}-top`]: box ? px(box.top) : undefined,
    [`--${prefix}-bottom`]: box ? px(box.bottom) : undefined,
    [`--${prefix}-width`]: box ? px(box.width) : undefined,
    [`--${prefix}-height`]: box ? px(box.height) : undefined,
  };
}

export interface IndicatorOptions {
  /** The container part: the list. */
  readonly part: string;
  /** The item part whose elements' sizes move the target: the tabs. */
  readonly itemPart?: string;
  /** The element to measure now, or `null`. */
  target(): HTMLElement | null;
}

export interface Indicator {
  /** The last box measured, kept while the container is hidden. */
  box(): IndicatorBox | null;
  /**
   * Measures now, in the caller's batch: call it once the binder has
   * written a change (`ctx.afterFlush()`).
   */
  measure(): void;
}

const isSameBox = (a: IndicatorBox | null, b: IndicatorBox | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.start === b.start &&
    a.end === b.end &&
    a.top === b.top &&
    a.bottom === b.bottom &&
    a.width === b.width &&
    a.height === b.height);

/** The indicator for a container part (see the module notes). */
export function createIndicator(
  ctx: ItemInteractionContext,
  options: IndicatorOptions,
): Indicator {
  const box = ctx.state<IndicatorBox | null>(null);
  let observer: ResizeObserver | null = null;
  const observed = new Set<Element>();
  // While the container is bound: a measure scheduled before it went away
  // does nothing.
  let isBound = false;

  const measure = () => {
    const container = partElement(ctx, options.part);
    if (!container) return box.set(null);
    // A container an ancestor hides measures as an empty box: the last one
    // stays (see the module notes).
    if (container.checkVisibility?.() === false) return;
    const target = options.target();
    const next =
      target && target.isConnected ? measureBox(target, container) : null;
    if (!isSameBox(next, box.get())) box.set(next);
  };
  const remeasure = () => ctx.batch(measure);

  /** Observes an element's size while it is bound. */
  const observe = (element: Element) => {
    const view = element.ownerDocument.defaultView;
    if (!view || typeof view.ResizeObserver !== 'function') return undefined;
    observer ??= new view.ResizeObserver(remeasure);
    observer.observe(element);
    observed.add(element);
    return () => {
      observer?.unobserve(element);
      observed.delete(element);
      if (observed.size === 0) {
        observer?.disconnect();
        observer = null;
      }
    };
  };

  partEffect(ctx, options.part, (container) => {
    isBound = true;
    const stopObserving = observe(container);
    // A new `dir` moves every item to the other side without resizing one,
    // wherever around the container it is set.
    const stopWatching = watchDirection(container, remeasure);
    return () => {
      isBound = false;
      stopObserving?.();
      stopWatching();
      // A container that goes away leaves no box behind.
      ctx.batch(() => box.set(null));
    };
  });
  if (options.itemPart) {
    ctx.itemEffect(options.itemPart, (_key, element) => {
      const stopObserving = observe(element as Element);
      return () => {
        stopObserving?.();
        // The target may have been this element while its item stays: with
        // nothing to measure, the box goes. It runs once the detach has
        // settled, and not after the container went too.
        ctx.afterFlush(() => {
          if (isBound) ctx.batch(measure);
        });
      };
    });
  }

  return { box: () => box.get(), measure };
}
