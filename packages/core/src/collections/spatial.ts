/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/focus/spatial.ts):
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
 * Spatial navigation (issue #114): the box nearest another in a direction,
 * for layouts that aren't a line or a regular grid, such as cards whose rows
 * wrap at different widths, a dashboard or a board. `spatialMove` in `dom/`
 * turns it into a `move` for `createRovingFocus`.
 *
 * A box whose center lies inside the 45° cone ahead comes first, and
 * distance to the side counts double, so a box straight ahead beats a
 * closer one off to the side (UI SDK's scoring).
 *
 * DOM-free: boxes are plain rectangles, such as
 * `getBoundingClientRect()` returns.
 */

/** A box on screen. */
export interface SpatialRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export type SpatialDirection = 'up' | 'down' | 'left' | 'right';

const VECTORS: Record<SpatialDirection, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

/** The direction an arrow key points on screen, or `null` for other keys. */
export function arrowSpatialDirection(key: string): SpatialDirection | null {
  switch (key) {
    case 'ArrowUp':
      return 'up';
    case 'ArrowDown':
      return 'down';
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    default:
      return null;
  }
}

/**
 * The key of the candidate nearest `from` in `direction`, or `undefined`
 * when no candidate's center lies that way.
 */
export function nearestInDirection<Key>(
  from: SpatialRect,
  candidates: Iterable<{ readonly key: Key; readonly rect: SpatialRect }>,
  direction: SpatialDirection,
): Key | undefined {
  const [dx, dy] = VECTORS[direction];
  const centerX = (from.left + from.right) / 2;
  const centerY = (from.top + from.bottom) / 2;
  let best: { key: Key; score: number; isInCone: boolean } | undefined;
  for (const { key, rect } of candidates) {
    const x = (rect.left + rect.right) / 2 - centerX;
    const y = (rect.top + rect.bottom) / 2 - centerY;
    const ahead = x * dx + y * dy;
    if (ahead <= 0) continue;
    const aside = Math.abs(dx !== 0 ? y : x);
    const isInCone = aside <= ahead;
    const score = ahead + aside * 2;
    if (
      !best ||
      (isInCone && !best.isInCone) ||
      (isInCone === best.isInCone && score < best.score)
    ) {
      best = { key, score, isInCone };
    }
  }
  return best?.key;
}
