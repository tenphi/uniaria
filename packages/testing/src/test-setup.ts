/**
 * Runs in every browser test file of this repository (`setupFiles` in
 * `vitest.config.ts`): once the file's tests are done, it takes the mouse to
 * the page's corner. The next file runs in the same page, and a browser may
 * report a hover on what it renders where the mouse rests. The file that left
 * the mouse there passes, and another one fails now and then (#505).
 *
 * A file whose tests share a place still calls `releaseInput()` after each.
 */

import { afterAll } from 'vitest';
import { commands } from 'vitest/browser';

import type {} from './conformance/input';

/** Whether the page last heard the mouse anywhere but in its corner. */
let isAway = false;

const note = (event: PointerEvent) => {
  isAway = event.clientX > 0 || event.clientY > 0;
};
for (const type of ['pointermove', 'pointerdown', 'pointerup'] as const) {
  window.addEventListener(type, note, { capture: true, passive: true });
}

// Registered first, so it runs after the file's own.
afterAll(async () => {
  if (isAway) await commands.uniPointerReset();
});
