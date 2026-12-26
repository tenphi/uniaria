import { describe, expect, it } from 'vitest';

import { answeredBy, isAlike } from './answer';

describe('answeredBy', () => {
  it.each([
    ['an echo', ['ab', 'abc'], 'ab', 0],
    ['capitals', ['ab', 'abc'], 'AB', 0],
    ['capitals after a space', ['ab', 'ab ', 'ab c'], 'AB', 0],
    ['a card number in groups', ['12345', '123456'], '1234 5', 0],
    ['spaces taken out', ['a b', 'a bc'], 'ab', 0],
    ['punctuation taken out', ['a.', 'a. ', 'a. b'], 'a ', 1],
    ['another script', ['при', 'прив'], 'ПРИ', 0],
    ['digits after Backspace', ['1234678', '123678'], '1236 78', 1],
    ['capitals after Backspace', ['ab.', 'ab', 'a'], 'A', 2],
    ['the newest', ['ab', 'abc'], 'ABC', 1],
    ['its own text', ['se', 'ser'], 'SERVER TEXT', -1],
    ['a clear', ['ab', 'abc'], '', -1],
    ['letters added', ['1', '12'], '1 kg', -1],
    // The only one that waits: whatever comes is for it.
    ['one report', ['ab'], 'AB', -1],
    ['one report, echoed', ['ab'], 'ab', 0],
    ['punctuation alone', ['--', '--a'], '#', -1],
    ['dashes for spaces', [' ', ' 1', ' 1 a'], '-1', 1],
    ['a dash alone', [' ', ' 1'], '-', 0],
  ])('%s', (_name, asked, value, index) => {
    expect(answeredBy(asked, value)).toBe(index);
  });
});

/**
 * A field and its owner on a clock, typed at the end at random times, with
 * Backspace now and then: whether an answer to an older text takes letters
 * away, and whether what is on screen ends as the owner's.
 */
interface Owner {
  readonly delay: number;
  readonly isDebounced?: boolean;
}

let seed = 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const letters = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '');

function type(
  characters: string,
  change: (text: string) => string,
  { delay, isDebounced = false }: Owner,
  backspace: number,
) {
  const queue: { at: number; run: () => void }[] = [];
  let now = 0;
  let value = '';
  let draft: string | undefined;
  let asked: string[] = [];
  let isLost = false;
  let last = 0;
  const answer = (text: string) => {
    if (text === value) return;
    value = text;
    const index = answeredBy(asked, text);
    const isSame = asked[index] === text ? Object.is : isAlike;
    asked = index === -1 ? [] : asked.slice(index + 1);
    if (asked.length > 0 && !isSame(asked.at(-1)!, text)) return;
    if (letters(text) !== letters(change(draft ?? value))) isLost = true;
    draft = asked.length > 0 ? text : undefined;
  };
  let at = 0;
  const count = 6 + Math.floor(random() * 10);
  for (let step = 0; step < count; step++) {
    at += 25 + random() * 160;
    const character =
      random() < backspace
        ? '<'
        : characters[Math.floor(random() * characters.length)]!;
    queue.push({
      at,
      run() {
        const before = draft ?? value;
        const text =
          character === '<' ? before.slice(0, -1) : before + character;
        if (text === before) return;
        draft = text;
        asked.push(text);
        const id = ++last;
        queue.push({
          at: now + delay,
          run: () => {
            if (!isDebounced || id === last) answer(change(text));
          },
        });
      },
    });
  }
  while (queue.length > 0) {
    // The sort is stable: of two at one time the first goes first.
    queue.sort((one, other) => one.at - other.at);
    const next = queue.shift()!;
    now = next.at;
    next.run();
  }
  return { isLost, shown: draft ?? value, value };
}

describe('typing for an owner that changes the text', () => {
  const card = (text: string) =>
    text.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');
  const APPS: [string, string, (text: string) => string][] = [
    ['capitals', 'abcde fg ', (text) => text.toUpperCase()],
    ['a card number', '1234567890', card],
    ['no spaces', 'abcde fg ', (text) => text.replaceAll(' ', '')],
    ['digits only', '12345a-', (text) => text.replace(/\D/g, '')],
    ['dashes for spaces', 'abcde fg ', (text) => text.replaceAll(' ', '-')],
    ['no punctuation', 'abc.-, ', (text) => text.replace(/[^\w ]/g, '')],
  ];
  const OWNERS: Owner[] = [
    { delay: 0 },
    { delay: 30 },
    { delay: 80 },
    { delay: 300 },
    { delay: 100, isDebounced: true },
    { delay: 400, isDebounced: true },
  ];
  const RUNS = 300;
  /** How many runs lose letters. */
  const lose = (index: number, owner: Owner, backspace: number) => {
    seed = 7;
    const [, characters, change] = APPS[index]!;
    return Array.from({ length: RUNS }, () =>
      type(characters, change, owner, backspace),
    ).filter((each) => each.isLost).length;
  };
  const NAMES = APPS.map(([name], index) => [name, index] as const);

  it.each(NAMES)('loses no letter: %s', (_name, index) => {
    for (const owner of OWNERS) {
      expect(lose(index, owner, 0), JSON.stringify(owner)).toBe(0);
    }
  });

  it.each(NAMES)('with Backspace now and then: %s', (_name, index) => {
    for (const owner of OWNERS) {
      // Of an app that takes characters out, a late answer can fit two texts
      // then. Before, more than half of these runs lost letters.
      const isUnclear =
        index > 1 && index !== 4 && !owner.isDebounced && owner.delay > 30;
      expect(
        lose(index, owner, 0.2) / RUNS,
        JSON.stringify(owner),
      ).toBeLessThanOrEqual(isUnclear ? 0.1 : 0);
    }
  });

  it('a debounced app’s capitals show, also of a text typed before', () => {
    seed = 7;
    const owner = { delay: 400, isDebounced: true };
    for (let run = 0; run < RUNS; run++) {
      const { shown, value } = type(APPS[0]![1], APPS[0]![2], owner, 0.2);
      expect(shown).toBe(value);
    }
  });
});
