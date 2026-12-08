/**
 * Where values are kept between visits (owner, 2026-12-08, #362): text
 * under keys, in localStorage, sessionStorage or cookies. Preferences save
 * through it, and so can anything that keeps a JSON value under a key, like
 * a splitter's layout.
 *
 * Every storage is safe where storage isn't there or is blocked: on the
 * server, in a sandboxed frame, in private browsing, when it's full or when
 * cookies are off. Reads then return `null` and writes return `false`,
 * never throw.
 *
 * A write reaches every storage of the same kind and key on the page, which
 * the browser's own `storage` event never reports to the page that wrote.
 * The listeners live on the window under a `Symbol.for` key, so two copies
 * of UniAria on one page hear each other. Other tabs come through the
 * `storage` event for localStorage, and through `cookieStore` for cookies
 * where the browser has it (Baseline only since 2025, so detected; without
 * it, other tabs' cookie writes show on the next read).
 *
 * A cookie is the one storage the server reads, from the request's
 * `Cookie` header, so a value kept there renders right from the first
 * render.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/foundation/storage/storage.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

/** The storages the inline scripts can read before the page paints. */
export type StorageKind = 'local' | 'session' | 'cookie';

/**
 * Where values are kept: text under keys. `createLocalStorage`,
 * `createSessionStorage` and `createCookieStorage` make one; anything with
 * `get`, `set` and `remove` works too, like a storage of your own on a
 * server.
 */
export interface ValueStorage {
  /**
   * Which of UniAria's storages it is, so an inline script can read it
   * before the page paints. Leave it out for a storage of your own.
   */
  readonly kind?: StorageKind;
  /**
   * Whether the server reads it too, so a saved value renders from the
   * first render. True for cookies.
   */
  readonly isServerReadable?: boolean;
  /** Whether a write can go through now. A later write can still fail. */
  isAvailable?(): boolean;
  /** The text saved under `key`, or `null` when there is none or it can't be read. */
  get(key: string): string | null;
  /** Saves `value` under `key`. Returns whether the write went through. */
  set(key: string, value: string): boolean;
  /** Removes what is saved under `key`. Returns whether it went through. */
  remove(key: string): boolean;
  /**
   * Runs `listener` when the text under `key` changes through another
   * storage of the same kind on the page, or in another tab. Returns the
   * function that stops it.
   */
  subscribe?(key: string, listener: (value: string | null) => void): () => void;
}

/** Options for `createCookieStorage`. */
export interface CookieStorageOptions {
  /**
   * The request's `Cookie` header, on the server, so it reads what the
   * browser will.
   */
  readonly cookie?: string | null;
  /** How long a cookie lasts, in seconds. A year by default. */
  readonly maxAge?: number;
  /** The paths that send the cookie. `/` by default. */
  readonly path?: string;
  /** The domain that sends the cookie. The page's host by default. */
  readonly domain?: string;
  /** Whether other sites' requests send the cookie. `lax` by default. */
  readonly sameSite?: 'strict' | 'lax' | 'none';
  /** Whether only HTTPS requests send it. True on HTTPS pages by default. */
  readonly isSecure?: boolean;
}

type Listener = (value: string | null) => void;

/** The window property; part of the contract between copies of UniAria. */
const LISTENERS = Symbol.for('@uniaria/storage/v1');

type ListenerWindow = Window & {
  [LISTENERS]?: Map<string, Set<Listener>>;
};

/** The page's window, or undefined on the server. */
function pageWindow(): Window | undefined {
  return typeof window === 'undefined' ? undefined : window;
}

/** The listeners of every storage of one kind and key on the page. */
function listenersOf(kind: string, key: string): Set<Listener> | undefined {
  const view = pageWindow() as ListenerWindow | undefined;
  if (!view) return undefined;
  const all = (view[LISTENERS] ??= new Map());
  const id = `${kind}:${key}`;
  let listeners = all.get(id);
  if (!listeners) all.set(id, (listeners = new Set()));
  return listeners;
}

function tell(kind: string, key: string, value: string | null): void {
  for (const listener of [...(listenersOf(kind, key) ?? [])]) {
    listener(value);
  }
}

function checkKey(key: string): void {
  if (typeof key !== 'string' || key === '') {
    throw new Error('A storage key is a non-empty string.');
  }
}

/** Listens to the page's other storages of `kind` under `key`. */
function hearPage(kind: string, key: string, listener: Listener): () => void {
  // A wrapper per subscription, so one listener subscribed twice stops
  // once per call.
  const entry: Listener = (value) => listener(value);
  const listeners = listenersOf(kind, key);
  listeners?.add(entry);
  return () => listeners?.delete(entry);
}

// The Storage objects that took a write. Only success is remembered: a full
// storage takes writes again once space frees up.
const writable = new WeakSet<Storage>();

function createWebStorage(kind: 'local' | 'session'): ValueStorage {
  // Reading the property throws where storage is blocked, as in a
  // sandboxed frame or with cookies off in some browsers.
  const area = (): Storage | undefined => {
    const view = pageWindow();
    if (!view) return undefined;
    try {
      return kind === 'local' ? view.localStorage : view.sessionStorage;
    } catch {
      return undefined;
    }
  };

  const write = (key: string, value: string | null): boolean => {
    checkKey(key);
    const target = area();
    if (!target) return false;
    try {
      if (value === null) target.removeItem(key);
      else target.setItem(key, value);
    } catch {
      // Blocked, or full.
      return false;
    }
    writable.add(target);
    tell(kind, key, value);
    return true;
  };

  return {
    kind,
    isServerReadable: false,
    isAvailable() {
      const target = area();
      if (!target) return false;
      if (writable.has(target)) return true;
      try {
        const probe = '__uniaria_storage__';
        target.setItem(probe, probe);
        target.removeItem(probe);
        writable.add(target);
        return true;
      } catch {
        return false;
      }
    },
    get(key) {
      checkKey(key);
      try {
        return area()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set: (key, value) => write(key, value),
    remove: (key) => write(key, null),
    subscribe(key, listener) {
      checkKey(key);
      const stopPage = hearPage(kind, key, listener);
      const view = pageWindow();
      if (!view) return stopPage;
      // Other tabs (localStorage) and other frames of this tab
      // (sessionStorage). `key` is null when the storage was cleared.
      const onStorage = (event: StorageEvent) => {
        if (event.key !== key && event.key !== null) return;
        if (event.storageArea !== area()) return;
        listener(event.key === null ? null : event.newValue);
      };
      view.addEventListener('storage', onStorage);
      return () => {
        stopPage();
        view.removeEventListener('storage', onStorage);
      };
    },
  };
}

/**
 * Keeps values in localStorage: they last until removed and reach every
 * tab of the site. The server can't read them.
 */
export function createLocalStorage(): ValueStorage {
  return createWebStorage('local');
}

/**
 * Keeps values in sessionStorage: they last while the tab is open and stay
 * in that tab. The server can't read them.
 */
export function createSessionStorage(): ValueStorage {
  return createWebStorage('session');
}

/** The value of cookie `name` in a `Cookie` header, decoded. */
export function readCookie(
  header: string | null | undefined,
  name: string,
): string | null {
  if (!header) return null;
  for (const pair of header.split(';')) {
    const at = pair.indexOf('=');
    if (at < 0 || pair.slice(0, at).trim() !== name) continue;
    try {
      return decodeURIComponent(pair.slice(at + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

/** The page's cookies, or undefined where they can't be read. */
function documentCookie(): string | undefined {
  const view = pageWindow();
  if (!view) return undefined;
  try {
    // `navigator.cookieEnabled` is only Baseline since 2024: where it's
    // missing, reading `document.cookie` is the test.
    if (view.navigator.cookieEnabled === false) return undefined;
    const cookie = view.document.cookie;
    return typeof cookie === 'string' ? cookie : undefined;
  } catch {
    // A sandboxed frame without `allow-same-origin`.
    return undefined;
  }
}

type CookieChange = Event & {
  readonly changed?: readonly { readonly name: string }[];
  readonly deleted?: readonly { readonly name: string }[];
};

/**
 * Keeps values in cookies, one per key, which every request to the site
 * sends. On the server, pass the request's `Cookie` header as `cookie`, so
 * a saved value renders from the first render.
 */
export function createCookieStorage(
  options: CookieStorageOptions = {},
): ValueStorage {
  const read = (key: string): string | null => {
    checkKey(key);
    const name = encodeURIComponent(key);
    if (!pageWindow()) return readCookie(options.cookie, name);
    return readCookie(documentCookie(), name);
  };

  const write = (key: string, value: string | null): boolean => {
    checkKey(key);
    const view = pageWindow();
    if (!view || documentCookie() === undefined) return false;
    const isSecure = options.isSecure ?? view.location.protocol === 'https:';
    const parts = [
      `${encodeURIComponent(key)}=${value === null ? '' : encodeURIComponent(value)}`,
      `path=${options.path ?? '/'}`,
      `max-age=${value === null ? 0 : (options.maxAge ?? 31536000)}`,
      `samesite=${options.sameSite ?? 'lax'}`,
    ];
    if (options.domain) parts.push(`domain=${options.domain}`);
    if (isSecure) parts.push('secure');
    try {
      view.document.cookie = parts.join('; ');
    } catch {
      return false;
    }
    // The browser drops a cookie silently (too large, blocked, `secure` on
    // HTTP): only reading it back tells.
    if (read(key) !== value) return false;
    tell('cookie', key, value);
    return true;
  };

  return {
    kind: 'cookie',
    isServerReadable: true,
    isAvailable: () => documentCookie() !== undefined,
    get: read,
    set: (key, value) => write(key, value),
    remove: (key) => write(key, null),
    subscribe(key, listener) {
      checkKey(key);
      const stopPage = hearPage('cookie', key, listener);
      const store = (pageWindow() as { cookieStore?: EventTarget } | undefined)
        ?.cookieStore;
      if (!store) return stopPage;
      const name = encodeURIComponent(key);
      const onChange = (event: Event) => {
        const { changed = [], deleted = [] } = event as CookieChange;
        if ([...changed, ...deleted].some((cookie) => cookie.name === name)) {
          listener(read(key));
        }
      };
      store.addEventListener('change', onChange);
      return () => {
        stopPage();
        store.removeEventListener('change', onChange);
      };
    },
  };
}
