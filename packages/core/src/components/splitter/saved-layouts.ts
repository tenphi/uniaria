/**
 * Saved layouts (spec, Saving the layout; owner, 2026-12-08, #362), as UI
 * SDK's `autoSaveId`, on `createPreference` and the storages of
 * `@uniaria/core/preferences`: one JSON object under the consumer's key,
 * with an entry for each of the last `MAX_ENTRIES` sets of panels saved,
 * named by `entryKeyOf()`, holding their sizes in percent by key, rounded
 * to three decimals.
 *
 * An entry's name joins the panels' keys with commas, a comma or a
 * backslash inside a key escaped with a backslash, so two sets never share
 * an entry, and keys without either read as they are (`"files,editor"`).
 * Entries are kept in the order they were last saved, oldest first: a save
 * moves its set's entry to the end and drops the oldest past the limit, so
 * a storage that sees many sets, such as a cookie, which browsers keep to
 * about 4 KB, stays small.
 *
 * Saving is a convenience, so nothing here throws or warns: text that isn't
 * JSON, an entry that misses a panel or holds anything but a finite number,
 * and a storage of the consumer's that throws all read as nothing saved.
 * A write the storage refuses (a `set()` that returns `false` or throws)
 * goes again with one entry fewer each time, down to the set just saved:
 * first the entries the storage doesn't hold (a set too large on its own,
 * kept for this visit), so they never push out one it does, then the
 * oldest. When nothing fits (a blocked storage, a set too large on its
 * own), this visit keeps every set, as `createPreference` keeps a refused
 * value for the page.
 */

import { createLocalStorage, createPreference } from '../../preferences';
import type { Preference, ValueStorage } from '../../preferences';

/**
 * How many sets of panels a saved layout keeps: every set of three panels
 * that come and go beside one that stays (2³), more than an app shows.
 * Eight entries of four panels keyed by UUIDs take about 3 KB in a cookie,
 * percent-encoded, still under the 4 KB browsers keep; with ordinary keys,
 * under 500 bytes.
 */
export const MAX_ENTRIES = 8;

/** Each saved set of panels' sizes, under the name `entryKeyOf()` gives it. */
type SavedLayouts = Readonly<Record<string, unknown>>;

const NOTHING: SavedLayouts = Object.freeze({});

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const hasOwn = (record: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(record, key);

/**
 * The name of the entry for a set of panels: their keys in order, joined
 * with commas, each comma or backslash inside a key escaped with a
 * backslash, so no two sets share one.
 */
export function entryKeyOf(keys: readonly string[]): string {
  return keys.map((key) => key.replace(/[\\,]/g, '\\$&')).join(',');
}

/**
 * A storage made one that never throws, the consumer's included, and that
 * tells `onWrite` whether each write went through: anything but `false`
 * from `set()` or `remove()` did, since a storage of the consumer's may
 * return nothing. It has no `subscribe`, since another tab's save isn't
 * followed: a layout that moves under someone working there would surprise
 * them.
 */
function guarded(
  storage: ValueStorage,
  onWrite: (isWritten: boolean) => void,
): ValueStorage {
  const write = (run: () => unknown): boolean => {
    let isWritten = false;
    try {
      isWritten = run() !== false;
    } catch {
      // Blocked, or full.
    }
    onWrite(isWritten);
    return isWritten;
  };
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
    set: (key, value) => write(() => storage.set(key, value)),
    remove: (key) => write(() => storage.remove(key)),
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
  /**
   * Saves `sizes`, in the order of `keys`, as their set's entry, the most
   * recent of at most `MAX_ENTRIES`.
   */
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
        /** `from`, guarded. */
        readonly storage: ValueStorage;
        readonly preference: Preference<SavedLayouts>;
      }
    | undefined;
  /** Whether the storage took the last write. */
  let isWritten = true;
  /** The preference for `key` in the current storage, and that storage. */
  const savedIn = (key: string) => {
    const given = storage();
    const from =
      typeof given === 'object' && given !== null
        ? given
        : (fallback ??= createLocalStorage());
    if (last?.key !== key || last.from !== from) {
      const safe = guarded(from, (isOk) => {
        isWritten = isOk;
      });
      last = {
        key,
        from,
        storage: safe,
        preference: createPreference<SavedLayouts>({
          key,
          defaultValue: NOTHING,
          storage: safe,
          isValid: isRecord,
        }),
      };
    }
    return last;
  };
  /** The names of the entries `text` holds. */
  const namesIn = (text: string | null): ReadonlySet<string> => {
    if (text === null) return new Set();
    try {
      const value: unknown = JSON.parse(text);
      return new Set(isRecord(value) ? Object.keys(value) : []);
    } catch {
      return new Set();
    }
  };

  return {
    read(key, keys, isStarted) {
      if (keys.length === 0) return null;
      const { preference } = savedIn(key);
      const layouts = isStarted
        ? preference.get()
        : preference.getServerValue();
      const name = entryKeyOf(keys);
      const entry = hasOwn(layouts, name) ? layouts[name] : undefined;
      if (!isRecord(entry)) return null;
      const sizes: Record<string, number> = {};
      for (const panel of keys) {
        const size = hasOwn(entry, panel) ? entry[panel] : undefined;
        if (typeof size !== 'number' || !Number.isFinite(size)) return null;
        sizes[panel] = size;
      }
      return sizes;
    },
    save(key, keys, sizes) {
      if (keys.length === 0) return;
      const { preference, storage: held } = savedIn(key);
      const name = entryKeyOf(keys);
      const entry = Object.fromEntries(
        keys.map((panel, index) => [
          panel,
          Math.round((sizes[index] ?? 0) * 1000) / 1000,
        ]),
      );
      // The other sets' entries this visit has, oldest first, as many as
      // the limit leaves beside it.
      const all = Object.entries(preference.get()).filter(
        ([other, value]) => other !== name && isRecord(value),
      );
      const others = all.slice(Math.max(0, all.length - (MAX_ENTRIES - 1)));
      /** Saves `kept` and this set's entry; returns whether it went through. */
      const write = (kept: typeof others): boolean => {
        isWritten = true;
        preference.set(Object.fromEntries([...kept, [name, entry]]));
        return isWritten;
      };
      if (write(others)) return;
      // Refused (full, a cookie past the browser's limit, or blocked): again
      // with one entry fewer each time, first those the storage doesn't
      // hold, then the oldest it does.
      const stored = namesIn(held.get(key));
      const order = [
        ...others.filter(([other]) => !stored.has(other)),
        ...others.filter(([other]) => stored.has(other)),
      ].map(([other]) => other);
      for (let count = 1; count <= order.length; count++) {
        const dropped = new Set(order.slice(0, count));
        if (write(others.filter(([other]) => !dropped.has(other)))) return;
      }
      // Nothing fits: this visit keeps every set.
      write(others);
    },
  };
}
