/**
 * The commit of a change that ends at once (a screen reader's adjustment,
 * Enter, a double-click, an action), reported only for a value that took.
 * Slider's `valueCommit`, Splitter's `layoutCommit`, what TagField does
 * once a tag is added (taking its text out, announcing it) and
 * `createArea`'s `onCommit` use it; it sits in `dom/` so interactions can,
 * since `dom/` can't import components.
 *
 * Uncontrolled, the value takes inside the request. Controlled, it takes
 * on the consumer's next render, after the request's batch, so the commit
 * waits for it: it reports once the value arrives as asked, and drops when
 * another one arrives (the value it started from, in a new reference,
 * included) or the next change starts. A cancelled or refused change
 * commits nothing, as the controlled-values rule asks: never assume a
 * requested change took effect. So the value asked for, set by the
 * consumer later on its own, isn't this commit.
 *
 * A gesture's end is the exception (`shouldWaitThroughSame`): when a drag
 * or a held key ends, a controlled value may still hold an earlier step,
 * and the consumer may render it again before the last step arrives, so
 * the value it already had, in a new reference, keeps the commit waiting.
 * A value lagging more than one step behind still drops it, since the step
 * between is another value.
 */

/** What a pending commit reads and compares. */
export interface PendingCommitOptions<T> {
  /** The current value; the same reference while it stays. */
  readonly read: () => T;
  /** Whether two values are the same. */
  readonly isSame: (a: T, b: T) => boolean;
}

/** How a commit waits for a controlled value. */
export interface PendingCommitWait {
  /**
   * Whether the value it already had, in a new reference, keeps the commit
   * waiting, rather than dropping it: a gesture's end, while a controlled
   * value may still hold an earlier step. False by default.
   */
  readonly shouldWaitThroughSame?: boolean;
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
    options?: PendingCommitWait,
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
  let waiting: {
    readonly requested: T;
    readonly report: () => void;
    readonly shouldWaitThroughSame: boolean;
  } | null = null;
  ctx.watch(read, (value, previous) => {
    const pending = waiting;
    if (!pending) return;
    if (pending.shouldWaitThroughSame && isSame(value, previous)) return;
    waiting = null;
    // Another value is the consumer's own, or a refusal: not this commit.
    if (isSame(value, pending.requested)) pending.report();
  });
  return {
    after(requested, isTaken, isControlled, report, options) {
      waiting = null;
      if (isTaken) report();
      else if (isControlled) {
        waiting = {
          requested,
          report,
          shouldWaitThroughSame: options?.shouldWaitThroughSame === true,
        };
      }
    },
    clear() {
      waiting = null;
    },
  };
}
