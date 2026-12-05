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
 * platforms, "Ctrl+S" elsewhere) and its `aria-keyshortcuts` value.
 *
 * - `mod` is Command on Apple platforms and Control elsewhere. Several
 *   shortcuts for one action go in one string, apart by a space
 *   (`"mod+shift+z mod+y"`).
 * - A press matches by `event.key`, except a letter or digit whose layout
 *   types another character (Option+N on a Mac types "˜", a Cyrillic
 *   layout its own letters): then by the physical key, `event.code`. A
 *   symbol matches whether or not the layout needs Shift to type it
 *   (`"?"` is Shift+/ in US English).
 * - A key an IME composition owns never matches, and neither does a key
 *   held down and repeating unless `allowsRepeat` says so, as React Aria's
 *   `useKeyboard` and UI SDK's shortcuts ignore both.
 * - Parsing and formatting read no DOM, so they run on the server; there
 *   the platform isn't known, so pass `isApple` where the text must match
 *   what the client renders.
 */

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
};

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
};

/** Apple writes modifiers as ⌃⌥⇧⌘, whatever order the shortcut has. */
const APPLE_MODIFIERS = ['Control', 'Alt', 'Shift', 'Meta'];

/** Shorter names elsewhere: "Ctrl+Del", not "Control+Delete". */
const SHORT_NAMES: Record<string, string> = {
  Control: 'Ctrl',
  Delete: 'Del',
  Escape: 'Esc',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
};

/** Each shortcut of several for one action. */
function eachShortcut(shortcut: string): string[] {
  return shortcut.split(/\s+/).filter(Boolean);
}

/** One shortcut's keys by their `aria-keyshortcuts` names. */
function keysOf(shortcut: string, isOnApple: boolean): string[] {
  return shortcut.split('+').map((key) => {
    const lower = key.toLowerCase();
    if (lower === 'mod') return isOnApple ? 'Meta' : 'Control';
    const named = KEY_NAMES[lower];
    if (named) return named;
    return key.length > 1
      ? key[0]!.toUpperCase() + key.slice(1)
      : key.toUpperCase();
  });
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
    .map((each) => keysOf(each, isOnApple).join('+'))
    .join(' ');
}

/**
 * The shortcut to show next to an item: "⌘N" on Apple platforms, "Ctrl+N"
 * elsewhere. Of several shortcuts, the first. The text sits in a
 * left-to-right isolate, so a right-to-left layout never shows "N⌘".
 */
export function formatShortcut(
  shortcut: string,
  options: ShortcutOptions = {},
): string {
  const isOnApple = options.isApple ?? pagePlatform();
  const [first] = eachShortcut(shortcut);
  if (!first) return '';
  const keys = keysOf(first, isOnApple);
  const rank = (key: string) => {
    const index = APPLE_MODIFIERS.indexOf(key);
    return index === -1 ? APPLE_MODIFIERS.length : index;
  };
  const text = isOnApple
    ? keys
        .sort((a, b) => rank(a) - rank(b))
        .map((key) => APPLE_SYMBOLS[key] ?? key)
        .join('')
    : keys.map((key) => SHORT_NAMES[key] ?? key).join('+');
  return `⁦${text}⁩`;
}

/** Whether the pressed key is `key`, an `aria-keyshortcuts` name. */
function isKey(event: KeyboardEvent, key: string): boolean {
  const typed = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (key === 'Space') return typed === ' ';
  if (!/^[A-Z0-9]$/.test(key)) return typed.toLowerCase() === key.toLowerCase();
  if (typed === key.toLowerCase()) return true;
  // A Latin letter or digit that isn't this key is another key here.
  if (/^[a-z0-9]$/.test(typed)) return false;
  return event.code === (/\d/.test(key) ? `Digit${key}` : `Key${key}`);
}

/** Whether `event` presses one shortcut, with exactly its modifiers. */
function isPressed(
  event: KeyboardEvent,
  shortcut: string,
  isOnApple: boolean,
): boolean {
  const keys = keysOf(shortcut, isOnApple);
  const key = keys.at(-1)!;
  const hasShift = keys.includes('Shift');
  // A symbol's Shift is how the layout types it, like "?" on Shift+/.
  const isSymbol =
    !hasShift &&
    key.length === 1 &&
    !/\d/.test(key) &&
    key.toLowerCase() === key.toUpperCase();
  return (
    isKey(event, key) &&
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
  return eachShortcut(shortcut).some((each) =>
    isPressed(event, each, isOnApple),
  );
}
