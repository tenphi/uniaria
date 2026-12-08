import { describe, expect, it, vi } from 'vitest';

import { createColorScheme } from './color-scheme';
import { createPointerKind } from './pointer-kind';
import { createPreference } from './preference';
import type { ValueStorage } from './storage';
import {
  createCookieStorage,
  createLocalStorage,
  createSessionStorage,
  readCookie,
} from './storage';

/** A storage in memory, whose `outside()` writes as another tab would. */
function memoryStorage(
  options: { isServerReadable?: boolean; isWritable?: boolean } = {},
) {
  const values = new Map<string, string>();
  const listeners = new Set<{
    key: string;
    listener: (value: string | null) => void;
  }>();
  let isWritable = options.isWritable ?? true;
  const write = (key: string, value: string | null) => {
    if (!isWritable) return false;
    if (value === null) values.delete(key);
    else values.set(key, value);
    return true;
  };
  const storage = {
    isServerReadable: options.isServerReadable ?? false,
    get: (key) => values.get(key) ?? null,
    set: (key, value) => write(key, value),
    remove: (key) => write(key, null),
    subscribe(key, listener) {
      const entry = { key, listener };
      listeners.add(entry);
      return () => listeners.delete(entry);
    },
  } satisfies ValueStorage;
  return {
    storage,
    values,
    listenerCount: () => listeners.size,
    setWritable: (next: boolean) => (isWritable = next),
    outside(key: string, value: string | null) {
      if (value === null) values.delete(key);
      else values.set(key, value);
      for (const entry of [...listeners]) {
        if (entry.key === key) entry.listener(value);
      }
    },
  };
}

describe('createPreference', () => {
  it('starts at the default and saves what is set, as JSON', () => {
    const { storage, values } = memoryStorage();
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    expect(width.get()).toBe(240);
    expect(width.set(320)).toBe(true);
    expect(width.get()).toBe(320);
    expect(values.get('width')).toBe('320');
  });

  it('reads what is saved, and the same value until the text changes', () => {
    const { storage, values } = memoryStorage();
    values.set('layout', '[30,70]');
    const layout = createPreference<readonly number[] | null>({
      key: 'layout',
      defaultValue: null,
      storage,
    });
    const first = layout.get();
    expect(first).toEqual([30, 70]);
    expect(layout.get()).toBe(first);
    values.set('layout', '[40,60]');
    expect(layout.get()).toEqual([40, 60]);
  });

  it('reads invalid or unreadable text as the default', () => {
    const { storage, values } = memoryStorage();
    const density = createPreference({
      key: 'density',
      defaultValue: 'cozy',
      storage,
      isValid: (value) => value === 'cozy' || value === 'compact',
    });
    values.set('density', '"huge"');
    expect(density.get()).toBe('cozy');
    values.set('density', '{not json');
    expect(density.get()).toBe('cozy');
    values.set('density', '"compact"');
    expect(density.get()).toBe('compact');
  });

  it('refuses values it does not take, and its own value', () => {
    const { storage, values } = memoryStorage();
    const density = createPreference<string>({
      key: 'density',
      defaultValue: 'cozy',
      storage,
      isValid: (value) => value === 'cozy' || value === 'compact',
    });
    expect(density.set('huge')).toBe(false);
    expect(density.set('cozy')).toBe(false);
    expect(values.has('density')).toBe(false);
  });

  it('throws without a key or with a default it refuses', () => {
    expect(() => createPreference({ key: '', defaultValue: 1 })).toThrow();
    expect(() =>
      createPreference({ key: 'a', defaultValue: 1, isValid: () => false }),
    ).toThrow();
  });

  it('takes parse and serialize for plain text', () => {
    const { storage, values } = memoryStorage();
    const tone = createPreference({
      key: 'tone',
      defaultValue: 'default',
      storage,
      parse: (text) => text,
      serialize: (value) => value,
    });
    tone.set('medium');
    expect(values.get('tone')).toBe('medium');
  });

  it('keeps a value the storage refuses for this page', () => {
    const { storage, values, setWritable } = memoryStorage();
    values.set('width', '200');
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    setWritable(false);
    expect(width.set(300)).toBe(true);
    expect(width.get()).toBe(300);
    expect(values.get('width')).toBe('200');
  });

  it('follows the storage once it changes after a refused write', () => {
    const { storage, values, setWritable } = memoryStorage();
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    setWritable(false);
    width.set(300);
    values.set('width', '280');
    expect(width.get()).toBe(280);
  });

  it('lasts in memory without a storage', () => {
    const open = createPreference({ key: 'open', defaultValue: true });
    expect(open.set(false)).toBe(true);
    expect(open.get()).toBe(false);
    expect(open.getServerValue()).toBe(true);
  });

  it('removes the saved value on reset', () => {
    const { storage, values } = memoryStorage();
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    width.set(300);
    const listener = vi.fn();
    width.subscribe(listener);
    width.reset();
    expect(width.get()).toBe(240);
    expect(values.has('width')).toBe(false);
    expect(listener).toHaveBeenCalledExactlyOnceWith(240);
  });

  it('removes invalid saved text on reset, without telling anyone', () => {
    const { storage, values } = memoryStorage();
    values.set('width', 'nope');
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    const listener = vi.fn();
    width.subscribe(listener);
    width.reset();
    expect(values.has('width')).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });

  it('tells subscribers about each change, once', () => {
    const { storage } = memoryStorage();
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    const listener = vi.fn();
    const stop = width.subscribe(listener);
    width.set(300);
    width.set(300);
    expect(listener).toHaveBeenCalledExactlyOnceWith(300);
    stop();
    width.set(320);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('hears the storage change from another tab while subscribed', () => {
    const { storage, outside, listenerCount } = memoryStorage();
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    const listener = vi.fn();
    const stop = width.subscribe(listener);
    expect(listenerCount()).toBe(1);
    outside('width', '360');
    expect(listener).toHaveBeenCalledExactlyOnceWith(360);
    outside('width', null);
    expect(listener).toHaveBeenLastCalledWith(240);
    stop();
    expect(listenerCount()).toBe(0);
  });

  it('listens to the storage once for every subscriber', () => {
    const { storage, listenerCount } = memoryStorage();
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage,
    });
    const listener = vi.fn();
    const stopFirst = width.subscribe(listener);
    const stopSecond = width.subscribe(listener);
    expect(listenerCount()).toBe(1);
    stopFirst();
    expect(listenerCount()).toBe(1);
    stopSecond();
    expect(listenerCount()).toBe(0);
  });

  it('renders the default on the server, or what a cookie keeps', () => {
    const local = memoryStorage();
    local.values.set('width', '300');
    const fromLocal = createPreference({
      key: 'width',
      defaultValue: 240,
      storage: local.storage,
    });
    expect(fromLocal.getServerValue()).toBe(240);

    const cookie = memoryStorage({ isServerReadable: true });
    cookie.values.set('width', '300');
    const fromCookie = createPreference({
      key: 'width',
      defaultValue: 240,
      storage: cookie.storage,
    });
    expect(fromCookie.getServerValue()).toBe(300);
    // The same value every time, as hydration needs.
    cookie.values.set('width', '320');
    expect(fromCookie.getServerValue()).toBe(300);
  });
});

describe('storages on the server', () => {
  it('read nothing and write nothing in local and session storage', () => {
    for (const storage of [createLocalStorage(), createSessionStorage()]) {
      expect(storage.isAvailable?.()).toBe(false);
      expect(storage.get('a')).toBeNull();
      expect(storage.set('a', '1')).toBe(false);
      expect(storage.remove('a')).toBe(false);
      const stop = storage.subscribe?.('a', vi.fn());
      expect(() => stop?.()).not.toThrow();
    }
  });

  it('read cookies from the request header, and write none', () => {
    const storage = createCookieStorage({
      cookie: 'other=1; color-scheme=dark; sidebar%20width=300',
    });
    expect(storage.isServerReadable).toBe(true);
    expect(storage.get('color-scheme')).toBe('dark');
    expect(storage.get('sidebar width')).toBe('300');
    expect(storage.get('missing')).toBeNull();
    expect(storage.set('color-scheme', 'light')).toBe(false);
    expect(storage.isAvailable?.()).toBe(false);
  });

  it('throw on an empty key', () => {
    expect(() => createLocalStorage().get('')).toThrow();
  });
});

describe('readCookie', () => {
  it('finds a cookie by name and decodes it', () => {
    expect(readCookie('a=1; b=%7B%22x%22%3A1%7D', 'b')).toBe('{"x":1}');
    expect(readCookie('ab=1', 'a')).toBeNull();
    expect(readCookie('a=%E0%A4%A', 'a')).toBeNull();
    expect(readCookie(null, 'a')).toBeNull();
  });
});

describe('createColorScheme on the server', () => {
  it('renders the saved choice and leaves the system unknown', () => {
    const scheme = createColorScheme({
      storage: createCookieStorage({ cookie: 'color-scheme=dark' }),
    });
    expect(scheme.getServerValue()).toEqual({
      value: 'dark',
      system: null,
      resolved: 'dark',
    });
    expect(scheme.get()).toEqual(scheme.getServerValue());
  });

  it('resolves system from initialSystem', () => {
    const scheme = createColorScheme({ initialSystem: 'dark' });
    expect(scheme.getServerValue()).toEqual({
      value: 'system',
      system: 'dark',
      resolved: 'dark',
    });
  });

  it('ignores a saved value that is not a scheme', () => {
    const scheme = createColorScheme({
      storage: createCookieStorage({ cookie: 'theme=blue' }),
      key: 'theme',
      defaultValue: 'light',
    });
    expect(scheme.get().value).toBe('light');
  });

  it('applies nothing without a window', () => {
    const scheme = createColorScheme({ attribute: 'data-color-scheme' });
    expect(() => scheme.apply()()).not.toThrow();
  });

  it('writes a script that cannot close its element', () => {
    const scheme = createColorScheme({
      storage: createLocalStorage(),
      key: '</script><script>alert(1)',
      attribute: 'data-color-scheme',
    });
    expect(scheme.script()).not.toContain('</script>');
  });
});

describe('createPointerKind on the server', () => {
  it('knows nothing unless initial says', () => {
    expect(createPointerKind().get()).toEqual({
      pointerType: null,
      canHover: null,
      pointer: null,
      anyPointer: null,
      hover: null,
      anyHover: null,
    });
  });

  it('follows the media fields initial gives', () => {
    const kind = createPointerKind({
      initial: { pointer: 'coarse', hover: 'none' },
    });
    expect(kind.getServerValue()).toMatchObject({
      pointerType: 'touch',
      canHover: false,
    });
    expect(kind.get()).toBe(kind.getServerValue());
  });
});
