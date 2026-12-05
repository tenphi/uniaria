import { describe, expect, it } from 'vitest';

import { ariaKeyshortcuts, formatShortcut, matchesShortcut } from './shortcuts';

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
    >
  > = {},
): KeyboardEvent {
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
    ...init,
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

  it('shows short names elsewhere, in the shortcut’s order', () => {
    expect(formatShortcut('shift+mod+n', OTHER)).toBe('⁦Shift+Ctrl+N⁩');
    expect(formatShortcut('mod+delete', OTHER)).toBe('⁦Ctrl+Del⁩');
  });

  it('shows the first of several, and nothing for none', () => {
    expect(formatShortcut('mod+shift+z mod+y', OTHER)).toBe('⁦Ctrl+Shift+Z⁩');
    expect(formatShortcut(' ', OTHER)).toBe('');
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
