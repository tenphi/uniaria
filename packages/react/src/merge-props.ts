/**
 * `mergeProps(...props)` (issue #90): combines part props with the
 * consumer's own, so a handler or a ref written next to UniAria's adds to it
 * instead of replacing it, as a listener does on a custom element.
 *
 * - **Handlers** (`on` + a capital) run from the last props to the first: the
 *   consumer's, passed after the part's, runs first, and calling
 *   `event.preventDefault()` there skips the ones before it, UniAria's
 *   included.
 * - **Refs** combine. The combined ref is cached per pair, so it keeps its
 *   identity across renders while both refs do: a new ref on every render
 *   would detach and attach the part each time. A `null` ref adds nothing,
 *   so the other ref is passed on unchanged.
 * - **`className`** joins; **`style`** merges, later keys winning.
 * - **Everything else**: the later value wins, but `undefined` never replaces
 *   one.
 */

import type { Ref, RefCallback } from 'react';

type Props = Readonly<Record<string, unknown>>;

type UnionToIntersection<U> = (
  U extends unknown ? (union: U) => void : never
) extends (intersection: infer I) => void
  ? I
  : never;

/** The props `mergeProps` returns: every argument's, combined. */
export type MergedProps<T extends readonly object[]> = UnionToIntersection<
  T[number]
>;

const HANDLER = /^on[A-Z]/;

function isPrevented(event: unknown): boolean {
  return (
    typeof event === 'object' &&
    event !== null &&
    (event as { defaultPrevented?: unknown }).defaultPrevented === true
  );
}

function chain(
  earlier: (...args: unknown[]) => unknown,
  later: (...args: unknown[]) => unknown,
): (...args: unknown[]) => void {
  return (...args) => {
    later(...args);
    if (!isPrevented(args[0])) earlier(...args);
  };
}

function setRef<T>(
  ref: Ref<T> | undefined,
  value: T | null,
): void | (() => void) {
  if (typeof ref === 'function') {
    const cleanup = ref(value);
    return typeof cleanup === 'function' ? cleanup : undefined;
  }
  if (ref) (ref as { current: T | null }).current = value;
}

const combined = new WeakMap<object, WeakMap<object, RefCallback<unknown>>>();

function combineRefs(
  first: Ref<unknown>,
  second: Ref<unknown>,
): RefCallback<unknown> {
  const firstKey = first as object;
  const secondKey = second as object;
  let byFirst = combined.get(firstKey);
  if (!byFirst) {
    byFirst = new WeakMap();
    combined.set(firstKey, byFirst);
  }
  const cached = byFirst.get(secondKey);
  if (cached) return cached;
  // A React 19 callback ref may return a cleanup, which React calls instead
  // of the ref with `null`: keep each one and call it on detach.
  let cleanups: (void | (() => void))[] = [];
  const ref: RefCallback<unknown> = (element) => {
    if (element === null) {
      const [firstCleanup, secondCleanup] = cleanups;
      cleanups = [];
      if (firstCleanup) firstCleanup();
      else setRef(first, null);
      if (secondCleanup) secondCleanup();
      else setRef(second, null);
      return;
    }
    cleanups = [setRef(first, element), setRef(second, element)];
  };
  byFirst.set(secondKey, ref);
  return ref;
}

/**
 * Combines props for one element: a part's props and the consumer's own,
 * in that order, so the consumer's handler runs first and can skip
 * UniAria's with `event.preventDefault()`.
 *
 * ```tsx
 * <button {...mergeProps(save.parts.root, { onKeyDown: track, ref: own })}>
 * ```
 */
export function mergeProps<const T extends readonly object[]>(
  ...props: T
): MergedProps<T> {
  const result: Record<string, unknown> = {};
  for (const source of props) {
    if (!source) continue;
    for (const [key, value] of Object.entries(source as Props)) {
      if (value === undefined) continue;
      const current = result[key];
      if (current === undefined) {
        result[key] = value;
      } else if (
        HANDLER.test(key) &&
        typeof current === 'function' &&
        typeof value === 'function'
      ) {
        result[key] = chain(
          current as (...args: unknown[]) => unknown,
          value as (...args: unknown[]) => unknown,
        );
      } else if (key === 'ref') {
        // A `null` ref (a forwarded ref nobody passed) adds nothing: the
        // other ref stays as it is, identity included.
        if (current === null || current === value) result[key] = value;
        else if (value !== null) {
          result[key] = combineRefs(
            current as Ref<unknown>,
            value as Ref<unknown>,
          );
        }
      } else if (
        key === 'className' &&
        typeof current === 'string' &&
        typeof value === 'string'
      ) {
        result[key] = [current, value].filter(Boolean).join(' ');
      } else if (
        key === 'style' &&
        typeof current === 'object' &&
        typeof value === 'object' &&
        current !== null &&
        value !== null
      ) {
        result[key] = { ...current, ...value };
      } else {
        result[key] = value;
      }
    }
  }
  return result as MergedProps<T>;
}
