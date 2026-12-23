/**
 * What both of Calendar's suites share: a selected day's name on Apple's
 * devices. VoiceOver leaves out `aria-selected` on a grid's cell, so there
 * the name ends with `selectedLabel` (the spec's Announcements; owner,
 * 2026-12-23): "Thursday, December 24, 2026, selected".
 */

import { vi } from 'vitest';

const isApple = () => /^(Mac|iPhone|iPad)/i.test(navigator.platform);

/** The end of a selected day's name on Apple's devices, by default. */
export const SELECTED = ', selected';

/**
 * A day's name without that end, so a scenario that checks which date a day
 * has passes on every machine.
 */
export function dateNameOf(day: HTMLElement): string | null {
  const name = day.getAttribute('aria-label');
  return isApple() &&
    day.getAttribute('aria-selected') === 'true' &&
    name?.endsWith(SELECTED)
    ? name.slice(0, -SELECTED.length)
    : name;
}

/**
 * The virtual screen reader's phrases with "selected" said once: on Apple's
 * devices it reads the name's and the attribute's.
 */
export const saidOnce = (phrases: readonly string[]): string[] =>
  phrases.map((phrase) => phrase.replace(SELECTED + SELECTED, SELECTED));

/** Runs `run` as if on another machine: `MacIntel`, `iPhone` or `Win32`. */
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
