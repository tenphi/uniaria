/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/platform/platform.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Keyboard shortcuts written once, like `"mod+s"` (#117): whether a key
 * press matches one, how to show it next to an item ("⌘S" on Apple
 * platforms, "Ctrl+S" elsewhere), how a screen reader says it ("Command
 * S") and its `aria-keyshortcuts` value.
 *
 * - `mod` is Command on Apple platforms and Control elsewhere. Several
 *   shortcuts for one action go in one string, apart by a space
 *   (`"mod+shift+z mod+y"`).
 * - A press matches by `event.key`, except a letter or digit whose layout
 *   types another character (Option+N on a Mac types "˜", a Cyrillic
 *   layout its own letters): then by the physical key, `event.code`. A
 *   character typed with AltGr isn't matched by its key off Apple
 *   platforms, since Windows reports AltGr as Control and Alt, so a
 *   German "€" (AltGr+E) never fires `"ctrl+alt+e"`, where UI SDK's does. A
 *   symbol matches whether or not the layout needs Shift to type it
 *   (`"?"` is Shift+/ in US English).
 * - A key an IME composition owns never matches, and neither does a key
 *   held down and repeating unless `allowsRepeat` says so, as React Aria's
 *   `useKeyboard` and UI SDK's shortcuts ignore both.
 * - Modifiers show in each platform's order, whatever order the shortcut
 *   has: Apple's ⌃⌥⇧⌘, and Microsoft's Win, Ctrl, Alt, Shift (Cube UI
 *   Kit's `HotKeys`). The spoken label follows the same order, with each
 *   key's name, translatable, so the glyphs can be hidden from screen
 *   readers, which would read "⌘" as "place of interest sign".
 * - The Plus key is `plus`, as `aria-keyshortcuts` names it. A shortcut
 *   with no key (`"mod+shift"`, `"mod++"`) warns in development and matches
 *   nothing.
 * - `allowsInTextField: 'modifier'` keeps a document-level shortcut from
 *   firing while the user types: in a text field only shortcuts with
 *   Command, Control or Alt match (UI SDK's `allowInInput`).
 * - Parsing and formatting read no DOM, so they run on the server; there
 *   the platform isn't known, so pass `isApple` where the text must match
 *   what the client renders.
 */

import { warn } from './dev';
import { isComposing } from './events';
import { isApple } from './platform';

export interface ShortcutOptions {
  /**
   * Whether `mod` is Command and the text uses Apple's symbols. By default,
   * from the event's window, else the page's; `false` on the server.
   */
  isApple?: boolean;
  /**
   * `matchesShortcut` matches a key held down and repeating, such as an
   * arrow that keeps moving something. By default only the first press
   * matches.
   */
  allowsRepeat?: boolean;
  /**
   * Whether `matchesShortcut` matches a key typed into a text field (a text
   * input, a textarea, a select or editable content): `true` by default,
   * `'modifier'` only for a shortcut with Command, Control or Alt, as a
   * document-level shortcut wants, `false` never.
   */
  allowsInTextField?: boolean | 'modifier';
}

/** A key's spoken name, for translating them (Cube UI Kit's names). */
export type ShortcutKeyName =
  | 'command'
  | 'control'
  | 'option'
  | 'shift'
  | 'windows'
  | 'alt'
  | 'return'
  | 'enter'
  | 'escape'
  | 'space'
  | 'tab'
  | 'backspace'
  | 'delete'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'home'
  | 'end'
  | 'pageUp'
  | 'pageDown'
  | 'plus';

export interface ShortcutTextOptions extends ShortcutOptions {
  /**
   * Every shortcut of several, joined by `or`; by default only the first,
   * as a menu shows one.
   */
  shouldShowAll?: boolean;
  /** The word between shortcuts with `shouldShowAll`: `"or"` by default. */
  or?: string;
}

export interface ShortcutLabelOptions extends ShortcutTextOptions {
  /** Key names in the page's language, in place of the English ones. */
  names?: Partial<Record<ShortcutKeyName, string>>;
}

/** The `aria-keyshortcuts` name of each key name a shortcut may use. */
const KEY_NAMES: Record<string, string> = {
  alt: 'Alt',
  option: 'Alt',
  opt: 'Alt',
  shift: 'Shift',
  ctrl: 'Control',
  control: 'Control',
  cmd: 'Meta',
  command: 'Meta',
  meta: 'Meta',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  enter: 'Enter',
  return: 'Enter',
  escape: 'Escape',
  esc: 'Escape',
  tab: 'Tab',
  space: 'Space',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  plus: 'Plus',
  win: 'Meta',
  windows: 'Meta',
};

const MODIFIERS = new Set(['Meta', 'Control', 'Alt', 'Shift']);

/** Apple's symbols for keys, as its menus show them. */
const APPLE_SYMBOLS: Record<string, string> = {
  Meta: '⌘',
  Control: '⌃',
  Alt: '⌥',
  Shift: '⇧',
  Backspace: '⌫',
  Delete: '⌦',
  Enter: '↩',
  Escape: '⎋',
  Tab: '⇥',
  Space: '␣',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  PageUp: '⇞',
  PageDown: '⇟',
  Home: '↖',
  End: '↘',
  Plus: '+',
};

/**
 * Apple writes modifiers as ⌃⌥⇧⌘, and Microsoft as Win, Ctrl, Alt, Shift,
 * whatever order the shortcut has.
 */
const APPLE_MODIFIERS = ['Control', 'Alt', 'Shift', 'Meta'];
const OTHER_MODIFIERS = ['Meta', 'Control', 'Alt', 'Shift'];

/** Shorter names elsewhere: "Ctrl+Del", not "Control+Delete". */
const SHORT_NAMES: Record<string, string> = {
  Meta: 'Win',
  Control: 'Ctrl',
  Delete: 'Del',
  Escape: 'Esc',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
};

/** Each key's spoken name, by its `aria-keyshortcuts` name. */
const SPOKEN: Record<string, [apple: ShortcutKeyName, other: ShortcutKeyName]> =
  {
    Meta: ['command', 'windows'],
    Control: ['control', 'control'],
    Alt: ['option', 'alt'],
    Shift: ['shift', 'shift'],
    Enter: ['return', 'enter'],
    Escape: ['escape', 'escape'],
    Space: ['space', 'space'],
    Tab: ['tab', 'tab'],
    Backspace: ['backspace', 'backspace'],
    Delete: ['delete', 'delete'],
    ArrowUp: ['up', 'up'],
    ArrowDown: ['down', 'down'],
    ArrowLeft: ['left', 'left'],
    ArrowRight: ['right', 'right'],
    Home: ['home', 'home'],
    End: ['end', 'end'],
    PageUp: ['pageUp', 'pageUp'],
    PageDown: ['pageDown', 'pageDown'],
    Plus: ['plus', 'plus'],
  };

/** The English spoken names. */
const ENGLISH: Record<ShortcutKeyName, string> = {
  command: 'Command',
  control: 'Control',
  option: 'Option',
  shift: 'Shift',
  windows: 'Windows',
  alt: 'Alt',
  return: 'Return',
  enter: 'Enter',
  escape: 'Escape',
  space: 'Space',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  up: 'Up Arrow',
  down: 'Down Arrow',
  left: 'Left Arrow',
  right: 'Right Arrow',
  home: 'Home',
  end: 'End',
  pageUp: 'Page Up',
  pageDown: 'Page Down',
  plus: 'Plus',
};

/** Each shortcut of several for one action. */
function eachShortcut(shortcut: string): string[] {
  return shortcut.split(/\s+/).filter(Boolean);
}

/** Shortcuts already warned about, so each warns once. */
const warned = new Set<string>();

/**
 * One shortcut's keys by their `aria-keyshortcuts` names, or `null` for
 * one with no key.
 */
function keysOf(shortcut: string, isOnApple: boolean): string[] | null {
  const tokens = shortcut.split('+');
  const keys = tokens.map((key) => {
    const lower = key.toLowerCase();
    if (lower === 'mod') return isOnApple ? 'Meta' : 'Control';
    const named = KEY_NAMES[lower];
    if (named) return named;
    return key.length > 1
      ? key[0]!.toUpperCase() + key.slice(1)
      : key.toUpperCase();
  });
  const last = keys.at(-1)!;
  if (!keys.includes('') && !MODIFIERS.has(last)) return keys;
  if (!warned.has(shortcut)) {
    warned.add(shortcut);
    warn(
      `The shortcut "${shortcut}" has no key, so it matches nothing.` +
        (keys.includes('') ? ' Write the Plus key as "plus".' : ''),
    );
  }
  return null;
}

/** One shortcut's keys in the order the platform writes them. */
function displayOrder(keys: readonly string[], isOnApple: boolean): string[] {
  const order = isOnApple ? APPLE_MODIFIERS : OTHER_MODIFIERS;
  const rank = (key: string) => {
    const index = order.indexOf(key);
    return index === -1 ? order.length : index;
  };
  return [...keys].sort((a, b) => rank(a) - rank(b));
}

/** The shortcuts to show or say: the first, or every one. */
function shownShortcuts(
  shortcut: string,
  isOnApple: boolean,
  options: ShortcutTextOptions,
): string[][] {
  const all = eachShortcut(shortcut)
    .map((each) => keysOf(each, isOnApple))
    .filter((keys) => keys !== null);
  const shown = options.shouldShowAll ? all : all.slice(0, 1);
  return shown.map((keys) => displayOrder(keys, isOnApple));
}

/** The page's platform, where there is a page. */
function pagePlatform(view?: Window | null): boolean {
  const page = view ?? (typeof window === 'undefined' ? undefined : window);
  return page ? isApple(page) : false;
}

/**
 * The shortcut as `aria-keyshortcuts` takes it: `"mod+shift+n"` is
 * `"Meta+Shift+N"` on Apple platforms and `"Control+Shift+N"` elsewhere.
 * Several shortcuts stay apart by a space.
 */
export function ariaKeyshortcuts(
  shortcut: string,
  options: ShortcutOptions = {},
): string {
  const isOnApple = options.isApple ?? pagePlatform();
  return eachShortcut(shortcut)
    .map((each) => keysOf(each, isOnApple)?.join('+'))
    .filter((each) => each !== undefined)
    .join(' ');
}

/**
 * The shortcut to show next to an item: "⌘N" on Apple platforms, "Ctrl+N"
 * elsewhere. Of several shortcuts, the first, or every one, joined by
 * "or", with `shouldShowAll`. Each sits in a left-to-right isolate, so a
 * right-to-left layout never shows "N⌘".
 */
export function formatShortcut(
  shortcut: string,
  options: ShortcutTextOptions = {},
): string {
  const isOnApple = options.isApple ?? pagePlatform();
  return shownShortcuts(shortcut, isOnApple, options)
    .map((keys) => {
      const text = isOnApple
        ? keys.map((key) => APPLE_SYMBOLS[key] ?? key).join('')
        : keys.map((key) => SHORT_NAMES[key] ?? key).join('+');
      return `⁦${text}⁩`;
    })
    .join(` ${options.or ?? 'or'} `);
}

/**
 * What a screen reader should say for the shortcut `formatShortcut()`
 * shows: its keys' names in the order shown, "Shift Command Z" on Apple
 * platforms and "Control Shift Z" elsewhere. Put it in a visually hidden
 * element beside the shortcut, whose glyphs get `aria-hidden="true"`.
 */
export function shortcutLabel(
  shortcut: string,
  options: ShortcutLabelOptions = {},
): string {
  const isOnApple = options.isApple ?? pagePlatform();
  const nameOf = (key: string) => {
    const spoken = SPOKEN[key];
    if (!spoken) return key;
    const name = spoken[isOnApple ? 0 : 1];
    return options.names?.[name] ?? ENGLISH[name];
  };
  return shownShortcuts(shortcut, isOnApple, options)
    .map((keys) => keys.map(nameOf).join(' '))
    .join(` ${options.or ?? 'or'} `);
}

/**
 * Whether a key press aimed at `target` types text: a text input, a
 * textarea, a select or editable content. Read it from
 * `event.composedPath()[0]`, which reaches into shadow roots.
 */
export function isTextEntry(target: EventTarget | null | undefined): boolean {
  const element = target as HTMLElement | null | undefined;
  if (!element || typeof element.tagName !== 'string') return false;
  if (element.isContentEditable) return true;
  const tag = element.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return false;
  return !/^(button|checkbox|radio|submit|reset|range|color|file|image)$/.test(
    (element as HTMLInputElement).type,
  );
}

/** Whether the pressed key is `key`, an `aria-keyshortcuts` name. */
function isKey(event: KeyboardEvent, key: string, isOnApple: boolean): boolean {
  const typed = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'Space') return typed === ' ';
  if (key === 'Plus') return typed === '+';
  if (!/^[A-Z0-9]$/.test(key)) return typed.toLowerCase() === key.toLowerCase();
  if (typed === key.toLowerCase()) return true;
  // A Latin letter or digit that isn't this key is another key here.
  if (/^[a-z0-9]$/.test(typed)) return false;
  // AltGr types a character, and on Windows reports Control and Alt too:
  // German AltGr+E is "€", not Ctrl+Alt+E. Option on a Mac is Alt, whose
  // characters do match by the physical key.
  if (!isOnApple && event.getModifierState?.('AltGraph')) return false;
  return event.code === (/\d/.test(key) ? `Digit${key}` : `Key${key}`);
}

/** Whether `event` presses one shortcut, with exactly its modifiers. */
function isPressed(
  event: KeyboardEvent,
  shortcut: string,
  isOnApple: boolean,
): boolean {
  const keys = keysOf(shortcut, isOnApple);
  if (!keys) return false;
  const key = keys.at(-1)!;
  const hasShift = keys.includes('Shift');
  // A symbol's Shift is how the layout types it, like "?" on Shift+/.
  const isSymbol =
    !hasShift &&
    (key === 'Plus' ||
      (key.length === 1 &&
        !/\d/.test(key) &&
        key.toLowerCase() === key.toUpperCase()));
  return (
    isKey(event, key, isOnApple) &&
    event.metaKey === keys.includes('Meta') &&
    event.ctrlKey === keys.includes('Control') &&
    event.altKey === keys.includes('Alt') &&
    (isSymbol || event.shiftKey === hasShift)
  );
}

/**
 * Whether a key press matches the shortcut, or one of several. Read it in
 * a `keydown` handler: `if (matchesShortcut(event, 'mod+s')) save()`.
 */
export function matchesShortcut(
  event: KeyboardEvent,
  shortcut: string,
  options: ShortcutOptions = {},
): boolean {
  // Chromium's autofill dispatches a keydown that isn't a KeyboardEvent.
  if (typeof event.key !== 'string') return false;
  if (isComposing(event)) return false;
  if (event.repeat && !options.allowsRepeat) return false;
  const isOnApple = options.isApple ?? pagePlatform(event.view);
  const allowed = options.allowsInTextField ?? true;
  const isTyping =
    allowed !== true &&
    isTextEntry(event.composedPath?.()[0] ?? event.target ?? null);
  return eachShortcut(shortcut).some(
    (each) =>
      isPressed(event, each, isOnApple) &&
      (!isTyping || (allowed === 'modifier' && hasCommandModifier(each))),
  );
}

/** Whether a shortcut holds Command, Control or Alt, which typing doesn't. */
function hasCommandModifier(shortcut: string): boolean {
  const keys = keysOf(shortcut, false) ?? [];
  return (
    keys.includes('Meta') || keys.includes('Control') || keys.includes('Alt')
  );
}
