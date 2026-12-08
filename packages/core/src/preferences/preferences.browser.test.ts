import { afterEach, describe, expect, it, vi } from 'vitest';
import { commands } from 'vitest/browser';

import { createColorScheme } from './color-scheme';
import { createPointerKind } from './pointer-kind';
import { createPreference } from './preference';
import {
  createCookieStorage,
  createLocalStorage,
  createSessionStorage,
} from './storage';

const root = document.documentElement;

/**
 * Emulates `prefers-color-scheme`, from the commands `@uniaria/testing`
 * registers.
 */
async function emulateMedia(features: {
  colorScheme: 'light' | 'dark' | null;
}): Promise<void> {
  await (
    commands as unknown as {
      uniEmulateMedia(media: typeof features): Promise<void>;
    }
  ).uniEmulateMedia(features);
  // Firefox and WebKit answer `matchMedia()` with it from the next frames.
  for (let frame = 0; frame < 2; frame++) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

function clearCookies() {
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]?.trim();
    if (name) document.cookie = `${name}=; path=/; max-age=0`;
  }
}

/** A same-origin frame, whose storage writes reach the page as another tab's do. */
function otherWindow(): Window {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  return frame.contentWindow!;
}

afterEach(async () => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  clearCookies();
  document.body.replaceChildren();
  root.removeAttribute('data-test-scheme');
  root.classList.remove('light', 'dark');
  root.style.colorScheme = '';
  await emulateMedia({ colorScheme: null });
});

describe('local and session storage', () => {
  it('save, read and remove text', () => {
    for (const storage of [createLocalStorage(), createSessionStorage()]) {
      expect(storage.isAvailable?.()).toBe(true);
      expect(storage.set('width', '300')).toBe(true);
      expect(storage.get('width')).toBe('300');
      expect(storage.remove('width')).toBe(true);
      expect(storage.get('width')).toBeNull();
    }
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it('tell the page’s other storages of the kind and key about a write', () => {
    const listener = vi.fn();
    const stop = createLocalStorage().subscribe!('width', listener);
    createLocalStorage().set('width', '300');
    createLocalStorage().set('height', '100');
    createSessionStorage().set('width', '200');
    expect(listener).toHaveBeenCalledExactlyOnceWith('300');
    stop();
    createLocalStorage().set('width', '320');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('hear a write from another window', async () => {
    const listener = vi.fn();
    createLocalStorage().subscribe!('width', listener);
    const other = otherWindow();
    other.localStorage.setItem('width', '360');
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith('360'));
    other.localStorage.clear();
    await vi.waitFor(() => expect(listener).toHaveBeenLastCalledWith(null));
  });

  it('report a full or blocked storage instead of throwing', () => {
    const storage = createLocalStorage();
    storage.set('width', '300');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    expect(storage.set('width', '320')).toBe(false);
    expect(storage.get('width')).toBe('300');
  });
});

describe('cookie storage', () => {
  it('saves, reads and removes a cookie per key', () => {
    const storage = createCookieStorage();
    expect(storage.isAvailable?.()).toBe(true);
    expect(storage.set('sidebar width', '{"px":300}')).toBe(true);
    expect(document.cookie).toContain('sidebar%20width=%7B%22px%22%3A300%7D');
    expect(storage.get('sidebar width')).toBe('{"px":300}');
    expect(storage.remove('sidebar width')).toBe(true);
    expect(storage.get('sidebar width')).toBeNull();
  });

  it('reads the page’s cookies, not the header it was given', () => {
    document.cookie = 'theme=dark; path=/';
    const storage = createCookieStorage({ cookie: 'theme=light' });
    expect(storage.get('theme')).toBe('dark');
  });

  it('reports a cookie the browser drops', () => {
    const storage = createCookieStorage();
    expect(storage.set('big', 'x'.repeat(5000))).toBe(false);
    expect(storage.get('big')).toBeNull();
  });

  it('tells the page’s other cookie storages about a write', () => {
    const listener = vi.fn();
    createCookieStorage().subscribe!('theme', listener);
    createCookieStorage().set('theme', 'dark');
    expect(listener).toHaveBeenCalledWith('dark');
  });
});

describe('createPreference in the browser', () => {
  it('keeps two preferences with one key and storage in step', () => {
    const options = {
      key: 'width',
      defaultValue: 240,
      storage: createLocalStorage(),
    };
    const first = createPreference(options);
    const second = createPreference(options);
    const listener = vi.fn();
    second.subscribe(listener);
    first.set(300);
    expect(listener).toHaveBeenCalledExactlyOnceWith(300);
    expect(second.get()).toBe(300);
  });

  it('follows another tab while subscribed', async () => {
    const layout = createPreference<readonly number[] | null>({
      key: 'layout',
      defaultValue: null,
      storage: createLocalStorage(),
      isValid: (value) =>
        value === null ||
        (Array.isArray(value) && value.every((n) => typeof n === 'number')),
    });
    const listener = vi.fn();
    layout.subscribe(listener);
    otherWindow().localStorage.setItem('layout', '[25,75]');
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith([25, 75]));
  });

  it('starts from the saved value before anything subscribes', () => {
    localStorage.setItem('width', '300');
    const width = createPreference({
      key: 'width',
      defaultValue: 240,
      storage: createLocalStorage(),
    });
    expect(width.get()).toBe(300);
    expect(width.getServerValue()).toBe(240);
  });
});

describe('createColorScheme in the browser', () => {
  const options = {
    attribute: 'data-test-scheme',
    classNames: { light: 'light', dark: 'dark' },
    shouldSetColorScheme: true,
  } as const;

  const shown = () => ({
    attribute: root.getAttribute('data-test-scheme'),
    isLight: root.classList.contains('light'),
    isDark: root.classList.contains('dark'),
    colorScheme: root.style.colorScheme,
  });

  it('follows the browser’s preference while the choice is system', async () => {
    await emulateMedia({ colorScheme: 'dark' });
    const scheme = createColorScheme();
    expect(scheme.get()).toEqual({
      value: 'system',
      system: 'dark',
      resolved: 'dark',
    });
    const listener = vi.fn();
    scheme.subscribe(listener);
    await emulateMedia({ colorScheme: 'light' });
    await vi.waitFor(() =>
      expect(listener).toHaveBeenLastCalledWith({
        value: 'system',
        system: 'light',
        resolved: 'light',
      }),
    );
  });

  it('keeps a chosen scheme when the browser’s changes', async () => {
    await emulateMedia({ colorScheme: 'light' });
    const scheme = createColorScheme();
    scheme.set('dark');
    await emulateMedia({ colorScheme: 'dark' });
    await emulateMedia({ colorScheme: 'light' });
    expect(scheme.get().resolved).toBe('dark');
  });

  it('applies the scheme that shows to <html>, and follows changes', async () => {
    await emulateMedia({ colorScheme: 'dark' });
    const scheme = createColorScheme(options);
    const stop = scheme.apply();
    expect(shown()).toEqual({
      attribute: 'dark',
      isLight: false,
      isDark: true,
      colorScheme: 'dark',
    });
    scheme.set('light');
    expect(shown()).toEqual({
      attribute: 'light',
      isLight: true,
      isDark: false,
      colorScheme: 'light',
    });
    scheme.set('system');
    expect(shown().attribute).toBe('dark');
    stop();
    scheme.set('light');
    expect(shown().attribute).toBe('dark');
  });

  it('saves the choice as plain text', () => {
    const scheme = createColorScheme({ storage: createLocalStorage() });
    scheme.set('dark');
    expect(localStorage.getItem('color-scheme')).toBe('dark');
    const cookie = createColorScheme({ storage: createCookieStorage() });
    cookie.set('light');
    expect(document.cookie).toContain('color-scheme=light');
  });

  it('follows a choice made in another tab', async () => {
    const scheme = createColorScheme({
      ...options,
      storage: createLocalStorage(),
    });
    scheme.apply();
    otherWindow().localStorage.setItem('color-scheme', 'dark');
    await vi.waitFor(() => expect(shown().attribute).toBe('dark'));
  });

  describe('script()', () => {
    const run = (code: string) => {
      const script = document.createElement('script');
      script.textContent = code;
      document.head.append(script);
      script.remove();
    };

    it.each([
      ['local', () => createLocalStorage()],
      ['session', () => createSessionStorage()],
      ['cookie', () => createCookieStorage()],
    ] as const)(
      'applies what %s storage keeps, as apply() does',
      async (_kind, storage) => {
        await emulateMedia({ colorScheme: 'light' });
        const scheme = createColorScheme({ ...options, storage: storage() });
        scheme.set('dark');
        run(scheme.script());
        const fromScript = shown();
        expect(fromScript).toEqual({
          attribute: 'dark',
          isLight: false,
          isDark: true,
          colorScheme: 'dark',
        });
        root.removeAttribute('data-test-scheme');
        root.classList.remove('dark');
        root.style.colorScheme = '';
        scheme.apply()();
        expect(shown()).toEqual(fromScript);
      },
    );

    it('resolves system, and the default for what isn’t a scheme', async () => {
      await emulateMedia({ colorScheme: 'dark' });
      localStorage.setItem('color-scheme', 'blue');
      const scheme = createColorScheme({
        ...options,
        storage: createLocalStorage(),
      });
      run(scheme.script());
      expect(shown().attribute).toBe('dark');
      const light = createColorScheme({
        ...options,
        storage: createLocalStorage(),
        defaultValue: 'light',
      });
      run(light.script());
      expect(shown().attribute).toBe('light');
    });

    it('survives blocked storage', async () => {
      await emulateMedia({ colorScheme: 'dark' });
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new DOMException('Blocked', 'SecurityError');
      });
      const scheme = createColorScheme({
        ...options,
        storage: createLocalStorage(),
      });
      run(scheme.script());
      expect(shown().attribute).toBe('dark');
    });
  });
});

describe('createPointerKind in the browser', () => {
  const press = (pointerType: string) =>
    document.body.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType, bubbles: true }),
    );

  it('reads the media features', () => {
    const state = createPointerKind().get();
    const precision = (prefix: string) =>
      matchMedia(`(${prefix}: fine)`).matches
        ? 'fine'
        : matchMedia(`(${prefix}: coarse)`).matches
          ? 'coarse'
          : 'none';
    expect(state).toMatchObject({
      pointer: precision('pointer'),
      anyPointer: precision('any-pointer'),
      hover: matchMedia('(hover: hover)').matches ? 'hover' : 'none',
      anyHover: matchMedia('(any-hover: hover)').matches ? 'hover' : 'none',
    });
  });

  it('follows the pointer people press with', () => {
    const kind = createPointerKind();
    const listener = vi.fn();
    const stop = kind.subscribe(listener);
    press('touch');
    expect(kind.get()).toMatchObject({
      pointerType: 'touch',
      canHover: false,
    });
    expect(listener).toHaveBeenCalledTimes(1);
    press('touch');
    expect(listener).toHaveBeenCalledTimes(1);
    press('mouse');
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ pointerType: 'mouse', canHover: true }),
    );
    stop();
    press('touch');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('returns the same state until something changes', () => {
    const kind = createPointerKind();
    expect(kind.get()).toBe(kind.get());
  });
});
