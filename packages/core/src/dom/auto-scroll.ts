/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/drag-and-drop/auto-scroll.ts):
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
 * Scrolling while a pointer drags near an edge (issues #111 and #123), so
 * a drag reaches what's out of view: a row past the bottom of a long list,
 * a column off the side of a board. UI SDK's `createAutoScroll`.
 *
 * - **Edges.** Within `edge` px (48) of a scroller's edge, it scrolls, the
 *   faster the closer, up to `speed` px a frame (18). A band is never wider
 *   than a third of its scroller, so a short list keeps a calm middle.
 * - **Which scroller.** The one under the pointer, the innermost first,
 *   each axis on its own, then the page, up and down only. One that can't
 *   go further hands over to the next one out.
 * - **Past the edge.** Once over a scroller, a pointer past its edge, in
 *   line with it (above a list, outside the window), keeps scrolling it at
 *   full speed, until it moves over something else.
 * - **Holding still.** It scrolls every frame while the pointer rests near
 *   an edge, and `onScroll` runs after each frame that moved, with how far
 *   each scroller went since the drag began, so the drag finds its target
 *   again and keeps its item under the pointer.
 * - **Any scroll.** A scroll it didn't do, of the page or of an element
 *   that was under the pointer as the drag began (the wheel, the keyboard,
 *   a script), runs `onScroll` the same way, so content moving under a
 *   pointer at rest is followed whoever scrolled it.
 * - **The end stays put.** A scroller never goes past the end it had when
 *   the drag began scrolling it. An item the consumer translates to follow
 *   the pointer adds the distance scrolled to the scroll area, which would
 *   otherwise move the end away every frame and scroll on past the content.
 *   Content added during the drag (a list that loads more) is reached by
 *   the next one.
 *
 * React Aria's `useAutoScroll` serves native drag and drop in WebKit on
 * macOS only, the one browser that doesn't scroll for it, from a fixed
 * 20 px band; pointer drags get no scrolling there, so UI SDK's behavior
 * stands. `createReorder`, `createMove`, `createLasso` and
 * `createCellRange` use it (`autoScroll`).
 */

/** How far a scroller's sides are covered, like a sticky header, in px. */
export type AutoScrollInset =
  | number
  | {
      readonly top?: number;
      readonly right?: number;
      readonly bottom?: number;
      readonly left?: number;
    };

/** How an auto scroll goes: what the drags' `autoScroll` option takes. */
export interface AutoScrollSettings {
  /** How far in from an edge scrolling starts, in px; 48. */
  readonly edge?: number;
  /** The fastest it scrolls, in px a frame, with the pointer at the edge; 18. */
  readonly speed?: number;
  /**
   * How much of a scroller other content covers from each side, like a
   * sticky header: its edge starts past that. Called with each scroller,
   * the page as `document.scrollingElement`.
   */
  inset?(scroller: Element): AutoScrollInset | undefined;
}

/** How far one scroller has gone since the drag began, in px. */
export interface AutoScrolled {
  readonly scroller: Element;
  readonly x: number;
  readonly y: number;
}

export interface AutoScrollOptions extends AutoScrollSettings {
  /** The document the pointer is in; the global one by default. */
  readonly document?: Document;
  /**
   * The element under the pointer to look past, like the dragged copy,
   * so the scrollers under it are found rather than its own.
   */
  ignore?(): Element | null | undefined;
  /**
   * Runs after each frame that scrolled, and after a scroll of anything
   * around the pointer that it didn't do.
   */
  onScroll?(details: { readonly scrolled: readonly AutoScrolled[] }): void;
}

export interface AutoScroll {
  /** The pointer is at `x`, `y` in the viewport: scrolls while it's near an edge. */
  update(x: number, y: number): void;
  /** Stops scrolling and forgets the drag, as it ends. */
  stop(): void;
}

/**
 * How far each scroller around `element` has gone, summed: what a dragged
 * item inside them needs to stay under a pointer that didn't move.
 */
export function scrolledAround(
  element: Element | null | undefined,
  scrolled: readonly AutoScrolled[],
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  if (!element) return { x, y };
  for (const each of scrolled) {
    if (each.scroller !== element && each.scroller.contains(element)) {
      x += each.x;
      y += each.y;
    }
  }
  return { x, y };
}

function sidesOf(inset: AutoScrollInset | undefined) {
  if (typeof inset === 'number') {
    return { top: inset, right: inset, bottom: inset, left: inset };
  }
  return {
    top: inset?.top ?? 0,
    right: inset?.right ?? 0,
    bottom: inset?.bottom ?? 0,
    left: inset?.left ?? 0,
  };
}

/** How fast along one axis: negative toward its start, by how deep in the band. */
function velocityAt(
  at: number,
  start: number,
  end: number,
  edge: number,
  speed: number,
): number {
  const band = Math.min(edge, (end - start) / 3);
  if (band <= 0) return 0;
  if (at < start + band)
    return -speed * Math.min(1, (start + band - at) / band);
  if (at > end - band) return speed * Math.min(1, (at - (end - band)) / band);
  return 0;
}

export function createAutoScroll(options: AutoScrollOptions = {}): AutoScroll {
  let point: { x: number; y: number } | null = null;
  let frame = 0;
  let starts = new Map<Element, { x: number; y: number }>();
  /** How far each scroller goes, read as the drag first scrolls it. */
  let ends = new Map<Element, { x: number; y: number }>();
  /** The scroller the pointer was last over, which a pointer past its edge keeps. */
  let last: Element | null = null;

  const doc = () =>
    options.document ??
    (typeof document === 'undefined' ? undefined : document);
  const pageOf = (d: Document) => d.scrollingElement ?? d.documentElement;

  const canScroll = (element: Element, axis: 'x' | 'y') => {
    const view = element.ownerDocument.defaultView;
    if (!view) return false;
    const style = view.getComputedStyle(element);
    const overflow = axis === 'x' ? style.overflowX : style.overflowY;
    return (
      /auto|scroll|overlay/.test(overflow) &&
      (axis === 'x'
        ? element.scrollWidth > element.clientWidth
        : element.scrollHeight > element.clientHeight)
    );
  };

  const positionOf = (element: Element) => {
    const d = element.ownerDocument;
    const view = d.defaultView;
    return element === pageOf(d) && view
      ? { x: view.scrollX, y: view.scrollY }
      : { x: element.scrollLeft, y: element.scrollTop };
  };

  /** Scrolls `element` along `axis`, and says whether it moved. */
  const scrollBy = (element: Element, axis: 'x' | 'y', velocity: number) => {
    const before = positionOf(element);
    if (!starts.has(element)) starts.set(element, before);
    let end = ends.get(element);
    if (!end) {
      end = {
        x: element.scrollWidth - element.clientWidth,
        y: element.scrollHeight - element.clientHeight,
      };
      ends.set(element, end);
    }
    // Positions run from 0 to the end, or from minus the end to 0 where the
    // axis runs right to left; the browser keeps them on the right side.
    const by =
      Math.max(-end[axis], Math.min(end[axis], before[axis] + velocity)) -
      before[axis];
    // At the end, or past it after a scroll of the user's own.
    if (Math.sign(by) !== Math.sign(velocity)) return false;
    const d = element.ownerDocument;
    if (element === pageOf(d)) {
      d.defaultView?.scrollBy(axis === 'x' ? by : 0, axis === 'y' ? by : 0);
    } else if (axis === 'x') {
      element.scrollLeft += by;
    } else {
      element.scrollTop += by;
    }
    return positionOf(element)[axis] !== before[axis];
  };

  const tick = () => {
    frame = 0;
    const d = doc();
    const view = d?.defaultView;
    if (!point || !d || !view) return;
    const edge = options.edge ?? 48;
    const speed = options.speed ?? 18;
    const ignored = options.ignore?.();
    const hit =
      d
        .elementsFromPoint(point.x, point.y)
        .find((node) => !ignored?.contains(node)) ?? null;
    let element: Element | null = hit;
    // Past the edge of the scroller it was over, over the space around it
    // or out of the window, not over another list.
    if (last?.isConnected && (!hit || (hit !== last && hit.contains(last)))) {
      element = last;
    } else {
      let under = hit;
      while (under && !canScroll(under, 'x') && !canScroll(under, 'y')) {
        under = under.parentElement;
      }
      last = under;
    }
    let hasMoved = false;
    const done = { x: false, y: false };
    const page = pageOf(d);
    for (; element && !(done.x && done.y); element = element.parentElement) {
      if (element === page) break;
      const rect = element.getBoundingClientRect();
      let inset: ReturnType<typeof sidesOf> | undefined;
      for (const axis of ['x', 'y'] as const) {
        // Past a top or bottom edge scrolls only in line with the scroller.
        const isInLine =
          axis === 'x'
            ? point.y >= rect.top && point.y <= rect.bottom
            : point.x >= rect.left && point.x <= rect.right;
        if (done[axis] || !isInLine || !canScroll(element, axis)) continue;
        inset ??= sidesOf(options.inset?.(element));
        const velocity =
          axis === 'x'
            ? velocityAt(
                point.x,
                rect.left + inset.left,
                rect.right - inset.right,
                edge,
                speed,
              )
            : velocityAt(
                point.y,
                rect.top + inset.top,
                rect.bottom - inset.bottom,
                edge,
                speed,
              );
        if (velocity && scrollBy(element, axis, velocity)) {
          done[axis] = hasMoved = true;
        }
      }
    }
    if (!done.y) {
      const inset = sidesOf(options.inset?.(page));
      const velocity = velocityAt(
        point.y,
        inset.top,
        view.innerHeight - inset.bottom,
        edge,
        speed,
      );
      if (velocity && scrollBy(page, 'y', velocity)) hasMoved = true;
    }
    if (hasMoved) report();
    // `onScroll` may have stopped it.
    if (point) frame = view.requestAnimationFrame(tick);
  };

  /** How far each scroller went, as last reported, so a scroll reports once. */
  let reported = '';
  const report = () => {
    const scrolled = [...starts].map(([scroller, start]) => {
      const at = positionOf(scroller);
      return { scroller, x: at.x - start.x, y: at.y - start.y };
    });
    const distances = scrolled.map(({ x, y }) => `${x},${y}`).join(';');
    if (distances === reported) return;
    reported = distances;
    options.onScroll?.({
      scrolled: scrolled.filter(({ x, y }) => x !== 0 || y !== 0),
    });
  };

  /** The document whose scrolls are followed, from the drag's first update. */
  let watched: Document | null = null;
  // A scroll of the user's own (the wheel, the keyboard, a script) moves
  // content under a pointer at rest as an auto scroll does.
  const onAnyScroll = (event: Event) => {
    const { target } = event;
    if (target === watched || starts.has(target as Element)) report();
  };
  /**
   * Records where every scroller around the pointer is as the drag begins,
   * so a scroll that isn't this drag's own reports how far it went too.
   */
  const watch = (d: Document, x: number, y: number) => {
    watched = d;
    const page = pageOf(d);
    starts.set(page, positionOf(page));
    for (const hit of d.elementsFromPoint(x, y)) {
      for (let node: Element | null = hit; node; node = node.parentElement) {
        if (starts.has(node)) break;
        starts.set(node, positionOf(node));
      }
    }
    reported = [...starts].map(() => '0,0').join(';');
    d.addEventListener('scroll', onAnyScroll, { capture: true, passive: true });
  };

  return {
    update(x, y) {
      point = { x, y };
      const d = doc();
      if (d && !watched) watch(d, x, y);
      const view = d?.defaultView;
      if (!frame && view) frame = view.requestAnimationFrame(tick);
    },
    stop() {
      point = null;
      last = null;
      starts = new Map();
      ends = new Map();
      reported = '';
      watched?.removeEventListener('scroll', onAnyScroll, { capture: true });
      watched = null;
      if (frame) doc()?.defaultView?.cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
