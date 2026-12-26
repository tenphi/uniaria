/**
 * What an owner still owes an answer for, for each number of a value made of
 * several: a Slider's thumbs, the two axes of `createArea` (#699).
 *
 * A change of one number asks for the whole value. Made from what shows, it
 * would take back a change of another number that is still on its way. So the
 * others keep what was asked for on them, for a second, or until the owner sets
 * that number to anything new.
 *
 * Only a second, since an owner that refuses in silence looks like one that is
 * late: it would be asked for the refused number again with each change.
 */

/** How long a value asked for counts while its answer is missing, in ms. */
export const UNANSWERED = 1000;

export interface Owed {
  /** The value to change the number at `index` of: the others as asked for. */
  others(index?: number): readonly number[];
  /** `next` was asked for as `shown` showed. */
  note(next: readonly number[], shown: readonly number[]): void;
  /** Focus left, or the value was put back: only what shows counts. */
  clear(): void;
}

export function createOwed(read: () => readonly number[]): Owed {
  let entries = new Map<
    number,
    { readonly value: number; readonly shown: number; readonly at: number }
  >();
  const others: Owed['others'] = (index) =>
    read().map((value, at) => {
      const entry = entries.get(at);
      const counts =
        entry !== undefined &&
        at !== index &&
        entry.shown === value &&
        Date.now() - entry.at < UNANSWERED;
      return counts ? entry.value : value;
    });
  return {
    others,
    note(next, shown) {
      const before = others();
      next.forEach((value, index) => {
        // The second counts from the last change of this one.
        if (value === before[index]) return;
        entries.set(index, { value, shown: shown[index]!, at: Date.now() });
      });
    },
    clear() {
      entries = new Map();
    },
  };
}
