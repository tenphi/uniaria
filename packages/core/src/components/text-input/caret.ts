/**
 * Where the caret goes when the owner answers what was typed with another
 * text: capitals, a card number in groups, spaces taken out (#591). A browser
 * puts it at the end, where the next letter lands wrong.
 *
 * - **What follows the caret is still there:** the caret stays in front of
 *   it.
 * - **Else it stays after as many letters and digits,** since a format adds
 *   and removes what stands between them. Counting all characters would put it
 *   before the 5 as "12345| 678" becomes "1234 5678".
 */

const COUNTED = /[\p{L}\p{N}]/u;

/** The place in `next` that `caret` had in `typed`. */
export function caretAfter(typed: string, caret: number, next: string): number {
  const after = typed.slice(caret);
  if (after === '') return next.length;
  const isKept =
    next.slice(-after.length).toLowerCase() === after.toLowerCase();
  if (isKept) return next.length - after.length;

  const before = typed.slice(0, caret);
  let left = 0;
  /** What stands between the last letter or digit and the caret. */
  let rest = '';
  for (const character of before) {
    if (COUNTED.test(character)) {
      left++;
      rest = '';
    } else rest += character;
  }
  let place = 0;
  for (const character of next) {
    if (left === 0) break;
    place += character.length;
    if (COUNTED.test(character)) left--;
  }
  return next.startsWith(rest, place) ? place + rest.length : place;
}
