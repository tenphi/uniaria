import { describe, expect, it } from 'vitest';

import { answersTo, applyChange } from './answers';
import type { AskedChange } from './answers';

const NOW = 5000;
/** Changes asked for one after another, from `before`. */
function ask(
  before: readonly string[],
  ...changes: { add?: string[]; remove?: string[]; at?: number }[]
): readonly AskedChange[] {
  let base = before;
  return changes.map(({ add = [], remove = [], at = NOW }) => {
    const change = { added: add, removed: remove, at };
    base = applyChange(base, change);
    return { ...change, requested: base };
  });
}
/** `+` took, `-` refused, with what the owner left out. */
const read = (
  waiting: readonly AskedChange[],
  before: readonly string[],
  value: readonly string[],
) =>
  answersTo(waiting, before, value, NOW).map(
    ({ isTaken, missing }) => (isTaken ? '+' : '-') + missing.join(),
  );

describe('an answer to one tag', () => {
  it.each<[string, string[], string[], string]>([
    ['as asked for', ['Kiwi'], ['Kiwi', 'Red Fig'], '+'],
    ['sorted', ['Zoe'], ['Red Fig', 'Zoe'], '+'],
    ['upper case, all of them', ['Kiwi'], ['KIWI', 'RED FIG'], '+'],
    ['ids', ['Kiwi'], ['t1', 't2'], '+'],
    ['the oldest dropped', ['a', 'b'], ['b', 'Red Fig'], '+'],
    ['the same in a new list', ['Kiwi'], ['Kiwi'], '-Red Fig'],
    ['only sorted', ['b', 'a'], ['a', 'b'], '-Red Fig'],
    ['only tidied', ['Kiwi'], ['KIWI'], '-Red Fig'],
    ['the oldest dropped, and rewritten', ['a', 'b'], ['b', 'f'], '-Red Fig'],
  ])('%s', (_, before, value, expected) => {
    expect(read(ask(before, { add: ['Red Fig'] }), before, value)).toEqual([
      expected,
    ]);
  });

  it('counts for a second, unless it holds the tag', () => {
    const late = ask([], { add: ['Fig'], at: NOW - 1000 });
    expect(read(late, [], ['FIG'])).toEqual(['-Fig']);
    expect(read(late, [], ['x', 'Fig'])).toEqual(['+']);
  });
});

describe('an answer to a list', () => {
  const list = ask(['x'], { add: ['a', 'b', 'c'] });
  it.each<[string, string[], string]>([
    ['all rewritten', ['X', 'A', 'B', 'C'], '+'],
    ['one rewritten', ['x', 'a', 'B', 'c'], '+'],
    ['a part, as typed', ['x', 'a', 'c'], '+b'],
    ['a part, rewritten', ['x', 'A', 'B'], '-a,b,c'],
    ['none', ['x'], '-a,b,c'],
  ])('%s', (_, value, expected) => {
    expect(read(list, ['x'], value)).toEqual([expected]);
  });
});

describe('an answer while several wait', () => {
  const two = ask(['x'], { add: ['a'] }, { add: ['b'] });
  it.each<[string, string[], string[]]>([
    ['is the first’s', ['x', 'A'], ['+']],
    ['is both’s', ['X', 'A', 'B'], ['+', '+']],
    ['holds only the second’s', ['x', 'b'], ['-a', '+']],
    ['refuses the first', ['X'], ['-a']],
  ])('%s', (_, value, expected) => {
    expect(read(two, ['x'], value)).toEqual(expected);
  });

  it('goes past one that was refused in silence', () => {
    const waiting = ask([], { add: ['a'], at: NOW - 1500 }, { add: ['b'] });
    expect(read(waiting, [], ['B'])).toEqual(['-a', '+']);
  });

  it('may remove one, and add another', () => {
    const waiting = ask(['x'], { add: ['a'] }, { remove: ['x'] });
    expect(read(waiting, ['x'], ['a'])).toEqual(['+', '+']);
    expect(read(waiting, ['x'], ['X', 'A'])).toEqual(['+']);
    expect(read(waiting, ['x'], ['x', 'A'])).toEqual(['+']);
    // No more tags than before: `A` may be `x`, tidied.
    expect(read(waiting, ['x'], ['A'])).toEqual(['-a']);
    expect(read(waiting, ['x'], [])).toEqual(['-a']);
    expect(read(waiting, ['x'], ['x'])).toEqual(['-a']);
  });

  it('may drop the tag that a later one removes', () => {
    const waiting = ask(
      ['x', 'y'],
      { add: ['a'] },
      { add: ['b'] },
      { remove: ['x'] },
    );
    expect(read(waiting, ['x', 'y'], ['y', 'a'])).toEqual(['+']);
    const cleared = ask(['x'], { add: ['a'] }, { remove: ['x', 'a'] });
    expect(read(cleared, ['x'], ['a'])).toEqual(['+']);
  });

  it('is one refusal, not a removal too, with the same tags again', () => {
    const waiting = ask([], { add: ['a'] }, { remove: ['a'] }, { add: ['b'] });
    expect(read(waiting, [], [])).toEqual(['-a']);
  });
});
