/**
 * A one-time code's text, from the approved spec (`./spec.md`, Typing and
 * pasting): which characters it takes, and what an edit makes of it. Pure, so
 * Node tests cover it. Positions are UTF-16 units, as an input's caret is.
 *
 * The plain forms of other scripts' digits and of full-width characters are
 * adapted from UI SDK
 * (`references/ui-sdk/packages/core/src/components/otp-input/otp-input-model.ts`).
 */

/** Which characters a code takes; a `RegExp` is tested on each one. */
export type CodeCharacters = 'digits' | 'alphanumeric' | RegExp;

const PRESETS = { digits: /^\d$/, alphanumeric: /^[a-z\d]$/i } as const;

function isTaken(character: string, characters: CodeCharacters): boolean {
  if (typeof characters === 'string') {
    // Another string, from an attribute, counts as the default.
    return (PRESETS[characters] ?? PRESETS.digits).test(character);
  }
  // A global or sticky expression remembers where it stopped.
  characters.lastIndex = 0;
  return characters.test(character);
}

const DIGIT = /\p{Nd}/u;

/** Each script's digits run in order from its zero: `٤` is 4. */
function plainDigit(digit: string): string {
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (code - zero < 9 && DIGIT.test(String.fromCodePoint(zero - 1))) zero--;
  return String(code - zero);
}

/**
 * Text as a code writes it: no spaces or dashes, full-width characters and
 * other scripts' digits in their plain form, unless they are taken as they are.
 */
function plain(text: string, characters: CodeCharacters): string {
  return Array.from(
    text.normalize('NFKC').replace(/[\s\-\u2010-\u2015\u2212]/g, ''),
    (character) =>
      !isTaken(character, characters) && DIGIT.test(character)
        ? plainDigit(character)
        : character,
  ).join('');
}

/** Any text as the code it holds: what isn't taken goes, and the rest is cut. */
export function codeOf(
  text: string,
  characters: CodeCharacters,
  length: number,
): string {
  return Array.from(plain(text, characters))
    .filter((character) => isTaken(character, characters))
    .join('')
    .slice(0, length);
}

export interface CodeEdit {
  readonly text: string;
  readonly caret: number;
  /** A whole code came in at once, so it replaced everything. */
  readonly isWhole: boolean;
}

/**
 * What the code is after the browser made `typed` of `before`, with the caret
 * at `caret`. What was inserted ends at the caret:
 *
 * - one with a character the code doesn't take is refused whole, since the
 *   digits of "Code 2 of 3: 482915" are a wrong code;
 * - a whole code replaces everything;
 * - the rest is inserted while there is room, and replaces what follows once
 *   the code is full.
 */
export function editCode(
  before: string,
  typed: string,
  caret: number,
  characters: CodeCharacters,
  length: number,
): CodeEdit {
  const tail = typed.slice(caret);
  // As much of the start as stayed, but none of what follows the insertion.
  const most = Math.min(
    caret,
    before.endsWith(tail) ? before.length - tail.length : 0,
  );
  let start = 0;
  while (start < most && before[start] === typed[start]) start++;
  const inserted = plain(typed.slice(start, caret), characters);
  if (!Array.from(inserted).every((each) => isTaken(each, characters))) {
    return { text: before, caret: start, isWhole: false };
  }
  if (inserted.length >= length) {
    return { text: inserted.slice(0, length), caret: length, isWhole: true };
  }
  const head = codeOf(typed.slice(0, start), characters, length);
  const rest = codeOf(tail, characters, length);
  const over = Math.max(
    0,
    head.length + inserted.length + rest.length - length,
  );
  return {
    text: (head + inserted + rest.slice(over)).slice(0, length),
    caret: Math.min(length, head.length + inserted.length),
    isWhole: false,
  };
}
