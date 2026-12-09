/**
 * The commit of a change that ends at once (a screen reader's adjustment,
 * Enter, a double-click, an action), reported only for a value that took.
 * Slider's `valueCommit`, Splitter's `layoutCommit` and `createArea`'s
 * `onCommit` use it; it sits in `dom/` so interactions can, since `dom/`
 * can't import components.
 *
 * Uncontrolled, the value takes inside the request. Controlled, it takes
 * on the consumer's next render, after the request's batch, so the commit
 * waits for it: it reports once the value arrives as asked, and drops when
 * another value arrives or the next change starts. The same value again in
 * a new reference (a layout or a list the consumer builds on every render,
 * an earlier step passed back again) isn't another one. A cancelled or
 * refused change commits nothing, as the controlled-values rule asks: never
 * assume a requested change took effect.
 */

/** What a pending commit reads and compares. */
export interface PendingCommitOptions<T> {
  /**
   * The current value. A new reference that `isSame` matches with the one
   * before is the same value.
   */
  readonly read: () => T;
  /** Whether two values are the same. */
  readonly isSame: (a: T, b: T) => boolean;
}

/** One component's pending commit. */
export interface PendingCommit<T> {
  /**
   * After a request for `requested`: reports now when it took, waits for
   * the consumer's render when the value is controlled, and otherwise
   * (cancelled) reports nothing.
   */
  after(
    requested: T,
    isTaken: boolean,
    isControlled: boolean,
    report: () => void,
  ): void;
  /** Drops a commit still waiting: another change starts. */
  clear(): void;
}

/** A pending commit, watching the value after each flush. */
export function createPendingCommit<T>(
  ctx: {
    watch<V>(read: () => V, callback: (value: V, previous: V) => void): void;
  },
  { read, isSame }: PendingCommitOptions<T>,
): PendingCommit<T> {
  let waiting: { readonly requested: T; readonly report: () => void } | null =
    null;
  ctx.watch(read, (value, previous) => {
    const pending = waiting;
    if (!pending || isSame(value, previous)) return;
    waiting = null;
    // Another value is the consumer's own, or a refusal: not this commit.
    if (isSame(value, pending.requested)) pending.report();
  });
  return {
    after(requested, isTaken, isControlled, report) {
      waiting = null;
      if (isTaken) report();
      else if (isControlled) waiting = { requested, report };
    },
    clear() {
      waiting = null;
    },
  };
}
