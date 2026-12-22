/**
 * Items that slide to their new place when a list changes (motion spec,
 * Step 3): a reorder, a removed tag, a sorted table.
 *
 * - **The last place of each item is kept,** and compared with the new one
 *   after a change. The difference is put on `translate`, so the item still
 *   shows where it was, and springs to nothing. An item caught on its way
 *   goes on from where it shows, at the speed it has.
 * - **Places are layout offsets,** from the container: neither a scroll, nor
 *   a transform, nor an item's own motion changes them. So an item placed
 *   with a transform of its own doesn't slide.
 * - **When.** Items attached or detached, and a change of `watch()`: what
 *   the order comes from. It measures in a microtask, once the binder has
 *   written and the framework has put every node in place (React and Vue
 *   report a removed element before they remove it), and before the browser
 *   paints. So several changes in one update are one motion.
 * - **Anything else that moves an item slides nothing:** a window resized, a
 *   row opened. One `ResizeObserver` on the container and the items keeps
 *   the places right after it.
 * - **Items that enter have no last place,** so they appear where they are,
 *   and one that leaves is gone: both are the consumer's CSS.
 * - **Reads first, writes after:** a list measures with one layout, whatever
 *   its length.
 */

import { prefersReducedMotion } from '../dom/motion';
import { partEffect, partElement } from '../dom/types';
import type { InteractionContext } from '../dom/types';
import type { SpringOptions } from './curve';
import { createSpring } from './spring';
import type { ElementSpring } from './spring';

/** What layout motion needs of `setup()`'s context. */
export interface LayoutMotionContext extends InteractionContext {
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
}

export interface LayoutMotionOptions extends SpringOptions {
  /** The item part whose elements slide. */
  readonly part: string;
  /** The part they are in, which their places are measured from: `root`. */
  readonly container?: string;
  /**
   * What the items' places come from, such as the collection or the sorted
   * column: they are measured again when it changes. Not needed for items
   * that only come and go.
   */
  watch?(): unknown;
  /** How much later each item starts than the one before, in ms. */
  readonly stagger?: number;
}

export interface LayoutMotion {
  /**
   * Measures the items and slides the ones that moved: after a change
   * nothing above hears of, such as a class that lays the list out as a
   * grid.
   */
  update(): void;
}

interface Place {
  readonly x: number;
  readonly y: number;
}

interface Item {
  readonly element: HTMLElement;
  /** Where it was last, or `null` for one that wasn't on screen. */
  place: Place | null;
  spring: ElementSpring | null;
}

/** Where an element is laid out on its page, whatever transforms do. */
function placeOf(element: HTMLElement): Place {
  let x = element.offsetLeft;
  let y = element.offsetTop;
  let parent = element.offsetParent as HTMLElement | null;
  while (parent) {
    x += parent.offsetLeft + parent.clientLeft;
    y += parent.offsetTop + parent.clientTop;
    parent = parent.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

/** Slides the items of `part` when their places change. Call it in `setup()`. */
export function createLayoutMotion(
  ctx: LayoutMotionContext,
  options: LayoutMotionOptions,
): LayoutMotion {
  const part = options.container ?? 'root';
  const items = new Set<Item>();
  let observer: ResizeObserver | null = null;
  let isQueued = false;
  let isMeasured = false;

  /** Reads every place, then slides what moved unless it `isStill`. */
  const measure = (isStill = false) => {
    const container = partElement(ctx, part);
    // Hidden, everything is at 0: the last places stay for when it shows.
    if (!container || !container.getClientRects().length) return;
    isMeasured = true;
    const origin = placeOf(container);
    const moved: { item: Item; place: Place; x: number; y: number }[] = [];
    for (const item of items) {
      const { element, place: last } = item;
      const { x, y } = placeOf(element);
      const place = element.getClientRects().length
        ? { x: x - origin.x, y: y - origin.y }
        : null;
      item.place = place;
      if (!last || !place) continue;
      const by = { x: last.x - place.x, y: last.y - place.y };
      if (by.x || by.y) moved.push({ item, place, ...by });
    }
    if (isStill || !moved.length || prefersReducedMotion(container)) return;
    // In reading order, whatever order they attached in.
    moved.sort((a, b) => a.place.y - b.place.y || a.place.x - b.place.x);
    moved.forEach(({ item, x, y }, index) => {
      slide(item, x, y, index * (options.stagger ?? 0));
    });
  };

  const slide = (item: Item, x: number, y: number, turn: number) => {
    // One caught on its way goes on at once: waiting would stop it.
    const delay = item.spring ? 0 : turn;
    const spring = (item.spring ??= createSpring(item.element, options));
    const velocity = { x: spring.velocity('x'), y: spring.velocity('y') };
    spring.set({ x: spring.value('x') + x, y: spring.value('y') + y });
    spring.to({ x: 0, y: 0 }, { velocity, delay });
    const { settled } = spring;
    void settled.then(() => {
      // At rest in its place, it needs no `translate`, which would make it
      // a layer of its own.
      if (spring.settled !== settled) return;
      spring.cancel();
      item.spring = null;
    });
  };

  const queue = () => {
    // Nothing to compare with yet: a list needs no layout as it mounts.
    if (isQueued || !isMeasured) return;
    isQueued = true;
    queueMicrotask(() => {
      isQueued = false;
      measure();
    });
  };

  const observe = (element: HTMLElement) => {
    const view = element.ownerDocument.defaultView;
    if (typeof view?.ResizeObserver !== 'function') return undefined;
    // Its first report, on the next frame, is the first measurement.
    const target = (observer ??= new view.ResizeObserver(() => measure(true)));
    target.observe(element);
    return () => target.unobserve(element);
  };

  partEffect(ctx, part, (container) => {
    const stop = observe(container);
    return () => {
      stop?.();
      isMeasured = false;
      for (const item of items) item.place = null;
    };
  });
  ctx.itemEffect(options.part, (_key, target) => {
    const element = target as HTMLElement;
    const item: Item = { element, place: null, spring: null };
    items.add(item);
    const stop = observe(element);
    queue();
    return () => {
      stop?.();
      items.delete(item);
      item.spring?.cancel();
      queue();
    };
  });
  if (options.watch) ctx.watch(() => options.watch!(), queue);

  return { update: () => measure() };
}
