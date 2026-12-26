/**
 * Which of the texts an owner was told of it answers, when it answers late and
 * changes them: capitals, a card number in groups, spaces taken out (#669).
 * Its answer to "ab" must not take away the "c" that was typed since.
 *
 * It is the one the answer can be made from:
 *
 * 1. the same text, whatever its case;
 * 2. a text with characters taken out;
 * 3. a text with one character in place of another, such as a dash for a space;
 * 4. a text whose letters and digits are put together anew.
 *
 * None: the owner's own text, which replaces what was typed. So does an answer
 * that adds letters, such as "1 kg" for "1": nothing tells the two apart.
 */

export const isAlike = (one: string, other: string): boolean =>
  one.toLowerCase() === other.toLowerCase();

/** How many characters were taken out of `whole` to get `part`, or -1. */
function takenOut(part: string, whole: string): number {
  let at = 0;
  for (let index = 0; index < whole.length && at < part.length; index++) {
    if (whole[index] === part[at]) at++;
  }
  return part !== '' && at === part.length ? whole.length - part.length : -1;
}

/**
 * The text that `answer` is made from with the least taken out: after
 * Backspace a newer text is a part of the older ones. Of two, the older.
 */
function closest(texts: readonly string[], answer: string): number {
  let found = -1;
  let least = Infinity;
  texts.forEach((text, index) => {
    const count = takenOut(answer, text);
    if (count === -1 || count >= least) return;
    found = index;
    least = count;
  });
  return found;
}

const lettersOf = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '');

/** Its letters and digits in their places. */
const shapeOf = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, ' ');

/** The index in `asked`, oldest first, that `value` answers, or -1. */
export function answeredBy(asked: readonly string[], value: string): number {
  // With one waiting, whatever comes is for it: an owner that answers at once
  // compares nothing. Nor does one that echoes.
  if (asked.length < 2 || asked[0] === value) return asked.indexOf(value);
  const texts = asked.map((text) => text.toLowerCase());
  const answer = value.toLowerCase();
  const same = texts.indexOf(answer);
  if (same !== -1) return same;
  const index = closest(texts, answer);
  if (index !== -1) return index;
  const shape = texts.map(shapeOf).indexOf(shapeOf(answer));
  // Letters alone come last: by them "a " answers "a." and "a. " alike, and a
  // space gets lost.
  return shape === -1
    ? closest(texts.map(lettersOf), lettersOf(answer))
    : shape;
}
