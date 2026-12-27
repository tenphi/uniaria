import { expect, it } from 'vitest';

import { createPendingCommit } from './pending-commit';

/** An owner that answers when the test says so. */
function owner() {
  let onValue: (value: string) => void = () => undefined;
  const said: string[] = [];
  const pending = createPendingCommit<string>(
    {
      watch(_read, callback) {
        onValue = callback as never;
      },
    },
    { read: () => '', isSame: Object.is },
  );
  return {
    said,
    pending,
    ask: (value: string) =>
      pending.after(value, false, true, () => said.push(value)),
    answer: (value: string) => onValue(value),
  };
}

it('an answer reports its own commit and ends those before it', () => {
  const { said, pending, ask, answer } = owner();
  for (const value of ['a', 'b', 'c']) ask(value);
  answer('b');
  expect(said).toEqual(['b']);
  expect(['a', 'b', 'c'].map(pending.has)).toEqual([false, false, true]);
  answer('b');
  expect(said).toEqual(['b']);
});

it('another value ends them all', () => {
  const { said, ask, answer } = owner();
  ask('a');
  ask('b');
  answer('z');
  answer('b');
  expect(said).toEqual([]);
});
