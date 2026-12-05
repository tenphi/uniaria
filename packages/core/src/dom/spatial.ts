/**
 * Spatial focus (issue #114): a `move` for `createRovingFocus` that sends
 * each arrow to the nearest item on screen in its direction, measured from
 * the items' boxes as they are drawn (`nearestInDirection` in
 * `collections/`). For cards whose rows wrap at different widths, a
 * dashboard or a board, where neither a line nor a grid of fixed columns
 * fits.
 *
 * - The arrows are physical: Left goes left in either reading direction,
 *   since the items sit where they are drawn.
 * - Home and End go to the first and last key.
 * - An arrow with nothing that way stays on its item, so it doesn't scroll
 *   the page.
 * - Shift and Ctrl (Alt on Apple devices) move as the plain key does, as
 *   roving focus's arrows do, so a board that selects can extend its
 *   selection (`navigationIntentOf`). Other modifiers are left alone.
 */

import { arrowSpatialDirection, nearestInDirection } from '../collections';
import type { SpatialRect } from '../collections';
import { navigationIntentOf } from './events';

export interface SpatialMoveOptions {
  /** The keys focus can move to, in document order. */
  keys(): readonly string[];
  /** The element of an item, from its key: `ctx.itemElement('item', key)`. */
  element(key: string): Element | null;
  /** Where an item is; its element's `getBoundingClientRect()` by default. */
  rect?(element: Element, key: string): SpatialRect;
}

/** A `move` for `createRovingFocus` by the items' places on screen. */
export function spatialMove(
  options: SpatialMoveOptions,
): (key: string, event: KeyboardEvent) => string | undefined {
  const rectOf = (element: Element, key: string) =>
    options.rect?.(element, key) ?? element.getBoundingClientRect();
  return (key, event) => {
    if (!navigationIntentOf(event)) return undefined;
    const keys = options.keys();
    if (event.key === 'Home') return keys[0] ?? key;
    if (event.key === 'End') return keys[keys.length - 1] ?? key;
    const direction = arrowSpatialDirection(event.key);
    if (direction === null) return undefined;
    const from = options.element(key);
    if (!from) return keys[0] ?? key;
    const candidates: { key: string; rect: SpatialRect }[] = [];
    for (const each of keys) {
      if (each === key) continue;
      const element = options.element(each);
      if (element) candidates.push({ key: each, rect: rectOf(element, each) });
    }
    return nearestInDirection(rectOf(from, key), candidates, direction) ?? key;
  };
}
