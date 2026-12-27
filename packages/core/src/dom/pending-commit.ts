/**
 * What a component does once a change took: TagField takes its text out and
 * announces a tag that was added, FileField its files. A gesture's commit is
 * `./asked.ts`'s.
 *
 * Uncontrolled, the value takes inside the request. Controlled, it takes
 * on the consumer's next render, after the request's batch, so the commit
 * waits for it: it reports once the value arrives as asked, and drops when
 * another one arrives (the value it started from, in a new reference,
 * included) or the next change starts. A cancelled or refused change
 * commits nothing, as the controlled-values rule asks: never assume a
 * requested change took effect. So the value asked for, set by the
 * consumer later on its own, isn't this commit.
 */

/** What a pending commit reads and compares. */
export interface PendingCommitOptions<T> {
  /** The current value; the same reference while it stays. */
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
  let waiting: {
    readonly requested: T;
    readonly report: () => void;
  } | null = null;
  ctx.watch(read, (value) => {
    const pending = waiting;
    if (!pending) return;
    waiting = null;
    // Another value is the consumer's own, or a refusal: not this commit.
    if (isSame(value, pending.requested)) pending.report();
  });
  return {
    after(requested, isTaken, isControlled, report) {
      waiting = null;
      if (isTaken) report();
      else if (isControlled) {
        waiting = { requested, report };
      }
    },
    clear() {
      waiting = null;
    },
  };
}
