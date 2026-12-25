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

/** Characters nobody sees, such as the marks around a copied number. */
const FORMAT = /\p{Cf}/gu;

const visible = (text: string) => text.normalize('NFKC').replace(FORMAT, '');

/**
 * Text as a code writes it: no spaces, dashes or format characters, full-width
 * characters and other scripts' digits in their plain form, unless they are
 * taken as they are.
 */
function plain(text: string, characters: CodeCharacters): string {
  return Array.from(
    visible(text).replace(/[\s\-\u2010-\u2015\u2212]/g, ''),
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

/** A number in one piece, or in groups with one space or dash between them. */
const NUMBER = /\p{Nd}+(?:[\s\-\u2010-\u2015\u2212]\p{Nd}+)*/gu;

/**
 * The one code in a message: "Your code is 482-915". Digits only, since a word
 * could be a code of letters, and only where no other number makes it unsure:
 * groups of unequal size are two numbers, as in "Order 12 3456". The same
 * number twice is one: WebOTP's messages end in "@example.com #482915".
 */
function messageCode(
  text: string,
  characters: CodeCharacters,
  length: number,
): string | null {
  if (typeof characters !== 'string' || characters === 'alphanumeric') {
    return null;
  }
  const codes = new Set<string>();
  for (const number of visible(text).match(NUMBER) ?? []) {
    const sizes = number.match(/\p{Nd}+/gu)!.map((group) => group.length);
    if (sizes.some((size) => size !== sizes[0])) return null;
    codes.add(plain(number, characters));
  }
  const [code] = codes;
  return codes.size === 1 && code?.length === length ? code : null;
}

/** Whether a text is a whole code at least, with nothing else in it. */
export function holdsCode(
  text: string,
  characters: CodeCharacters,
  length: number,
): boolean {
  const all = Array.from(plain(text, characters));
  return all.length >= length && all.every((each) => isTaken(each, characters));
}

/** A range of an input's text; a caret where both are the same. */
export interface Range {
  readonly start: number;
  readonly end: number;
}

export interface CodeEdit {
  readonly text: string;
  /** What is selected then. */
  readonly selection: Range;
  /** Where what came in begins; it ends at the selection. */
  readonly from: number;
  /** A whole code came in at once, so it replaced everything. */
  readonly isWhole: boolean;
  /** The code doesn't take it, so nothing changed. */
  readonly isRefused: boolean;
}

/**
 * What the code is after the browser made `typed` of `before`, with the caret
 * at `caret`. What was inserted ends at the caret, and starts no later than
 * `replaced`, what was selected before the edit: a code typed over another may
 * start with the same digit.
 *
 * - one with a character the code doesn't take is refused whole, since the
 *   digits of "Code 2 of 3: 482915" are a wrong code. So is one of only spaces
 *   and dashes, which would delete what is selected;
 * - so is one of several words that together are longer than a code: a phone
 *   number, or "Your code is AB12CD" where letters are taken;
 * - a message with exactly one code in it is that code;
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
  replaced?: Range,
): CodeEdit {
  const tail = typed.slice(caret);
  // As much of the start as stayed, but none of what follows the insertion.
  const most = Math.min(
    caret,
    before.endsWith(tail) ? before.length - tail.length : 0,
    replaced?.start ?? caret,
  );
  let start = 0;
  while (start < most && before[start] === typed[start]) start++;
  const raw = typed.slice(start, caret);
  let inserted = plain(raw, characters);
  if (
    (raw !== '' && inserted === '') ||
    (inserted.length > length && /\s/.test(visible(raw).trim())) ||
    !Array.from(inserted).every((each) => isTaken(each, characters))
  ) {
    const code = messageCode(raw, characters, length);
    if (code === null) {
      return {
        text: before,
        selection: replaced ?? { start, end: start },
        from: start,
        isWhole: false,
        isRefused: true,
      };
    }
    inserted = code;
  }
  const caretAt = (at: number): Range => ({ start: at, end: at });
  if (inserted.length >= length) {
    return {
      text: inserted.slice(0, length),
      selection: caretAt(length),
      from: 0,
      isWhole: true,
      isRefused: false,
    };
  }
  const head = codeOf(typed.slice(0, start), characters, length);
  const rest = codeOf(tail, characters, length);
  const over = Math.max(
    0,
    head.length + inserted.length + rest.length - length,
  );
  return {
    text: (head + inserted + rest.slice(over)).slice(0, length),
    selection: caretAt(Math.min(length, head.length + inserted.length)),
    from: head.length,
    isWhole: false,
    isRefused: false,
  };
}
