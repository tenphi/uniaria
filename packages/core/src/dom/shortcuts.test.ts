import { describe, expect, it, vi } from 'vitest';

import {
  ariaKeyshortcuts,
  formatShortcut,
  isTextEntry,
  matchesShortcut,
  shortcutLabel,
} from './shortcuts';

const APPLE = { isApple: true };
const OTHER = { isApple: false };

/** A key press as `matchesShortcut()` reads it. */
function press(
  key: string,
  init: Partial<
    Pick<
      KeyboardEvent,
      | 'code'
      | 'metaKey'
      | 'ctrlKey'
      | 'altKey'
      | 'shiftKey'
      | 'repeat'
      | 'isComposing'
      | 'keyCode'
    > & { altGraph: boolean }
  > = {},
): KeyboardEvent {
  const { altGraph = false, ...rest } = init;
  return {
    key,
    code: '',
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    isComposing: false,
    keyCode: 0,
    view: null,
    getModifierState: (key: string) => key === 'AltGraph' && altGraph,
    ...rest,
  } as KeyboardEvent;
}

describe('ariaKeyshortcuts', () => {
  it('names mod for the platform and every key as the attribute does', () => {
    expect(ariaKeyshortcuts('mod+shift+n', APPLE)).toBe('Meta+Shift+N');
    expect(ariaKeyshortcuts('mod+shift+n', OTHER)).toBe('Control+Shift+N');
    expect(ariaKeyshortcuts('alt+up', OTHER)).toBe('Alt+ArrowUp');
    expect(ariaKeyshortcuts('ctrl+esc', OTHER)).toBe('Control+Escape');
    expect(ariaKeyshortcuts('?', OTHER)).toBe('?');
    expect(ariaKeyshortcuts('f2', OTHER)).toBe('F2');
  });

  it('keeps several shortcuts apart by a space', () => {
    expect(ariaKeyshortcuts('mod+shift+z  mod+y', APPLE)).toBe(
      'Meta+Shift+Z Meta+Y',
    );
  });

  it('assumes another platform where there is no page', () => {
    expect(ariaKeyshortcuts('mod+s')).toBe('Control+S');
  });
});

describe('formatShortcut', () => {
  it('shows Apple’s symbols, modifiers in Apple’s order', () => {
    expect(formatShortcut('shift+mod+n', APPLE)).toBe('⁦⇧⌘N⁩');
    expect(formatShortcut('mod+alt+ctrl+backspace', APPLE)).toBe('⁦⌃⌥⌘⌫⁩');
  });

  it('shows short names elsewhere, modifiers in Microsoft’s order', () => {
    expect(formatShortcut('shift+mod+n', OTHER)).toBe('⁦Ctrl+Shift+N⁩');
    expect(formatShortcut('mod+delete', OTHER)).toBe('⁦Ctrl+Del⁩');
    expect(formatShortcut('shift+alt+meta+ctrl+k', OTHER)).toBe(
      '⁦Win+Ctrl+Alt+Shift+K⁩',
    );
  });

  it('shows the first of several, and nothing for none', () => {
    expect(formatShortcut('mod+shift+z mod+y', OTHER)).toBe('⁦Ctrl+Shift+Z⁩');
    expect(formatShortcut(' ', OTHER)).toBe('');
  });

  it('shows every one, joined by a word, when asked', () => {
    expect(
      formatShortcut('mod+shift+z mod+y', { ...APPLE, shouldShowAll: true }),
    ).toBe('⁦⇧⌘Z⁩ or ⁦⌘Y⁩');
    expect(
      formatShortcut('mod+shift+z mod+y', {
        ...OTHER,
        shouldShowAll: true,
        or: 'oder',
      }),
    ).toBe('⁦Ctrl+Shift+Z⁩ oder ⁦Ctrl+Y⁩');
  });
});

describe('matchesShortcut', () => {
  it('matches mod as Command on Apple platforms and Control elsewhere', () => {
    expect(matchesShortcut(press('s', { metaKey: true }), 'mod+s', APPLE)).toBe(
      true,
    );
    expect(matchesShortcut(press('s', { ctrlKey: true }), 'mod+s', APPLE)).toBe(
      false,
    );
    expect(matchesShortcut(press('s', { ctrlKey: true }), 'mod+s', OTHER)).toBe(
      true,
    );
  });

  it('ignores a key an IME composition owns', () => {
    const composing = press('n', { ctrlKey: true, isComposing: true });
    expect(matchesShortcut(composing, 'mod+n', OTHER)).toBe(false);
    // What Chromium and WebKit report for the keydown that starts one.
    const process = press('n', { ctrlKey: true, keyCode: 229 });
    expect(matchesShortcut(process, 'mod+n', OTHER)).toBe(false);
  });

  it('matches a held key once, unless asked to repeat', () => {
    const held = press('ArrowUp', { altKey: true, repeat: true });
    expect(matchesShortcut(held, 'alt+up', OTHER)).toBe(false);
    expect(
      matchesShortcut(held, 'alt+up', { ...OTHER, allowsRepeat: true }),
    ).toBe(true);
    expect(matchesShortcut(press('ArrowUp', { altKey: true }), 'alt+up')).toBe(
      true,
    );
  });

  it('needs exactly the shortcut’s modifiers', () => {
    const shifted = press('S', { ctrlKey: true, shiftKey: true });
    expect(matchesShortcut(shifted, 'mod+s', OTHER)).toBe(false);
    expect(matchesShortcut(shifted, 'mod+shift+s', OTHER)).toBe(true);
    expect(matchesShortcut(press('s'), 'mod+s', OTHER)).toBe(false);
  });

  it('matches a letter by its physical key when the layout types another', () => {
    // Option+N on a Mac types a tilde; a Cyrillic layout types "т" on N.
    const option = press('˜', { code: 'KeyN', altKey: true });
    expect(matchesShortcut(option, 'alt+n', APPLE)).toBe(true);
    const cyrillic = press('т', { code: 'KeyN', ctrlKey: true });
    expect(matchesShortcut(cyrillic, 'mod+n', OTHER)).toBe(true);
    expect(
      matchesShortcut(
        press('2', { code: 'Digit2', ctrlKey: true }),
        'mod+2',
        OTHER,
      ),
    ).toBe(true);
  });

  it('never takes what AltGr types for a shortcut with Ctrl and Alt', () => {
    // On Windows, AltGr reports Control and Alt: German AltGr+E types "€".
    const euro = press('€', {
      code: 'KeyE',
      ctrlKey: true,
      altKey: true,
      altGraph: true,
    });
    expect(matchesShortcut(euro, 'ctrl+alt+e', OTHER)).toBe(false);
    expect(
      matchesShortcut(euro, 'ctrl+alt+e', {
        ...OTHER,
        allowsInTextField: 'modifier',
      }),
    ).toBe(false);
    // Ctrl and Alt without AltGr still match by the physical key.
    const held = press('€', { code: 'KeyE', ctrlKey: true, altKey: true });
    expect(matchesShortcut(held, 'ctrl+alt+e', OTHER)).toBe(true);
    // AltGr can't type the letter itself, which still matches.
    const letter = press('e', {
      code: 'KeyE',
      ctrlKey: true,
      altKey: true,
      altGraph: true,
    });
    expect(matchesShortcut(letter, 'ctrl+alt+e', OTHER)).toBe(true);
  });

  it('never takes another Latin letter for the key under it', () => {
    // On AZERTY, the key where QWERTY has A types "q".
    const azerty = press('q', { code: 'KeyA', ctrlKey: true });
    expect(matchesShortcut(azerty, 'mod+a', OTHER)).toBe(false);
    expect(matchesShortcut(azerty, 'mod+q', OTHER)).toBe(true);
  });

  it('matches a symbol whether or not the layout needs Shift for it', () => {
    expect(matchesShortcut(press('?', { shiftKey: true }), '?', OTHER)).toBe(
      true,
    );
    expect(matchesShortcut(press('?'), '?', OTHER)).toBe(true);
  });

  it('matches named keys, Space among them', () => {
    expect(matchesShortcut(press(' '), 'space', OTHER)).toBe(true);
    expect(matchesShortcut(press('Escape'), 'esc', OTHER)).toBe(true);
    expect(
      matchesShortcut(press('ArrowUp', { altKey: true }), 'alt+up', OTHER),
    ).toBe(true);
  });

  it('matches any of several shortcuts', () => {
    const redo = 'mod+shift+z mod+y';
    expect(matchesShortcut(press('y', { metaKey: true }), redo, APPLE)).toBe(
      true,
    );
    expect(
      matchesShortcut(
        press('z', { metaKey: true, shiftKey: true }),
        redo,
        APPLE,
      ),
    ).toBe(true);
    expect(matchesShortcut(press('z', { metaKey: true }), redo, APPLE)).toBe(
      false,
    );
  });

  it('ignores a keydown without a key, as Chromium’s autofill sends', () => {
    const autofill = {
      ...press('a'),
      key: undefined,
    } as unknown as KeyboardEvent;
    expect(matchesShortcut(autofill, 'a', OTHER)).toBe(false);
  });
});

describe('shortcutLabel', () => {
  it('names the keys in the order shown, for the platform', () => {
    expect(shortcutLabel('mod+shift+z', APPLE)).toBe('Shift Command Z');
    expect(shortcutLabel('mod+shift+z', OTHER)).toBe('Control Shift Z');
    expect(shortcutLabel('alt+enter', APPLE)).toBe('Option Return');
    expect(shortcutLabel('alt+enter', OTHER)).toBe('Alt Enter');
    expect(shortcutLabel('meta+up', OTHER)).toBe('Windows Up Arrow');
    expect(shortcutLabel('?', OTHER)).toBe('?');
  });

  it('takes names in the page’s language, and every shortcut when asked', () => {
    expect(
      shortcutLabel('mod+shift+z mod+y', {
        ...OTHER,
        shouldShowAll: true,
        or: 'oder',
        names: { control: 'Steuerung', shift: 'Umschalt' },
      }),
    ).toBe('Steuerung Umschalt Z oder Steuerung Y');
  });
});

describe('the Plus key', () => {
  it('is written plus, as aria-keyshortcuts names it', () => {
    expect(ariaKeyshortcuts('mod+plus', OTHER)).toBe('Control+Plus');
    expect(formatShortcut('mod+plus', APPLE)).toBe('⁦⌘+⁩');
    expect(formatShortcut('mod+plus', OTHER)).toBe('⁦Ctrl+Plus⁩');
    expect(shortcutLabel('mod+plus', APPLE)).toBe('Command Plus');
  });

  it('matches with or without the Shift the layout needs', () => {
    const options = OTHER;
    const plus = (init = {}) => press('+', { ctrlKey: true, ...init });
    expect(matchesShortcut(plus({ shiftKey: true }), 'mod+plus', options)).toBe(
      true,
    );
    // The numeric keypad's.
    expect(matchesShortcut(plus(), 'mod+plus', options)).toBe(true);
    expect(
      matchesShortcut(press('=', { ctrlKey: true }), 'mod+plus', options),
    ).toBe(false);
  });
});

describe('a shortcut with no key', () => {
  it('matches nothing and warns once', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const event = press('Shift', { ctrlKey: true, shiftKey: true });
      expect(matchesShortcut(event, 'mod+shift', OTHER)).toBe(false);
      expect(matchesShortcut(event, 'mod+shift', OTHER)).toBe(false);
      expect(formatShortcut('mod+shift', OTHER)).toBe('');
      expect(ariaKeyshortcuts('mod+shift mod+a', OTHER)).toBe('Control+A');
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy.mock.calls[0]![0]).toContain('"mod+shift" has no key');
      formatShortcut('mod++', OTHER);
      expect(spy.mock.calls[1]![0]).toContain('Write the Plus key as "plus"');
    } finally {
      spy.mockRestore();
    }
  });
});

describe('shortcuts in text fields', () => {
  const field = (tagName: string, extra: Record<string, unknown> = {}) =>
    ({ tagName, type: 'text', isContentEditable: false, ...extra }) as never;
  const typed = (key: string, target: unknown, init = {}) =>
    ({
      ...press(key, init),
      target,
      composedPath: () => [target],
    }) as KeyboardEvent;

  it('tells a text field from other targets', () => {
    expect(isTextEntry(field('INPUT'))).toBe(true);
    expect(isTextEntry(field('INPUT', { type: 'search' }))).toBe(true);
    expect(isTextEntry(field('INPUT', { type: 'checkbox' }))).toBe(false);
    expect(isTextEntry(field('TEXTAREA'))).toBe(true);
    expect(isTextEntry(field('SELECT'))).toBe(true);
    expect(isTextEntry(field('DIV', { isContentEditable: true }))).toBe(true);
    expect(isTextEntry(field('DIV'))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });

  it('matches only shortcuts with Command, Control or Alt while typing', () => {
    const input = field('INPUT');
    const modifier = { ...OTHER, allowsInTextField: 'modifier' as const };
    expect(matchesShortcut(typed('k', input), 'k', OTHER)).toBe(true);
    expect(matchesShortcut(typed('k', input), 'k', modifier)).toBe(false);
    expect(matchesShortcut(typed('?', input), '? mod+k', modifier)).toBe(false);
    expect(
      matchesShortcut(
        typed('k', input, { ctrlKey: true }),
        '? mod+k',
        modifier,
      ),
    ).toBe(true);
    expect(
      matchesShortcut(typed('k', input, { ctrlKey: true }), 'mod+k', {
        ...OTHER,
        allowsInTextField: false,
      }),
    ).toBe(false);
    // Outside a text field, any shortcut.
    expect(matchesShortcut(typed('k', field('BUTTON')), 'k', modifier)).toBe(
      true,
    );
  });
});
