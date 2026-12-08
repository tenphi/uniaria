/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/popups/safe-area.ts):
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
 * The safe area a pointer crosses on its way from a trigger to the popup it
 * opened (`docs/_internal/interaction-layer.md` §7; Menu spec, Submenus),
 * after UI SDK's: a submenu's trigger item sits among other items, and a
 * pointer heading for the submenu crosses them. While it moves inside the
 * triangle from where it left the trigger to the popup's near edge, and
 * keeps getting closer to that edge, the items it crosses take no hover,
 * until it rests there. It needs no `pointer-events` changes, unlike React
 * Aria's.
 *
 * The component asks `contains()` before an item takes a hover: `true`
 * means ignore it, and `onRest` takes it once the pointer has rested where
 * it is for `restTimeout` (300 ms), which also ends the area. A pointer
 * that leaves the item it held back calls `leave()`: resting in the gap
 * beside the popup, or past the items, gives that item nothing, and the
 * popup stays, as React Aria's does where nothing is under the pointer.
 */

export interface SafeAreaPoint {
  readonly x: number;
  readonly y: number;
}

export interface SafeAreaOptions {
  /** How long a pointer rests before the hover it held back is taken. */
  readonly restTimeout?: number;
}

export interface SafeArea {
  /**
   * Starts the area as the pointer leaves the trigger, at `point`, its last
   * place there. `axis` is the one the popup sits along from its trigger:
   * `x` beside it, as a submenu, `y` above or below.
   */
  start(point: SafeAreaPoint, popup: Element, axis?: 'x' | 'y'): void;
  stop(): void;
  /** Started, and not ended by a rest. */
  isActive(): boolean;
  /**
   * Whether a hover at `point` is held back: inside the triangle and
   * closer to the popup. Each one held back restarts the rest timer, and
   * `onRest` runs if the pointer stays put.
   */
  contains(point: SafeAreaPoint, onRest: () => void): boolean;
  /**
   * The pointer left what it held back: its `onRest` won't run, since the
   * pointer no longer rests there. The area stays.
   */
  leave(): void;
}

/** The popup's corners reach this far past its near edge's ends. */
const SLACK = 8;

export function createSafeArea(options: SafeAreaOptions = {}): SafeArea {
  const restTimeout = options.restTimeout ?? 300;
  let apex: SafeAreaPoint | null = null;
  let last: SafeAreaPoint | null = null;
  let popup: Element | null = null;
  let axis: 'x' | 'y' = 'x';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hasRested = false;

  const clearRest = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  return {
    start(point, target, along = 'x') {
      clearRest();
      apex = point;
      last = point;
      popup = target;
      axis = along;
      hasRested = false;
    },
    stop() {
      clearRest();
      apex = last = popup = null;
    },
    isActive: () => apex !== null && !hasRested,
    contains(point, onRest) {
      if (!apex || !popup || hasRested || !popup.isConnected) return false;
      const rect = popup.getBoundingClientRect();
      const near =
        axis === 'x'
          ? rect.left >= apex.x
            ? rect.left
            : rect.right
          : rect.top >= apex.y
            ? rect.top
            : rect.bottom;
      const isInside =
        axis === 'x'
          ? isInTriangle(
              point,
              apex,
              { x: near, y: rect.top - SLACK },
              { x: near, y: rect.bottom + SLACK },
            )
          : isInTriangle(
              point,
              apex,
              { x: rect.left - SLACK, y: near },
              { x: rect.right + SLACK, y: near },
            );
      // Closer to the near edge than the last move, give or take a pixel.
      const isCloser =
        !last ||
        Math.abs(near - point[axis]) <= Math.abs(near - last[axis]) + 1;
      last = point;
      clearRest();
      if (!isInside || !isCloser) return false;
      timer = setTimeout(() => {
        timer = undefined;
        hasRested = true;
        onRest();
      }, restTimeout);
      return true;
    },
    leave: clearRest,
  };
}

/** Whether `p` lies in the triangle `a`, `b`, `c`, its edges included. */
function isInTriangle(
  p: SafeAreaPoint,
  a: SafeAreaPoint,
  b: SafeAreaPoint,
  c: SafeAreaPoint,
): boolean {
  const sign = (p1: SafeAreaPoint, p2: SafeAreaPoint, p3: SafeAreaPoint) =>
    (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
  const d1 = sign(p, a, b);
  const d2 = sign(p, b, c);
  const d3 = sign(p, c, a);
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNegative && hasPositive);
}
