/**
 * Saved layouts (spec, Saving the layout; owner, 2026-12-08, #362), as UI
 * SDK's `autoSaveId`, on `createPreference` and the storages of
 * `@uniaria/core/preferences`: one JSON object under the consumer's key,
 * with an entry per set of panels, keyed by the panels' keys in order
 * joined with commas, holding their sizes in percent by key, rounded to
 * three decimals.
 *
 * Saving is a convenience, so nothing here throws or warns: text that isn't
 * JSON, an entry that misses a panel or holds anything but a finite number,
 * and a storage of the consumer's that throws all read as nothing saved,
 * and a write that fails leaves the layout as it is for this visit.
 */

import { createLocalStorage, createPreference } from '../../preferences';
import type { Preference, ValueStorage } from '../../preferences';

/** Each saved set of panels' sizes, by the set's keys joined with commas. */
type SavedLayouts = Readonly<Record<string, unknown>>;

const NOTHING: SavedLayouts = Object.freeze({});

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A storage of the consumer's, made one that never throws. It has no
 * `subscribe`, since another tab's save isn't followed: a layout that
 * moves under someone working there would surprise them.
 */
function guarded(storage: ValueStorage): ValueStorage {
  return {
    isServerReadable: storage.isServerReadable === true,
    get(key) {
      try {
        const text = storage.get(key);
        return typeof text === 'string' ? text : null;
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        return storage.set(key, value) === true;
      } catch {
        return false;
      }
    },
    remove(key) {
      try {
        return storage.remove(key) === true;
      } catch {
        return false;
      }
    },
  };
}

/** Where a splitter saves: `localStorage` unless the consumer gave one. */
export interface SavedLayoutStore {
  /**
   * The entry saved under `key` for `keys`, or `null`. Before the splitter
   * starts, only from a storage the server reads too (a cookie), so the
   * first render matches the server's HTML.
   */
  read(
    key: string,
    keys: readonly string[],
    isStarted: boolean,
  ): Readonly<Record<string, number>> | null;
  /** Saves `sizes`, in the order of `keys`, as their set's entry. */
  save(key: string, keys: readonly string[], sizes: readonly number[]): void;
}

/** A splitter's saved layouts, in the storage `storage()` returns. */
export function createSavedLayouts(
  storage: () => ValueStorage | undefined,
): SavedLayoutStore {
  let fallback: ValueStorage | undefined;
  let last:
    | {
        readonly key: string;
        readonly from: ValueStorage;
        readonly preference: Preference<SavedLayouts>;
      }
    | undefined;
  /** The preference for `key` in the current storage. */
  const preferenceOf = (key: string): Preference<SavedLayouts> => {
    const given = storage();
    const from =
      typeof given === 'object' && given !== null
        ? given
        : (fallback ??= createLocalStorage());
    if (last?.key !== key || last.from !== from) {
      last = {
        key,
        from,
        preference: createPreference<SavedLayouts>({
          key,
          defaultValue: NOTHING,
          storage: from === fallback ? from : guarded(from),
          isValid: isRecord,
        }),
      };
    }
    return last.preference;
  };

  return {
    read(key, keys, isStarted) {
      if (keys.length === 0) return null;
      const preference = preferenceOf(key);
      const entry = (
        isStarted ? preference.get() : preference.getServerValue()
      )[keys.join(',')];
      if (!isRecord(entry)) return null;
      const sizes: Record<string, number> = {};
      for (const panel of keys) {
        const size = Object.prototype.hasOwnProperty.call(entry, panel)
          ? entry[panel]
          : undefined;
        if (typeof size !== 'number' || !Number.isFinite(size)) return null;
        sizes[panel] = size;
      }
      return sizes;
    },
    save(key, keys, sizes) {
      if (keys.length === 0) return;
      const preference = preferenceOf(key);
      const entry = Object.fromEntries(
        keys.map((panel, index) => [
          panel,
          Math.round((sizes[index] ?? 0) * 1000) / 1000,
        ]),
      );
      preference.set({ ...preference.get(), [keys.join(',')]: entry });
    },
  };
}
