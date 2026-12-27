/**
 * What an owner still owes an answer for, for each number of a value made of
 * several: a Slider's thumbs, the two axes of `createArea` (#699).
 *
 * A change of one number asks for the whole value. Made from what shows, it
 * would take back a change of another number that is still on its way. So the
 * others keep what was asked for on them last, for a second, or until the owner
 * answers it.
 *
 * Only a second, since an owner that refuses in silence looks like one that is
 * late: it would be asked for the refused number again with each change.
 */

/** How long a value asked for counts while its answer is missing, in ms. */
export const UNANSWERED = 1000;

export interface Owed {
  /** The value to change the number at `index` of: the others as asked for. */
  others(index?: number): readonly number[];
  /** `next` was asked for. */
  note(next: readonly number[]): void;
  /** Focus left, or the value was reset: only what shows counts. */
  clear(): void;
}

/** For an owner that refuses everything. */
const MOST = 100;

export function createOwed(
  ctx: {
    watch<V>(read: () => V, callback: (value: V, previous: V) => void): void;
  },
  read: () => readonly number[],
): Owed {
  /** For each number what was asked for on it, the oldest first. */
  let waiting = new Map<
    number,
    readonly { readonly value: number; readonly at: number }[]
  >();
  /** Not read before the first change: a component being made has no value. */
  let shown: readonly number[] = [];
  // A drag asks for many values, and an owner that is late answers them one by
  // one: a number that arrives answers its own request and those before it. Any
  // other number answers all of them.
  const take = () => {
    const now = read();
    now.forEach((value, index) => {
      const asked = waiting.get(index);
      if (!asked || value === shown[index]) return;
      const at = asked.findIndex((each) => each.value === value);
      waiting.set(index, at === -1 ? [] : asked.slice(at + 1));
    });
    shown = now;
  };
  // An owner may take a value back: the answer is seen when it comes.
  ctx.watch(() => read().join(), take);
  const others: Owed['others'] = (index) => {
    take();
    return shown.map((value, at) => {
      const last = at === index ? undefined : waiting.get(at)?.at(-1);
      return last && Date.now() - last.at < UNANSWERED ? last.value : value;
    });
  };
  return {
    others,
    note(next) {
      const before = others();
      next.forEach((value, index) => {
        // The second counts from the last change of this one.
        if (value === before[index]) return;
        const asked = waiting.get(index) ?? [];
        waiting.set(index, [...asked, { value, at: Date.now() }].slice(-MOST));
      });
    },
    clear() {
      waiting = new Map();
    },
  };
}
