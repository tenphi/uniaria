/**
 * A color scheme (owner, 2026-12-08, #362): what people chose (`system`,
 * `light` or `dark`), what the browser prefers (`prefers-color-scheme`),
 * and what that resolves to. The choice is a preference, so it saves and
 * syncs across tabs as any does.
 *
 * `apply()` writes the scheme that shows on `<html>`, as the consumer
 * chose: an attribute, a class per scheme, and the `color-scheme`
 * property. `script()` returns the inline script that does the same
 * before the first paint, reading the saved choice and the browser's
 * preference itself, so a page never flashes the other scheme. The server
 * can't know the browser's preference: it renders a saved `light` or
 * `dark` from a cookie, and leaves `system` to the script.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/foundation/preferences/color-scheme.ts, at
 * 0.1.0-beta.24. Copyright Vercel, Inc. Licensed under the Apache License,
 * Version 2.0: https://www.apache.org/licenses/LICENSE-2.0
 */

import { warn } from '../dom/dev';
import { createPreference } from './preference';
import type { ValueStorage } from './storage';

/** What people choose: a scheme, or `system` to follow the browser. */
export type ColorSchemeValue = 'system' | 'light' | 'dark';

/** A scheme that shows. */
export type ResolvedColorScheme = 'light' | 'dark';

/** What a color scheme knows, from `get()` and `subscribe()`. */
export interface ColorSchemeState {
  /** What people chose. `system` follows the browser. */
  readonly value: ColorSchemeValue;
  /**
   * What the browser prefers, from `prefers-color-scheme`. `null` where it
   * isn't known, as on the server.
   */
  readonly system: ResolvedColorScheme | null;
  /** What shows: `value`, or `system` for `system`. `null` while unknown. */
  readonly resolved: ResolvedColorScheme | null;
}

/** Options for `createColorScheme`. */
export interface ColorSchemeOptions {
  /** Where the choice is kept between visits. */
  readonly storage?: ValueStorage | null;
  /** The key the choice is saved under. `color-scheme` by default. */
  readonly key?: string;
  /** The choice while none is saved. `system` by default. */
  readonly defaultValue?: ColorSchemeValue;
  /**
   * What the server, and the browser's first render, take the browser to
   * prefer, like a `Sec-CH-Prefers-Color-Scheme` header's answer. `null`
   * (unknown) by default.
   */
  readonly initialSystem?: ResolvedColorScheme | null;
  /**
   * The attribute on `<html>` that gets the scheme that shows, like
   * `data-color-scheme` (`light` or `dark`).
   */
  readonly attribute?: string;
  /** A class on `<html>` for each scheme, like `{ dark: 'dark' }`. */
  readonly classNames?: Partial<Record<ResolvedColorScheme, string>>;
  /**
   * Whether `<html>` gets the `color-scheme` property, so form controls,
   * scrollbars and `light-dark()` follow the scheme. False by default.
   */
  readonly shouldSetColorScheme?: boolean;
  /** The window to read and write, like a frame's. The page's by default. */
  readonly view?: Window;
}

/** A color scheme, from `createColorScheme`. */
export interface ColorScheme {
  /** What it knows now. The same object until something changes. */
  get(): ColorSchemeState;
  /**
   * What the server renders, so the browser's first render hydrates
   * without a mismatch: the saved choice when a cookie keeps it, and
   * `initialSystem` as the browser's preference.
   */
  getServerValue(): ColorSchemeState;
  /** Changes the choice and saves it. Returns whether it changed. */
  set(value: ColorSchemeValue): boolean;
  /**
   * Runs `listener` after every change, to the choice or the browser's
   * preference. Returns the function that stops it.
   */
  subscribe(listener: (state: ColorSchemeState) => void): () => void;
  /**
   * Writes the scheme that shows on `<html>` now and after every change,
   * as the options ask. Returns the function that stops it, which leaves
   * `<html>` as it is.
   */
  apply(): () => void;
  /**
   * The inline script that applies the saved choice before the first
   * paint. Render it in `<head>`, before the stylesheets. It reads a
   * storage from `createLocalStorage`, `createSessionStorage` or
   * `createCookieStorage`.
   */
  script(): string;
}

const VALUES: readonly ColorSchemeValue[] = ['system', 'light', 'dark'];

const isColorSchemeValue = (value: unknown): value is ColorSchemeValue =>
  VALUES.includes(value as ColorSchemeValue);

const QUERY = '(prefers-color-scheme: dark)';

const resolve = (
  value: ColorSchemeValue,
  system: ResolvedColorScheme | null,
): ResolvedColorScheme | null => (value === 'system' ? system : value);

// The script, in ES5, since it runs before any bundle or polyfill. Its
// arguments: the storage's kind, the key (a cookie's name encoded), the
// default, the attribute, the classes and whether to set `color-scheme`.
// It resolves as `get()` does, and writes as `apply()` does.
const APPLY = `function(k,n,d,a,c,s){try{var v=null,w=window,h=document.documentElement;try{if(k==="cookie"){var m=("; "+document.cookie).split("; "+n+"=");if(m.length>1)v=decodeURIComponent(m[1].split(";")[0])}else if(k)v=w[k+"Storage"].getItem(n)}catch(e){}if(v!=="system"&&v!=="light"&&v!=="dark")v=d;if(v==="system")v=w.matchMedia&&w.matchMedia(${JSON.stringify(QUERY)}).matches?"dark":"light";if(a)h.setAttribute(a,v);if(c){if(c.light)h.classList.toggle(c.light,v==="light");if(c.dark)h.classList.toggle(c.dark,v==="dark")}if(s)h.style.colorScheme=v}catch(e){}}`;

/** JSON, with `<` escaped so a value can't close the script element. */
const literal = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, '\\u003c');

/**
 * People's choice of a light or dark look, or the browser's: read it with
 * `get()`, change it with `set()`, put it on the page with `apply()` and
 * `script()`.
 */
export function createColorScheme(
  options: ColorSchemeOptions = {},
): ColorScheme {
  const {
    storage,
    key = 'color-scheme',
    attribute,
    classNames,
    shouldSetColorScheme = false,
  } = options;
  const defaultValue = options.defaultValue ?? 'system';
  const initialSystem = options.initialSystem ?? null;
  // Plain text, so a server or another script reads it as it is.
  const choice = createPreference<ColorSchemeValue>({
    key,
    defaultValue,
    storage,
    parse: (text) => text,
    serialize: (value) => value,
    isValid: isColorSchemeValue,
  });

  const view = (): Window | undefined =>
    options.view ?? (typeof window === 'undefined' ? undefined : window);
  let query: MediaQueryList | undefined;
  const queryOf = (): MediaQueryList | undefined => {
    const target = view();
    if (!target) return undefined;
    return (query ??= target.matchMedia(QUERY));
  };

  const state = (
    value: ColorSchemeValue,
    system: ResolvedColorScheme | null,
  ): ColorSchemeState => ({ value, system, resolved: resolve(value, system) });

  let current: ColorSchemeState | undefined;
  let server: ColorSchemeState | undefined;

  const get = (): ColorSchemeState => {
    const value = choice.get();
    const list = queryOf();
    const system: ResolvedColorScheme | null = list
      ? list.matches
        ? 'dark'
        : 'light'
      : initialSystem;
    if (current?.value !== value || current.system !== system) {
      current = state(value, system);
    }
    return current;
  };

  const listeners = new Set<(state: ColorSchemeState) => void>();
  let last: ColorSchemeState | undefined;
  let stop: (() => void) | undefined;

  const notify = () => {
    const next = get();
    if (next === last) return;
    last = next;
    for (const listener of [...listeners]) listener(next);
  };

  const subscribe = (listener: (state: ColorSchemeState) => void) => {
    // A wrapper per subscription, so one listener subscribed twice stops
    // once per call.
    const entry = (next: ColorSchemeState) => listener(next);
    listeners.add(entry);
    if (listeners.size === 1) {
      last = get();
      const list = queryOf();
      list?.addEventListener('change', notify);
      const stopChoice = choice.subscribe(notify);
      stop = () => {
        list?.removeEventListener('change', notify);
        stopChoice();
      };
    }
    return () => {
      if (!listeners.delete(entry) || listeners.size > 0) return;
      stop?.();
      stop = undefined;
    };
  };

  const write = ({ resolved }: ColorSchemeState) => {
    const root = view()?.document.documentElement;
    if (!root || !resolved) return;
    if (attribute) root.setAttribute(attribute, resolved);
    if (classNames?.light) {
      root.classList.toggle(classNames.light, resolved === 'light');
    }
    if (classNames?.dark) {
      root.classList.toggle(classNames.dark, resolved === 'dark');
    }
    if (shouldSetColorScheme) root.style.colorScheme = resolved;
  };

  return {
    get,
    getServerValue() {
      server ??= state(choice.getServerValue(), initialSystem);
      return server;
    },
    set: (value) => choice.set(value),
    subscribe,
    apply() {
      if (!attribute && !classNames && !shouldSetColorScheme) {
        warn(
          'createColorScheme(): apply() has nothing to write. Pass attribute, classNames or shouldSetColorScheme.',
        );
      }
      write(get());
      return subscribe(write);
    },
    script() {
      const kind = storage?.kind ?? null;
      const name = kind === 'cookie' ? encodeURIComponent(key) : key;
      const args = [
        kind,
        name,
        defaultValue,
        attribute ?? null,
        classNames ?? null,
        shouldSetColorScheme,
      ];
      return `(${APPLY})(${args.map(literal).join(',')})`;
    },
  };
}
