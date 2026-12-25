/**
 * A list of selected keys as the collection components and CheckboxGroup
 * read it. Only `undefined` leaves a bindable uncontrolled: `null` is a
 * controlled value that selects nothing (AGENTS.md, Controlled and
 * uncontrolled values), so `value = null` reads as no keys instead of
 * throwing where a list is expected.
 */

import type { Bindable } from '../../runtime';

const NO_KEYS: readonly string[] = [];

/** The keys, with `null` read as none. */
export function keysOf(
  keys: readonly string[] | null | undefined,
): readonly string[] {
  return keys ?? NO_KEYS;
}

/** The same keys in any order: what holds them may have an order of its own. */
export function hasSameKeys(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a);
  return b.every((key) => keys.has(key));
}

/** `value`, with a controlled `null` read as no keys. */
export function keyList(
  value: Bindable<readonly string[]>,
): Bindable<readonly string[]> {
  return { ...value, get: () => keysOf(value.get()) };
}
