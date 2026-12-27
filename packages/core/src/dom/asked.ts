/**
 * What a component asked a controlled value's owner for, and what of it is
 * done (#646, #671). Slider, Splitter and `createArea` use it.
 *
 * **Which values still wait for an answer.** Until the owner has answered, the
 * value it holds is old: going back to it is a change, or the answer on its
 * way would win over what the person took back.
 *
 * - **A value that arrives** answers the oldest one like it, and those before.
 * - **Another one** is the owner's own, and answers all of them.
 * - **An owner that refuses** never answers, so only the last value asked for
 *   counts: a change back is reported once, not again and again.
 *
 * **When a change is committed.** A gesture's end can't tell an owner that is
 * late from one that keeps a limit of its own, so it commits up to twice, and
 * the last commit is the right one:
 *
 * 1. At its end, the value it has reached, if that is another than the one
 *    that was settled: committed last, or held when nothing waited.
 * 2. Once the owner sets the last value asked for, that one, unless it is the
 *    settled one. Never when the owner sets a value of its own first.
 *
 * A change that ends at once (a screen reader's, Enter, an action) ends before
 * its owner can answer. What the owner sets right after, as it renders, is what
 * the change has reached then: it is committed also where the owner keeps a
 * limit.
 *
 * The next request drops a commit that waits; a press that asks for nothing
 * leaves it. An owner that is late and keeps a limit as well may show a value
 * past the last commit: nothing tells that no more will come.
 */

import { UNANSWERED, isHeard } from '../runtime/change';

export interface Asked<T> {
  /** Whether the last value asked for has no answer and is another one. */
  isOther(value: T): boolean;
  /** Whether a value waits for its answer. */
  isPending(): boolean;
  /** The last value asked for, while it counts (`UNANSWERED`), else the owner's. */
  latest(): T;
  /** Whether the value that came last answered one that waited. */
  wasAnswer(): boolean;
  /**
   * Asks for a value: `run` gets whether an older one waits, and returns
   * whether the change stands (no `cancel()`). It waits for its answer then,
   * unless the owner didn't hear of it, holding that value already. Returns
   * whether it stands.
   */
  ask(value: T, run: (hasPending: boolean) => boolean): boolean;
  /**
   * The gesture is taken back: asks for the value it started from. That is the
   * last one asked for, while its answer is missing for less than a second
   * (#699): the person took back this gesture, and not the change before it.
   * Later it is what showed. An owner that refused the earlier one would refuse
   * it again, and the gesture would stay.
   */
  back(ask: (value: T) => void, report: () => void): void;
  /** The gesture ends, and `report` commits the value as it is then. */
  end(report: () => void): void;
  /**
   * A form's reset asked for `value` (#716). It commits nothing, but an owner may
   * have stored it: the next change is committed, also one back to the value
   * committed last.
   */
  reset(value: T): void;
  /** A change that ends at once, also while a gesture is on. */
  once(ask: () => boolean, report: () => void): boolean;
}

/** For an owner that refuses everything. */
const MOST = 100;

/**
 * How soon an owner that takes changes at once has rendered, in ms. React
 * renders one from outside an event in a later task, or in several.
 */
const RIGHT_AFTER = 100;

export function createAsked<T>(
  ctx: {
    watch<V>(read: () => V, callback: (value: V, previous: V) => void): void;
    effect(run: () => () => void): void;
  },
  read: () => T,
  isSame: (a: T, b: T) => boolean = Object.is,
  /**
   * For a field that asks for one value at a time: another value that comes
   * within these ms of the last request answers the oldest one alone, since an
   * owner may keep a limit or round (NumberInput, #712).
   */
  soon = 0,
): Asked<T> {
  let waiting: T[] = [];
  /** When the last of them was asked for, also where it waited already. */
  let askedAt = 0;
  let isAnswer = false;
  /** The value before the gesture's first request. */
  let origin: { readonly value: T } | null = null;
  /** The value the owner knows as done. */
  let settled: T;
  /** What a reset asked for since: the owner knows it too. */
  let resetTo: { readonly value: T } | null = null;
  /** Commits the last value asked for, once it arrives. */
  let late: (() => void) | null = null;
  /** The one of them whose change has just ended at once. */
  let atOnce: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const isOther = (value: T) =>
    waiting.length > 0 && !isSame(waiting[waiting.length - 1]!, value);

  /** The last value asked for, while it counts, else `shown`. */
  const latest = (shown: T) =>
    waiting.length > 0 && Date.now() - askedAt < UNANSWERED
      ? waiting[waiting.length - 1]!
      : shown;

  const commit = (report: () => void) => {
    settled = read();
    resetTo = null;
    report();
  };
  const isReset = (value: T) =>
    resetTo !== null && isSame(value, resetTo.value);
  /** Commits where the value ends: now, or once the last answer is there. */
  const settle = (report: () => void) => {
    const isOpen = waiting.length > 0;
    const last = isOpen ? waiting[waiting.length - 1]! : read();
    if (isSame(last, resetTo ? resetTo.value : settled)) return;
    // It may show already, where an owner answers several at once.
    if (isOpen && !isSame(last, read())) late = report;
    else commit(report);
  };

  ctx.watch(read, (value, previous) => {
    // An owner may build a new array or object in each render.
    if (isSame(value, previous)) return;
    const isLast = !isOther(value);
    const index = waiting.findIndex((each) => isSame(each, value));
    const isSoon = Date.now() - askedAt < soon;
    isAnswer = waiting.length > 0 && (index !== -1 || isSoon);
    waiting = isAnswer ? waiting.slice(Math.max(index, 0) + 1) : [];
    const report = late;
    if (waiting.length === 0 || isLast) late = null;
    if (!report || late) return;
    if (isLast || (report === atOnce && !isSame(value, settled))) {
      commit(report);
    }
  });

  // Gone, it hears no answer, and moved, the next value isn't one.
  const forget = () => {
    clearTimeout(timer);
    atOnce = null;
  };
  ctx.effect(() => forget);

  const asked: Asked<T> = {
    isOther,
    isPending: () => waiting.length > 0,
    latest: () => latest(read()),
    wasAnswer: () => isAnswer,
    ask(value, run) {
      const before = read();
      const hasPending = isOther(value);
      let isStanding = false;
      const canAnswer = isHeard(() => {
        isStanding = run(hasPending);
      });
      if (!isStanding || !canAnswer) return isStanding;
      late = null;
      if (waiting.length === 0 && !origin) {
        settled = before;
        resetTo = null;
      }
      origin ??= { value: latest(before) };
      askedAt = Date.now();
      // Taken at once, nothing waits.
      if (isOther(value) || (waiting.length === 0 && !isSame(read(), value))) {
        waiting = [...waiting, value].slice(-MOST);
      }
      return isStanding;
    },
    back(ask, report) {
      const from = origin;
      if (from && (isOther(from.value) || !isSame(read(), from.value))) {
        ask(from.value);
      }
      origin = null;
      if (from) settle(report);
    },
    end(report) {
      if (!origin) return;
      origin = null;
      // A value from before a reset, or the reset's own, isn't where it ends.
      if (!isSame(read(), settled) && !isReset(read())) commit(report);
      settle(report);
    },
    reset(value) {
      const outer = origin;
      asked.ask(value, () => true);
      origin = outer;
      resetTo = { value };
    },
    once(ask, report) {
      const outer = origin;
      const before = settled;
      origin = null;
      const isTaken = ask();
      const own = settled;
      asked.end(report);
      // Uncommitted, what the gesture around it shows so far isn't done.
      if (outer && settled === own) settled = before;
      origin = outer;
      // Its own, not one that waited before and that it left alone.
      if (late === report) {
        atOnce = report;
        clearTimeout(timer);
        timer = setTimeout(forget, RIGHT_AFTER);
      }
      return isTaken;
    },
  };
  return asked;
}
