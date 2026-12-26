/**
 * The values asked for that a controlled value's owner hasn't answered yet
 * (#646). Until it has, the value it holds is old: going back to it is a
 * change, or the answer on its way would win over what the person took back.
 *
 * - **A value that arrives** answers the oldest one like it, and those before.
 * - **Another one** is the owner's own, and answers all of them.
 * - **An owner that refuses** never answers, so only the last value asked for
 *   counts: a change back is reported once, not again and again.
 *
 * Values are compared as text, since an owner may build a new array or object
 * in each render.
 */

import { isHeard } from '../runtime/change';

export interface Asked {
  /** Whether the last value asked for has no answer and is another one. */
  isOther(key: string): boolean;
  /**
   * Asks for a value: `run` gets whether an older one waits, and returns
   * whether the change stands (no `cancel()`). It waits for its answer then,
   * unless the owner didn't hear of it, holding that value already. Returns
   * whether it stands.
   */
  ask(key: string, run: (hasPending: boolean) => boolean): boolean;
}

/** For an owner that refuses everything. */
const MOST = 100;

export function createAsked(
  ctx: {
    watch<T>(read: () => T, callback: (value: T, previous: T) => void): void;
  },
  read: () => string,
): Asked {
  let waiting: string[] = [];
  ctx.watch(read, (key) => {
    const index = waiting.indexOf(key);
    waiting = index === -1 ? [] : waiting.slice(index + 1);
  });
  const isOther = (key: string) =>
    waiting.length > 0 && waiting[waiting.length - 1] !== key;
  return {
    isOther,
    ask(key, run) {
      const hasPending = isOther(key);
      let isStanding = false;
      const canAnswer = isHeard(() => {
        isStanding = run(hasPending);
      });
      // Taken at once, nothing waits.
      if (
        isStanding &&
        canAnswer &&
        (isOther(key) || (waiting.length === 0 && read() !== key))
      ) {
        waiting = [...waiting, key].slice(-MOST);
      }
      return isStanding;
    },
  };
}
