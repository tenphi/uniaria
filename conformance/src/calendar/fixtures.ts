/**
 * What both of Calendar's suites share: a selected day's name where a screen
 * reader leaves out `aria-selected`. There the name ends with
 * `selectedLabel` (the spec's Announcements; owner, 2026-12-23): "Thursday,
 * December 24, 2026, selected".
 *
 * - VoiceOver never reads it on a grid's cell: on Apple's devices the name
 *   of every selected day says it.
 * - NVDA leaves it out when focus comes to the only selected day of a grid:
 *   on Windows that day's name says it, except on the pick itself, where
 *   NVDA reads the attribute.
 */

import { vi } from 'vitest';

const canNameSelected = () =>
  /^(Mac|iPhone|iPad|Win)/i.test(navigator.platform);

/** The end of a selected day's name there, by default. */
export const SELECTED = ', selected';

/**
 * A day's name without that end, so a scenario that checks which date a day
 * has passes on every machine.
 */
export function dateNameOf(day: HTMLElement): string | null {
  const name = day.getAttribute('aria-label');
  return canNameSelected() &&
    day.getAttribute('aria-selected') === 'true' &&
    name?.endsWith(SELECTED)
    ? name.slice(0, -SELECTED.length)
    : name;
}

/**
 * The virtual screen reader's phrases with "selected" said once: where the
 * name says it too, it reads the name's and the attribute's.
 */
export const saidOnce = (phrases: readonly string[]): string[] =>
  phrases.map((phrase) => phrase.replace(SELECTED + SELECTED, SELECTED));

/**
 * Runs `run` as if on another machine: `MacIntel`, `iPhone`, `Win32` or
 * `Linux x86_64`.
 */
export async function onPlatform(
  platform: string,
  run: () => Promise<void>,
): Promise<void> {
  const spy = vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
  try {
    await run();
  } finally {
    spy.mockRestore();
  }
}
