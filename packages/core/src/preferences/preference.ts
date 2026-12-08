/**
 * A preference (owner, 2026-12-08, #362): one typed value people choose,
 * like a sidebar's width or a table's density, kept in a storage between
 * visits, with a default, parsing and validation, and subscribers.
 *
 * `get()` always shows what the storage holds: it reads the stored text,
 * which is cheap, and parses it again only when the text changed, so it
 * returns the same value until something changes, as `useSyncExternalStore`
 * needs. A write the storage refuses (blocked, full) still changes the
 * value for this page, until the storage itself changes.
 *
 * The server can't read localStorage or sessionStorage, so
 * `getServerValue()` is the default for them, and the saved value for a
 * cookie, which the server reads from the request. A page rendered on the
 * server hydrates from it, then catches up with `get()`.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/foundation/preferences/preference.ts, at
 * 0.1.0-beta.24. Copyright Vercel, Inc. Licensed under the Apache License,
 * Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
 */

import type { ValueStorage } from './storage';

/** Options for `createPreference`. */
export interface PreferenceOptions<Value> {
  /** The key the value is saved under. */
  readonly key: string;
  /** The value while nothing valid is saved. */
  readonly defaultValue: Value;
  /**
   * Where the value is kept between visits. Without one, it lasts until
   * the page reloads.
   */
  readonly storage?: ValueStorage | null;
  /**
   * Turns saved text into a value. `JSON.parse` by default. A throw counts
   * as nothing saved.
   */
  readonly parse?: (text: string) => unknown;
  /** Turns a value into text to save. `JSON.stringify` by default. */
  readonly serialize?: (value: Value) => string;
  /**
   * Whether a value is one the preference takes. A saved value that isn't
   * reads as `defaultValue`, and `set()` refuses it. Every value by
   * default.
   */
  readonly isValid?: (value: unknown) => boolean;
}

/** A value kept between visits, from `createPreference`. */
export interface Preference<Value> {
  /** The key the value is saved under. */
  readonly key: string;
  /** The value while nothing valid is saved. */
  readonly defaultValue: Value;
  /**
   * The value now: the saved one, or `defaultValue`. The same value until
   * it changes.
   */
  get(): Value;
  /**
   * What the server renders, so the browser's first render hydrates
   * without a mismatch: the saved value when the storage is one the server
   * reads (a cookie), else `defaultValue`.
   */
  getServerValue(): Value;
  /**
   * Changes the value and saves it. Returns whether it changed: `false`
   * for the value it already has, or one `isValid` refuses. A storage that
   * refuses the write (blocked, full) still changes it for this page.
   */
  set(value: Value): boolean;
  /** Removes the saved value, so the preference is `defaultValue` again. */
  reset(): void;
  /**
   * Runs `listener` with the value after every change: from this page, or
   * from another tab where the storage hears it. Returns the function that
   * stops it.
   */
  subscribe(listener: (value: Value) => void): () => void;
}

/** A value that saves as JSON, and anything JSON reads back. */
const json = {
  parse: (text: string): unknown => JSON.parse(text),
  serialize: (value: unknown): string => JSON.stringify(value),
};

const isAnything = (): boolean => true;

/**
 * A typed value kept in `storage` under `key`: read with `get()`, changed
 * with `set()`, and heard with `subscribe()`, across components and tabs.
 */
export function createPreference<Value>(
  options: PreferenceOptions<Value>,
): Preference<Value> {
  const { key, defaultValue, storage } = options;
  if (typeof key !== 'string' || key === '') {
    throw new Error('A preference needs a key, like "sidebar-width".');
  }
  const parse = options.parse ?? json.parse;
  const serialize =
    options.serialize ?? (json.serialize as (value: Value) => string);
  const isValid = options.isValid ?? isAnything;
  if (!isValid(defaultValue)) {
    throw new Error(`The preference "${key}" refuses its own defaultValue.`);
  }

  const decode = (text: string | null): Value => {
    if (text === null) return defaultValue;
    try {
      const value = parse(text);
      return isValid(value) ? (value as Value) : defaultValue;
    } catch {
      return defaultValue;
    }
  };

  let value = defaultValue;
  // The text the storage held when the preference last read or wrote it;
  // `undefined` before the first read.
  let saved: string | null | undefined;
  let server: { readonly value: Value } | undefined;
  const listeners = new Set<(value: Value) => void>();
  let stopStorage: (() => void) | undefined;

  /** Reads the storage; returns whether the value changed. */
  const sync = (): boolean => {
    if (!storage) return false;
    const text = storage.get(key);
    if (text === saved) return false;
    saved = text;
    const next = decode(text);
    if (Object.is(next, value)) return false;
    value = next;
    return true;
  };

  const notify = () => {
    for (const listener of [...listeners]) listener(value);
  };

  /** Moves to `next`, writing `text` (`null` removes); notifies on a change. */
  const commit = (next: Value, text: string | null): void => {
    const before = saved;
    // Set first: the storage tells this preference's own subscription
    // about the write, which then finds nothing new.
    saved = text;
    value = next;
    if (storage) {
      const isWritten =
        text === null ? storage.remove(key) : storage.set(key, text);
      // The storage still holds the old text, so the value stays this
      // page's until the storage changes.
      if (!isWritten) saved = before;
    }
    notify();
  };

  return {
    key,
    defaultValue,
    get() {
      sync();
      return value;
    },
    getServerValue() {
      server ??= {
        value: storage?.isServerReadable
          ? decode(storage.get(key))
          : defaultValue,
      };
      return server.value;
    },
    set(next) {
      if (!isValid(next)) return false;
      sync();
      const text = serialize(next);
      if (text === serialize(value)) return false;
      commit(next, text);
      return true;
    },
    reset() {
      sync();
      if (serialize(value) !== serialize(defaultValue)) {
        commit(defaultValue, null);
      } else if (saved != null && storage?.remove(key)) {
        // Saved text that reads as the default (an invalid value): only
        // the storage changes.
        saved = null;
      }
    },
    subscribe(listener) {
      // A wrapper per subscription, so one listener subscribed twice stops
      // once per call.
      const entry = (next: Value) => listener(next);
      listeners.add(entry);
      if (listeners.size === 1 && storage?.subscribe) {
        sync();
        stopStorage = storage.subscribe(key, () => {
          if (sync()) notify();
        });
      }
      return () => {
        if (!listeners.delete(entry) || listeners.size > 0) return;
        stopStorage?.();
        stopStorage = undefined;
      };
    },
  };
}
