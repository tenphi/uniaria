import { describe, expect, it } from 'vitest';

import { createCookieStorage } from '../../preferences';
import { MAX_ENTRIES, createSavedLayouts, entryKeyOf } from './saved-layouts';

describe('saved layouts in a cookie', () => {
  it('drop the oldest entries a save doesn’t fit beside under the browser’s limit', () => {
    const key = `uniaria-layouts-${Math.random().toString(36).slice(2)}`;
    const storage = createCookieStorage();
    const saved = createSavedLayouts(() => storage);
    // Four panels with keys of about a hundred characters: an entry takes
    // about 1 KB percent-encoded, so a few fill the 4 KB browsers keep.
    const setOf = (index: number) =>
      Array.from(
        { length: 4 },
        (_, panel) => `${'panel'.repeat(20)}-${index}-${panel}`,
      );
    const sizes = [10, 20, 30, 40];
    try {
      for (let index = 0; index < MAX_ENTRIES; index++) {
        saved.save(key, setOf(index), sizes);
        // Each save lands in the cookie.
        expect(JSON.parse(storage.get(key)!)[entryKeyOf(setOf(index))]).toEqual(
          Object.fromEntries(
            setOf(index).map((panel, at) => [panel, sizes[at]]),
          ),
        );
      }
      const text = storage.get(key)!;
      const names = Object.keys(JSON.parse(text));
      expect(names.length).toBeGreaterThan(1);
      expect(names.length).toBeLessThan(MAX_ENTRIES);
      expect(names.at(-1)).toBe(entryKeyOf(setOf(MAX_ENTRIES - 1)));
      expect(
        encodeURIComponent(key).length + encodeURIComponent(text).length,
      ).toBeLessThanOrEqual(4096);
    } finally {
      storage.remove(key);
    }
  });
});
