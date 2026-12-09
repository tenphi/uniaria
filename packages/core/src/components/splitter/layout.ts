/*
 * Portions adapted from UI SDK
 * (packages/core/src/components/resizable/resizable-layout.ts):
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
 * The splitter's layout math (spec, `./spec.md`), with no DOM: sizes and
 * their units, the bounds each panel puts on the layout, and how a layout
 * moves when a handle does. UI SDK's `resizable` rules, with its locked
 * handles (`disabledHandleKeys`: a move stops at one, as UI SDK's
 * `shrinkable` does), plus `keepPixels` for panels that keep their size when
 * the space changes (Resolved questions 2).
 *
 * A layout here is an array in panel order; the definition keys it. Handle
 * `i` sits between panels `i` and `i + 1`; `locked[i]` says it can't move.
 */

/** A size: a number is percent; `px` and `rem` keep their unit. */
export type SplitterSize = number | `${number}px` | `${number}rem`;

/** What a panel allows, in percent of the space the panels share. */
export interface PanelBounds {
  readonly min: number;
  readonly max: number;
  readonly isCollapsible: boolean;
  /** The size it collapses to, at most `min`. */
  readonly collapsed: number;
  /** Where it starts, if it says and the space is known. */
  readonly initial: number | undefined;
}

/** A panel's sizes, as the consumer wrote them. */
export interface PanelSizes {
  readonly defaultSize?: SplitterSize;
  readonly minSize?: SplitterSize;
  readonly maxSize?: SplitterSize;
  readonly isCollapsible?: boolean;
  readonly collapsedSize?: SplitterSize;
}

/** Sizes closer than this are the same: drags divide pixels by the space. */
export const EPSILON = 1e-6;

export const isSameSize = (a: number, b: number): boolean =>
  Math.abs(a - b) < EPSILON;

export function isSameLayout(
  a: readonly number[],
  b: readonly number[],
): boolean {
  return (
    a.length === b.length &&
    a.every((size, index) => isSameSize(size, b[index]!))
  );
}

const sum = (sizes: readonly number[]) =>
  sizes.reduce((total, size) => total + size, 0);

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/** Whether a size needs the space in pixels: `"240px"` and `"16rem"` do. */
export const isAbsolute = (size: SplitterSize | undefined): boolean =>
  typeof size === 'string' && /(px|rem)\s*$/.test(size);

/**
 * A size in percent of `space`, the pixels the panels share. Pixel and rem
 * sizes are unknown until the space is measured.
 */
export function toPercent(
  size: SplitterSize | undefined,
  space: number,
  remSize = 16,
): number | undefined {
  if (size === undefined) return undefined;
  const value = typeof size === 'number' ? size : parseFloat(size);
  if (Number.isNaN(value)) return undefined;
  if (!isAbsolute(size)) return value;
  if (space <= 0) return undefined;
  const pixels = String(size).trim().endsWith('rem') ? value * remSize : value;
  return (pixels / space) * 100;
}

export function boundsOf(
  sizes: PanelSizes,
  space: number,
  remSize?: number,
): PanelBounds {
  const min = clamp(toPercent(sizes.minSize, space, remSize) ?? 0, 0, 100);
  const max = clamp(toPercent(sizes.maxSize, space, remSize) ?? 100, min, 100);
  const initial = toPercent(sizes.defaultSize, space, remSize);
  return {
    min,
    max,
    isCollapsible: sizes.isCollapsible === true,
    collapsed: clamp(
      toPercent(sizes.collapsedSize, space, remSize) ?? 0,
      0,
      min,
    ),
    initial: initial === undefined ? undefined : clamp(initial, 0, 100),
  };
}

/** The smallest a panel gets: collapsed if it can, else its minimum. */
export const lowest = (panel: PanelBounds): number =>
  panel.isCollapsible ? panel.collapsed : panel.min;

export const isCollapsed = (panel: PanelBounds, size: number): boolean =>
  panel.isCollapsible &&
  size <= panel.collapsed + EPSILON &&
  panel.collapsed < panel.min;

/** Whether a panel may be this size: within its bounds, or collapsed. */
function isAllowed(panel: PanelBounds, size: number): boolean {
  if (size >= panel.min - EPSILON && size <= panel.max + EPSILON) return true;
  return panel.isCollapsible && isSameSize(size, panel.collapsed);
}

/**
 * The size a panel takes when asked for `target`, coming from `current`.
 * Between collapsed and its minimum it snaps to one or the other: an open
 * panel collapses once the target falls below `threshold` of that span,
 * and a collapsed one opens once the target passes the same share from the
 * other end. A pointer uses half the span (Pointer and touch); keys use all
 * of it, so one step past the minimum collapses and one step out of
 * collapsed opens (Keyboard).
 */
export function settle(
  panel: PanelBounds,
  target: number,
  current: number,
  threshold = 0.5,
): number {
  if (target >= panel.min - EPSILON) return clamp(target, panel.min, panel.max);
  if (!panel.isCollapsible) return panel.min;
  const span = panel.min - panel.collapsed;
  if (current <= panel.collapsed + EPSILON) {
    return target > panel.collapsed + span * (1 - threshold) + EPSILON
      ? panel.min
      : panel.collapsed;
  }
  return target < panel.collapsed + span * threshold - EPSILON
    ? panel.collapsed
    : panel.min;
}

/** No handle locked. */
const UNLOCKED: readonly boolean[] = [];

/**
 * The panels a move shrinks, from the handle outward: the one next to it,
 * then each one past it, up to a locked handle, since shrinking the panel
 * past one would move it.
 */
function shrinkable(
  count: number,
  handle: number,
  isForward: boolean,
  locked: readonly boolean[],
) {
  const indices: number[] = [];
  if (isForward) {
    for (let index = handle + 1; index < count; index++) {
      if (index > handle + 1 && locked[index - 1]) break;
      indices.push(index);
    }
  } else {
    for (let index = handle; index >= 0; index--) {
      if (index < handle && locked[index]) break;
      indices.push(index);
    }
  }
  return indices;
}

/**
 * The layout after moving handle `handle` by `delta` percent; positive
 * moves it toward the end. The panel on the side it moves away from grows;
 * the other side shrinks from the handle outward, so a panel at its
 * minimum passes the rest to the next one (Keyboard), up to a locked
 * handle. Returns the same array when nothing can move, as for a locked
 * handle.
 */
export function resizeAt(
  layout: readonly number[],
  panels: readonly PanelBounds[],
  handle: number,
  delta: number,
  threshold = 0.5,
  locked: readonly boolean[] = UNLOCKED,
): readonly number[] {
  if (
    Math.abs(delta) < EPSILON ||
    handle < 0 ||
    handle >= layout.length - 1 ||
    locked[handle]
  ) {
    return layout;
  }
  const isForward = delta > 0;
  const pivot = isForward ? handle : handle + 1;
  const shrinking = shrinkable(layout.length, handle, isForward, locked);
  const start = layout[pivot]!;
  const room = panels[pivot]!.max - start;
  const capacity = sum(
    shrinking.map((index) =>
      Math.max(0, layout[index]! - lowest(panels[index]!)),
    ),
  );
  const asked = Math.min(Math.abs(delta), room, capacity);
  const wanted =
    settle(panels[pivot]!, start + asked, start, threshold) - start;
  if (wanted <= EPSILON) return layout;

  const next = layout.slice();
  let given = 0;
  for (const index of shrinking) {
    const remaining = wanted - given;
    if (remaining <= EPSILON) break;
    const size = layout[index]!;
    const panel = panels[index]!;
    let settled = Math.min(
      size,
      settle(panel, size - remaining, size, threshold),
    );
    // A collapse that frees more than the growing panel can take stops at
    // the minimum instead.
    if (given + size - settled > room + EPSILON) {
      settled = Math.min(size, Math.max(panel.min, size - remaining));
    }
    next[index] = settled;
    given += size - settled;
  }
  // Too little freed to open a collapsed panel, or to reach a size it
  // allows.
  if (given <= EPSILON || !isAllowed(panels[pivot]!, start + given)) {
    return layout;
  }
  next[pivot] = start + given;
  return next;
}

/** How far Home moves a handle: its panel down to its smallest. */
export const homeDelta = (
  layout: readonly number[],
  panels: readonly PanelBounds[],
  handle: number,
): number => lowest(panels[handle]!) - layout[handle]!;

/** How far End moves a handle: its panel up to its largest. */
export const endDelta = (
  layout: readonly number[],
  panels: readonly PanelBounds[],
  handle: number,
): number => panels[handle]!.max - layout[handle]!;

/**
 * The range a handle's panel can take from here: its `aria-valuemin` and
 * `aria-valuemax`, stopping at the other locked handles. A locked handle
 * keeps its own range, so a screen reader still reads its size.
 */
export function handleBounds(
  layout: readonly number[],
  panels: readonly PanelBounds[],
  handle: number,
  locked: readonly boolean[] = UNLOCKED,
): { readonly min: number; readonly max: number } {
  const others = locked[handle]
    ? locked.map((isLocked, index) => isLocked && index !== handle)
    : locked;
  const reach = (delta: number) =>
    resizeAt(layout, panels, handle, delta, 1, others)[handle]!;
  return {
    min: reach(homeDelta(layout, panels, handle)),
    max: reach(endDelta(layout, panels, handle)),
  };
}

/** Where each handle sits, in percent from the start. */
function edges(layout: readonly number[]): number[] {
  const result: number[] = [];
  let total = 0;
  for (let index = 0; index < layout.length - 1; index++) {
    total += layout[index]!;
    result.push(total);
  }
  return result;
}

/**
 * `next` with every locked handle where it sits in `current`, the panels
 * between two of them scaled to the room between them, so a layout an
 * agent sets in rounded numbers keeps them exactly. `null` when a locked
 * handle would move more than `tolerance`, or a scaled panel would leave
 * its bounds, which fitting would then take back from a locked handle.
 */
export function keepLocked(
  current: readonly number[],
  next: readonly number[],
  locked: readonly boolean[],
  panels: readonly PanelBounds[],
  tolerance: number,
): readonly number[] | null {
  if (!locked.some(Boolean)) return next;
  const was = edges(current);
  const now = edges(next);
  if (
    was.some(
      (edge, index) =>
        locked[index] && Math.abs(edge - now[index]!) > tolerance,
    )
  ) {
    return null;
  }
  const result = next.slice();
  let first = 0;
  for (let handle = 0; handle <= was.length; handle++) {
    if (handle < was.length && !locked[handle]) continue;
    // Panels `first` to `handle` sit between two locked handles, or an end.
    const room = sum(current.slice(first, handle + 1));
    const given = sum(next.slice(first, handle + 1));
    for (let index = first; index <= handle; index++) {
      result[index] =
        given > EPSILON
          ? (next[index]! / given) * room
          : index === handle
            ? room
            : 0;
    }
    first = handle + 1;
  }
  return result.every((size, index) => isAllowed(panels[index]!, size))
    ? result
    : null;
}

/**
 * A layout every panel allows that adds up to 100: scaled to 100 when it
 * doesn't, each size settled into its panel's bounds, and what that leaves
 * over or short shared out in order. Collapsed panels stay collapsed.
 */
export function fitLayout(
  layout: readonly number[],
  panels: readonly PanelBounds[],
): number[] {
  const total = sum(layout);
  const scale = total > EPSILON && !isSameSize(total, 100) ? 100 / total : 1;
  const next = layout.map((size, index) =>
    settle(panels[index]!, size * scale, size * scale),
  );
  let left = 100 - sum(next);
  for (
    let index = 0;
    index < next.length && Math.abs(left) > EPSILON;
    index++
  ) {
    const panel = panels[index]!;
    if (isCollapsed(panel, next[index]!)) continue;
    const change =
      left > 0
        ? Math.min(left, panel.max - next[index]!)
        : Math.max(left, panel.min - next[index]!);
    next[index]! += change;
    left -= change;
  }
  // The rest goes to the last panel it fits, which can open a collapsed
  // one; when it fits none, the last open panel takes it.
  if (Math.abs(left) > EPSILON && next.length > 0) {
    let target = next.length - 1;
    while (target >= 0 && !isAllowed(panels[target]!, next[target]! + left)) {
      target--;
    }
    if (target < 0) {
      target = next.length - 1;
      while (target >= 0 && isCollapsed(panels[target]!, next[target]!)) {
        target--;
      }
    }
    next[target >= 0 ? target : next.length - 1]! += left;
  }
  return next;
}

/**
 * Where panels start: their `defaultSize`, and what's left shared by the
 * panels without one.
 */
export function initialLayout(panels: readonly PanelBounds[]): number[] {
  const given = panels.filter((panel) => panel.initial !== undefined);
  const left = Math.max(0, 100 - sum(given.map((panel) => panel.initial!)));
  const share =
    panels.length > given.length ? left / (panels.length - given.length) : 0;
  return fitLayout(
    panels.map((panel) => panel.initial ?? share),
    panels,
  );
}

/**
 * The layout for `keys` from one by key (a saved layout, or the one before
 * panels came or went): panels it has keep their sizes relative to each
 * other, new ones start at their `defaultSize` or an even share, and the
 * result fits.
 */
export function carryLayout(
  previous: Readonly<Record<string, number>>,
  keys: readonly string[],
  panels: readonly PanelBounds[],
): number[] {
  const isKept = (key: string) =>
    Object.prototype.hasOwnProperty.call(previous, key) &&
    typeof previous[key] === 'number' &&
    Number.isFinite(previous[key]);
  if (!keys.some(isKept)) return initialLayout(panels);
  const fresh = keys.map((key, index) =>
    isKept(key) ? undefined : (panels[index]!.initial ?? 100 / keys.length),
  );
  const keptTotal = sum(keys.map((key) => (isKept(key) ? previous[key]! : 0)));
  const room = Math.max(0, 100 - sum(fresh.map((size) => size ?? 0)));
  return fitLayout(
    keys.map(
      (key, index) =>
        fresh[index] ??
        ((isKept(key) ? previous[key]! : 0) / (keptTotal || 1)) * room,
    ),
    panels,
  );
}

/**
 * The layout with one panel at `target`, through the handle after it, or
 * the one before it when that gets closer, as for the last panel; a locked
 * handle moves nothing.
 */
export function resizePanel(
  layout: readonly number[],
  panels: readonly PanelBounds[],
  index: number,
  target: number,
  threshold = 1,
  locked: readonly boolean[] = UNLOCKED,
): readonly number[] {
  const delta = target - layout[index]!;
  const candidates: (readonly number[])[] = [];
  if (index < layout.length - 1) {
    candidates.push(resizeAt(layout, panels, index, delta, threshold, locked));
  }
  if (index > 0) {
    candidates.push(
      resizeAt(layout, panels, index - 1, -delta, threshold, locked),
    );
  }
  let best = layout;
  for (const candidate of candidates) {
    if (
      Math.abs(candidate[index]! - target) <
      Math.abs(best[index]! - target) - EPSILON
    ) {
      best = candidate;
    }
  }
  return best;
}

/**
 * The panel Enter and a double-click on a handle collapse or expand: the
 * one before it, as the APG's primary pane, or the one after when only that
 * one can collapse.
 */
export function toggleTarget(
  panels: readonly PanelBounds[],
  handle: number,
): number | null {
  if (panels[handle]?.isCollapsible) return handle;
  if (panels[handle + 1]?.isCollapsible) return handle + 1;
  return null;
}

/**
 * The layout once the space goes from `from` to `to` pixels: a panel that
 * keeps its size keeps its pixels, and the others share the difference by
 * their sizes (Resolved questions 2). Not fitted: the caller fits it to the bounds at the new space.
 */
export function keepPixels(
  layout: readonly number[],
  keeps: readonly boolean[],
  from: number,
  to: number,
): number[] {
  if (from <= 0 || to <= 0 || !keeps.some(Boolean)) return layout.slice();
  const next = layout.map((size, index) =>
    keeps[index] ? (size * from) / to : size,
  );
  const kept = sum(next.filter((_, index) => keeps[index]));
  const others = sum(layout.filter((_, index) => !keeps[index]));
  const room = Math.max(0, 100 - kept);
  return next.map((size, index) =>
    keeps[index]
      ? size
      : others > EPSILON
        ? (layout[index]! / others) * room
        : room / (layout.length - keeps.filter(Boolean).length || 1),
  );
}
