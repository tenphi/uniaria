/*
 * Portions adapted from UI SDK (packages/core/src/testing/composite.ts):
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
 * Moving through a composite widget's items with keys, as the APG patterns
 * describe it: one tab stop, arrows to the next and previous item, Home and
 * End, and typeahead, each checked after its key. Adapted from UI SDK's
 * `composite.ts`.
 */

import {
  accessibleName,
  describeElement,
  isDisabledElement,
  roleOf,
  tabStops,
} from './aria';
import type { Arrows, PatternContext } from './pattern-context';
import { STOPPED } from './pattern-context';

/**
 * A composite widget: its container, its items as they are now, and how
 * problems name them.
 */
export interface Composite {
  readonly container: Element;
  readonly items: () => Element[];
  /** What an item is called in a problem, like "option". */
  readonly noun: string;
  /** The APG pattern a problem cites, like "listbox". */
  readonly source: string;
}

/**
 * The item that has focus: the focused one, or the one `aria-activedescendant`
 * names.
 */
export function currentItem(
  context: PatternContext,
  composite: Composite,
): Element | undefined {
  const active = context.active();
  const items = composite.items();
  const descendant = active?.getAttribute('aria-activedescendant');
  if (descendant) return items.find((item) => item.id === descendant);
  if (!active) return undefined;
  // The innermost item holding focus, since a tree's items hold their children.
  return (
    items.find((item) => item === active) ??
    items.filter((item) => item.contains(active)).at(-1)
  );
}

interface Scan {
  /** The items on the way, the one reached included. */
  readonly passed: Element[];
  readonly hasReached: boolean;
}

/**
 * The items from `start` one way up to the first enabled one. Disabled
 * items on the way count too, since some patterns keep them focusable.
 */
function scan(items: readonly Element[], start: number, step: number): Scan {
  const passed: Element[] = [];
  for (let index = start; index >= 0 && index < items.length; index += step) {
    const item = items[index]!;
    passed.push(item);
    if (!isDisabledElement(item)) return { passed, hasReached: true };
  }
  return { passed, hasReached: false };
}

/**
 * Where a key may move focus from `index`: the next item one way, and past
 * the end, the first item from the other end when it wraps, the same item
 * when it doesn't, or either when the pattern leaves it open.
 */
function stepTargets(
  items: readonly Element[],
  index: number,
  isForward: boolean,
  shouldWrap: boolean | undefined,
): Element[] {
  const step = isForward ? 1 : -1;
  const ahead = scan(items, index + step, step);
  if (ahead.hasReached) return ahead.passed;
  const around = scan(items, isForward ? 0 : items.length - 1, step).passed;
  const stays = [items[index]!, ...ahead.passed];
  if (shouldWrap === true) return [...ahead.passed, ...around];
  if (shouldWrap === false) return stays;
  return [...stays, ...around];
}

export function checkTabStop(
  context: PatternContext,
  composite: Composite,
  isRequired = true,
): void {
  const { container, noun, source } = composite;
  const stops = tabStops(container);
  if (stops.length > 1) {
    context.problem(
      container,
      `has ${stops.length} tab stops (${stops.map(describeElement).join(', ')}); a composite has one, and arrows move within it (APG ${source}).`,
    );
  } else if (!stops.length && isRequired) {
    context.problem(
      container,
      `has no tab stop; one ${noun} takes Tab, or the ${roleOf(container)} itself with aria-activedescendant (APG ${source}).`,
    );
  } else if (
    stops.length === 1 &&
    container.hasAttribute('aria-activedescendant') &&
    stops[0] !== container
  ) {
    context.problem(
      stops[0],
      `takes Tab, but with aria-activedescendant the ${roleOf(container)} itself is the tab stop (APG ${source}).`,
    );
  }
}

/**
 * Focuses the composite's tab stop, as Tab would, and returns the item that has
 * focus.
 */
export async function enter(
  context: PatternContext,
  composite: Composite,
): Promise<Element | undefined> {
  const stop =
    tabStops(composite.container)[0] ??
    composite.items().find((item) => !isDisabledElement(item));
  if (!stop) throw STOPPED;
  await context.focus(stop);
  return currentItem(context, composite);
}

/**
 * Presses a key and checks focus moved to one of `allowed`, which `expected`
 * describes.
 */
async function expectMove(
  context: PatternContext,
  composite: Composite,
  key: string,
  allowed: readonly Element[],
  expected: string,
  reason?: string,
): Promise<Element> {
  const from = currentItem(context, composite);
  await context.press(key);
  const to = currentItem(context, composite);
  if (to && allowed.includes(to)) return to;
  const outcome = !to
    ? `focus went to ${describeElement(context.active())}, outside the ${composite.noun}s`
    : to === from
      ? 'focus stayed'
      : `focus went to ${describeElement(to)}`;
  context.problem(
    from ?? composite.container,
    `${key} should move focus to ${expected}, ${describeElement(allowed[0])}, but ${outcome}${reason ? `; ${reason}` : ''} (APG ${composite.source}).`,
  );
  // Every later key would start from outside the composite.
  if (!to) throw STOPPED;
  return to;
}

/** Presses a key that moves one item forward or back, and checks it did. */
export async function expectStep(
  context: PatternContext,
  composite: Composite,
  key: string,
  isForward: boolean,
  shouldWrap: boolean | undefined,
): Promise<Element> {
  const items = composite.items();
  const from = currentItem(context, composite);
  const index = from ? items.indexOf(from) : -1;
  const step = isForward ? 1 : -1;
  const allowed =
    index < 0
      ? scan(items, 0, 1).passed
      : stepTargets(items, index, isForward, shouldWrap);
  const isAtEnd = index >= 0 && !scan(items, index + step, step).hasReached;
  const expected =
    index < 0
      ? `the first ${composite.noun}`
      : `the ${isForward ? 'next' : 'previous'} ${composite.noun}`;
  return expectMove(
    context,
    composite,
    key,
    allowed,
    isAtEnd && shouldWrap ? `${expected}, wrapping around` : expected,
  );
}

export interface NavigationMoves {
  readonly next: readonly string[];
  readonly previous: readonly string[];
  /** Whether arrows wrap past the ends: required, forbidden, or left open. */
  readonly shouldWrap?: boolean;
  /**
   * Whether Home and End move to the first and last item: always, never,
   * or only where the arrows don't wrap, as in a menu.
   */
  readonly homeEnd: 'always' | 'never' | 'unless-wrapping';
  /**
   * Whether the arrows are pressed past the ends, as they are unless this is
   * `false`. A combobox's popup may give focus back to the combobox there,
   * so its arrows only step between the ends, with the first key of each
   * way, and Home and End aren't pressed.
   */
  readonly shouldPassEnds?: boolean;
  /**
   * Runs after every move, for what a move also changes, like checking a radio.
   */
  readonly onMove?: (key: string, item: Element) => void;
}

/**
 * Checks the arrows, and Home and End where the pattern has them: from the
 * item that has focus, forward and back, then past both ends, unless told
 * not to. Where Home and End depend on wrapping, they are checked when the
 * arrow past the end doesn't wrap. Returns the item focus started on, for
 * `returnTo`.
 */
export async function checkNavigation(
  context: PatternContext,
  composite: Composite,
  moves: NavigationMoves,
): Promise<Element | undefined> {
  const start = currentItem(context, composite);
  const items = composite.items();
  const [nextKey] = moves.next;
  const [previousKey] = moves.previous;
  if (items.length < 2 || !nextKey || !previousKey) return start;
  const step = async (key: string, isForward: boolean) => {
    const to = await expectStep(
      context,
      composite,
      key,
      isForward,
      moves.shouldWrap,
    );
    moves.onMove?.(key, to);
  };
  const jump = async (key: 'Home' | 'End', reason?: string) => {
    const all = composite.items();
    const allowed =
      key === 'Home'
        ? scan(all, 0, 1).passed
        : scan(all, all.length - 1, -1).passed;
    const to = await expectMove(
      context,
      composite,
      key,
      allowed,
      `the ${key === 'Home' ? 'first' : 'last'} ${composite.noun}`,
      reason,
    );
    moves.onMove?.(key, to);
  };
  if (moves.shouldPassEnds === false) {
    // A step toward the side that has an item to reach, and one back.
    if (!currentItem(context, composite)) await step(nextKey, true);
    const all = composite.items();
    const current = currentItem(context, composite);
    if (scan(all, (current ? all.indexOf(current) : -1) + 1, 1).hasReached) {
      await step(nextKey, true);
      await step(previousKey, false);
    } else {
      await step(previousKey, false);
      await step(nextKey, true);
    }
    return start;
  }
  if (moves.homeEnd === 'always') await jump('Home');
  for (const key of moves.next) await step(key, true);
  for (const key of moves.previous) await step(key, false);
  if (moves.homeEnd === 'always') {
    await jump('End');
  } else {
    // Walks to the last item, a step at a time.
    for (let guard = items.length; guard > 0; guard--) {
      const all = composite.items();
      const current = currentItem(context, composite);
      const index = current ? all.indexOf(current) : -1;
      if (!scan(all, index + 1, 1).hasReached) break;
      await step(nextKey, true);
    }
  }
  // Past the end, then back.
  const last = currentItem(context, composite);
  await step(nextKey, true);
  const hasWrapped = currentItem(context, composite) !== last;
  await step(previousKey, false);
  if (moves.homeEnd === 'unless-wrapping' && !hasWrapped) {
    const reason = "where arrows don't wrap, Home and End go to the ends";
    await jump('Home', reason);
    await jump('End', reason);
  }
  return start;
}

/**
 * Moves focus back to `target` with the arrows, which also restores a selection
 * that follows focus.
 */
export async function returnTo(
  context: PatternContext,
  composite: Composite,
  target: Element | undefined,
  arrows: Arrows,
): Promise<void> {
  if (!target) return;
  for (let guard = composite.items().length * 2; guard > 0; guard--) {
    const items = composite.items();
    const current = currentItem(context, composite);
    if (!current || current === target || !items.includes(target)) return;
    await context.press(
      items.indexOf(target) > items.indexOf(current)
        ? arrows.next
        : arrows.previous,
    );
  }
}

const initialOf = (el: Element): string =>
  accessibleName(el).charAt(0).toLowerCase();

/**
 * Types the first letter of an item's name, which only that item starts
 * with, and checks focus moved to it. When the focused item is the only
 * one, an arrow moves off it first.
 */
export async function checkTypeahead(
  context: PatternContext,
  composite: Composite,
  arrows: Arrows,
): Promise<void> {
  const items = composite.items();
  const unique = items.filter(
    (item) =>
      !isDisabledElement(item) &&
      /^[a-z0-9]$/.test(initialOf(item)) &&
      items.filter((other) => initialOf(other) === initialOf(item)).length ===
        1,
  );
  const current = currentItem(context, composite);
  const index = current ? items.indexOf(current) : -1;
  if (unique.length === 1 && unique[0] === current) {
    await context.press(
      index < items.length - 1 ? arrows.next : arrows.previous,
    );
  }
  const from = currentItem(context, composite);
  const target = unique.find((item) => item !== from);
  if (!target) return;
  const letter = initialOf(target);
  await context.press(letter);
  if (currentItem(context, composite) === target) return;
  context.problem(
    from ?? composite.container,
    `typing "${letter}" should move focus to ${describeElement(target)}, the ${composite.noun} whose name starts with it (APG ${composite.source}: type-ahead).`,
  );
}
