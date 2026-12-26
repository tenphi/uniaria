import { expect, it } from 'vitest';

import { caretAfter } from './caret';

/** The caret is the bar in both texts. */
it.each([
  // Capitals: the same length.
  ['Ab|2', 'AB|2'],
  ['ab|cd', 'AB|CD'],
  ['x!|y', 'X!|Y'],
  ['|ab', '|AB'],
  ['ab|', 'AB|'],
  ['é😀b|c', 'É😀B|C'],
  ['stra\u00df|e', 'STRASS|E'],
  // Longer: groups.
  ['12345|', '1234 5|'],
  ['12345| 678', '1234 5|678'],
  ['129|34 5678', '129|3 4567 8'],
  ['1234|567', '1,234,|567'],
  // Shorter: spaces out, a limit, one hyphen in place of two.
  ['12 |34', '12|34'],
  ['1239|4', '1239|'],
  ['a--|b', 'a-|b'],
  // Another text.
  ['ab|c', '|'],
  ['ab|c', 'x|'],
])('%s becomes %s', (typed, next) => {
  expect(
    caretAfter(
      typed.replace('|', ''),
      typed.indexOf('|'),
      next.replace('|', ''),
    ),
  ).toBe(next.indexOf('|'));
});
