/**
 * `emulateMedia`: what a test sets, the next file on the page must not find.
 */

import { expect, it } from 'vitest';

import { emulateMedia } from './media';

const isReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

it('puts reduced motion back with null, in every engine', async () => {
  expect(isReduced()).toBe(false);
  await emulateMedia({ reducedMotion: 'reduce' });
  expect(isReduced()).toBe(true);
  await emulateMedia({ reducedMotion: null });
  expect(isReduced()).toBe(false);
});
