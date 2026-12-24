/**
 * The page numbers a pagination shows, and where its gaps go (owner,
 * 2026-12-24: a helper with a docs page, not a component, since the numbers
 * change with the page and an app renders them anyway).
 *
 * - Both ends, the current page and its neighbours show. The list has the
 *   same length on every page of a count, so no button moves under the mouse
 *   while paging: near an end, the window of neighbours stops at it.
 * - A gap that would hide one page shows that page instead.
 * - Every entry is its own key, the two gaps included. A list keyed by index
 *   would leave focus on a button that now stands for another page.
 *
 * Adapted from UI SDK's `paginationRange`
 * (`references/ui-sdk/packages/core/src/components/pagination/`). DOM-free.
 */

export type PaginationGap = 'gap-start' | 'gap-end';

export interface PaginationRangeOptions {
  /** The current page, from 1; kept within the pages there are. */
  readonly page: number;
  /** How many pages there are. */
  readonly pageCount: number;
  /** Pages on each side of the current one: 1 by default. */
  readonly siblingCount?: number | undefined;
  /** Pages always shown at each end: 1 by default. */
  readonly boundaryCount?: number | undefined;
}

/** A count is whole and never negative; one that isn't a number is `fallback`. */
const countOf = (count: number | undefined, fallback: number): number =>
  typeof count === 'number' && Number.isFinite(count)
    ? Math.max(0, Math.floor(count))
    : fallback;

const pages = (from: number, to: number): number[] =>
  Array.from(
    { length: Math.max(0, to - from + 1) },
    (_, index) => from + index,
  );

/**
 * `paginationRange({ page: 5, pageCount: 10 })` is
 * `[1, 'gap-start', 4, 5, 6, 'gap-end', 10]`.
 */
export function paginationRange({
  page,
  pageCount,
  siblingCount,
  boundaryCount,
}: PaginationRangeOptions): (number | PaginationGap)[] {
  const count = countOf(pageCount, 0);
  const siblings = countOf(siblingCount, 1);
  const ends = countOf(boundaryCount, 1);
  // Both ends, the page with its neighbours, and the two gaps.
  if (count <= 2 * ends + 2 * siblings + 3) return pages(1, count);
  const current = Math.min(count, Math.max(1, countOf(page, 1)));
  const start = Math.min(
    Math.max(current - siblings, ends + 2),
    count - ends - 1 - 2 * siblings,
  );
  const end = start + 2 * siblings;
  return [
    ...pages(1, ends),
    start > ends + 2 ? 'gap-start' : ends + 1,
    ...pages(start, end),
    end < count - ends - 1 ? 'gap-end' : count - ends,
    ...pages(count - ends + 1, count),
  ];
}
