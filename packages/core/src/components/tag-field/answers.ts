/**
 * What an owner's answer says about the changes TagField asked for (spec,
 * Adding tags: an owner that writes tags its own way, or answers late).
 *
 * An owner may write a tag another way (`RED FIG` for `Red Fig`), so an
 * addition also took when the answer holds more tags than showed before it.
 * Counting guesses nothing about how the owner writes. Where it can't tell, the
 * addition is refused: text that stays can be deleted, lost text can't come
 * back.
 */

import { UNANSWERED } from '../../runtime/change';
import { hasSameKeys } from '../listbox/keys';

/** A change that has no answer yet. */
export interface AskedChange {
  readonly requested: readonly string[];
  readonly added: readonly string[];
  readonly removed: readonly string[];
  readonly at: number;
}

export interface Answer {
  readonly isTaken: boolean;
  /** The added keys that the owner didn't take. */
  readonly missing: readonly string[];
  /** Added, and taken out again before the owner answered: nobody saw them. */
  readonly unseen?: readonly string[];
}

/** `keys` as `change` asks for them. */
export const applyChange = (
  keys: readonly string[],
  { added, removed }: Pick<AskedChange, 'added' | 'removed'>,
): readonly string[] => [
  ...keys.filter((key) => !removed.includes(key) && !added.includes(key)),
  ...added,
];

/**
 * The answers that `value`, after `before`, gives to `waiting`, the oldest
 * first. Those past the end still wait. At least the oldest is answered.
 */
export function answersTo(
  waiting: readonly AskedChange[],
  before: readonly string[],
  value: readonly string[],
  now: number,
): readonly Answer[] {
  // The same tags again are a refusal of the oldest one, not yet the answer to
  // a later one that takes it back (added, then cleared).
  const isSame = hasSameKeys(value, before);
  const exact = waiting.findIndex(
    (each, index) =>
      hasSameKeys(value, each.requested) && (index === 0 || !isSame),
  );
  if (exact >= 0) {
    return waiting.slice(0, exact + 1).map(({ added }) => ({
      isTaken: true,
      missing: [],
      unseen: added.filter((key) => !value.includes(key)),
    }));
  }
  const isNew = (key: string) => value.includes(key) && !before.includes(key);
  const isGone = (key: string) => before.includes(key) && !value.includes(key);
  /**
   * The last one the value answers for certain, and so all before it. A tag may
   * also be gone as the owner drops its oldest, or writes it another way: then
   * the value doesn't hold what the removal kept of the additions before it.
   */
  const certain = waiting.findLastIndex(({ added, removed, requested }, at) =>
    added.length > 0
      ? added.some(isNew)
      : removed.some(isGone) &&
        waiting
          .slice(0, at)
          .flatMap((each) => each.added)
          .every((key) => requested.includes(key) === isNew(key)),
  );
  const gone = waiting.slice(0, certain + 1).flatMap((each) => each.removed);
  const found = new Set(waiting.flatMap((each) => each.added).filter(isNew));
  /** Asked for before, and in the later requests still: no owner's spelling. */
  const known = new Set(
    waiting.flatMap((each) => each.requested).filter(isNew),
  );
  /** New tags that aren't as asked for. */
  let more =
    value.length -
    before.filter((key) => !gone.includes(key)).length -
    known.size;
  const answers: Answer[] = [];
  for (const [index, { added, at }] of waiting.entries()) {
    const missing = added.filter((key) => !found.has(key));
    if (missing.length > 0 && now - at < UNANSWERED) {
      const isEnough = more >= missing.length;
      more = isEnough ? more - missing.length : Math.min(more, 0);
      if (isEnough) {
        answers.push({ isTaken: true, missing: [] });
        continue;
      }
    }
    if (index > Math.max(certain, 0)) {
      // An expired one was refused in silence: the next may be answered.
      if (now - at < UNANSWERED) break;
    }
    answers.push({
      isTaken:
        added.length > 0 ? missing.length < added.length : index <= certain,
      missing,
    });
  }
  return answers;
}
