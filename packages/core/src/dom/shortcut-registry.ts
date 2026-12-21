/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/shortcuts/create-shortcuts.ts,
 * shortcut-order.ts):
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
 * The page's keyboard shortcuts (owner, 2026-12-08, #362): one registry per
 * window, with one key listener, that an app and its components register
 * into. UI SDK's `shortcuts`, with react-hotkeys-hook's element scope,
 * key release and sequences, which Cube UI Kit uses.
 *
 * - **Matching** is `matchesShortcut()`'s (`dom/shortcuts.ts`): `mod` is
 *   Command on Apple platforms and Control elsewhere, and several
 *   shortcuts for one action go in one string, apart by a space. An array
 *   is a sequence pressed one after another, each within a second of the
 *   last (`['g', 'i']`), as GitHub's and react-hotkeys-hook's are.
 * - **When it runs.** A named `scope` runs only while it is on
 *   (`setShortcutScope`). `within` an element, it runs only for keys
 *   pressed inside it, where focus is (react-hotkeys-hook's `ref`).
 *   `isEnabled()` is read on every press. A modal dialog pauses every
 *   shortcut but those within an element inside it (UI SDK), one in a
 *   closed shadow root too when it is a UniAria layer.
 * - **Left alone:** keys a listener already handled (their default
 *   prevented), an IME's keys, and keys typed in a text field unless they
 *   hold Command, Control or Alt (`allowsInTextField`, UI SDK's default).
 *   Focus inside a closed shadow root counts as a text field, since the
 *   field can't be seen.
 * - **Held keys.** A shortcut runs once a press unless `allowsRepeat`, but
 *   the repeats' default stays prevented, so holding ⌘S doesn't open the
 *   browser's Save.
 * - **One runs.** When several match, the one within the innermost element
 *   runs, then the longest sequence, then the newest. Development builds
 *   warn when the same keys are registered twice in one place. Escape goes
 *   to the open layers first (`settleEscape`), so it closes a popover
 *   before it runs a shortcut.
 * - **Release.** With `event: 'keyup'`, the press is matched and its
 *   default prevented on `keydown`, and the handler runs when the key or
 *   one of its modifiers is released: macOS sends no `keyup` for a key
 *   pressed with Command.
 * - **Cleanup.** `registerShortcut()` returns the function that removes
 *   it. The listener is added with the first shortcut and removed with
 *   the last.
 *
 * The listener sits on the window, in the bubble phase, after every
 * listener on the key's path, so a widget that handles a key first wins
 * without `stopPropagation`. The registry is kept on the window under
 * `Symbol.for('@uniaria/shortcuts/v1')`, so copies of UniAria share it.
 */

import { isDevelopmentMode, warn } from '#dev';
import { isComposing } from './events';
import { settleEscape } from './layers';
import { isApple } from './platform';
import {
  ariaKeyshortcuts,
  formatShortcut,
  isTextEntry,
  matchesShortcut,
} from './shortcuts';

/** Runs when a shortcut's keys are pressed, with the key event. */
export type ShortcutHandler = (event: KeyboardEvent) => void;

/**
 * One shortcut, like `"mod+k"` (several for one action apart by a space,
 * `"mod+shift+z mod+y"`), or a sequence pressed one after another, like
 * `['g', 'i']`.
 */
export type ShortcutKeys = string | readonly string[];

/** Where and when a registered shortcut runs. */
export interface RegisterShortcutOptions {
  /**
   * A named scope, like `"editor"`: the shortcut runs only while
   * `setShortcutScope(scope, true)` holds. Scopes start off.
   */
  readonly scope?: string;
  /**
   * An element, or a function that returns one: the shortcut runs only for
   * keys pressed inside it. Read on every press.
   */
  readonly within?: Element | (() => Element | null | undefined);
  /** Read on every press: the shortcut runs only while it returns `true`. */
  isEnabled?(): boolean;
  /**
   * Whether it runs while the user types in a text field: `'modifier'` (the
   * default) only for keys with Command, Control or Alt, `true` always,
   * `false` never.
   */
  readonly allowsInTextField?: boolean | 'modifier';
  /**
   * It runs again while the keys are held down; by default once a press,
   * with the repeats' default still prevented.
   */
  readonly allowsRepeat?: boolean;
  /** When it runs: on `'keydown'` (the default), or when released. */
  readonly event?: 'keydown' | 'keyup';
  /** Prevent the key's default, like the browser's Save; `true`. */
  readonly shouldPreventDefault?: boolean;
  /** What it does, for a help screen that lists the shortcuts. */
  readonly description?: string;
  /**
   * The document whose keys it listens to; by default `within`'s, else the
   * page's.
   */
  readonly document?: Document;
}

/** A registered shortcut, as `listShortcuts()` gives it. */
export interface RegisteredShortcut {
  /** The keys it was registered with. */
  readonly keys: ShortcutKeys;
  /** The keys for this platform: "⌘K" on Apple platforms, "Ctrl+K" elsewhere. */
  readonly hint: string;
  /** The `aria-keyshortcuts` value, or `''` for a sequence, which it can't name. */
  readonly ariaKeyshortcuts: string;
  readonly description: string | undefined;
  readonly scope: string | undefined;
  /**
   * Whether it could run now: its scope is on, `isEnabled()` holds, its
   * element is in the page and no modal dialog pauses it. One `within` an
   * element also needs focus inside it.
   */
  readonly isAvailable: boolean;
}

/** Which document's registry a function reads; the page's by default. */
export interface ShortcutRegistryOptions {
  readonly document?: Document;
}

export interface ListShortcutsOptions extends ShortcutRegistryOptions {
  /**
   * Whether the hints use Apple's symbols. By default, from the page; pass
   * it where a server and a client must render the same text.
   */
  readonly isApple?: boolean;
}

interface Entry {
  readonly id: number;
  readonly steps: readonly string[];
  readonly keys: ShortcutKeys;
  readonly handler: ShortcutHandler;
  readonly options: RegisterShortcutOptions;
}

interface Registry {
  readonly entries: Entry[];
  readonly scopes: Set<string>;
  /** Sequences under way: the next step, and when the last one was pressed. */
  readonly progress: Map<Entry, { readonly step: number; readonly at: number }>;
  /** A shortcut waiting for its keys to be released. */
  armed: { readonly entry: Entry; readonly code: string } | null;
  nextId: number;
  stopListening: (() => void) | null;
}

const KEY = Symbol.for('@uniaria/shortcuts/v1');

const noop = () => undefined;

/** How long a sequence waits for its next key, in ms (react-hotkeys-hook). */
const SEQUENCE_MS = 1000;

const MODIFIER_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'AltGraph',
  'OS',
]);

type RegistryWindow = Window & { [KEY]?: Registry };

function registryFor(view: Window): Registry {
  return ((view as RegistryWindow)[KEY] ??= {
    entries: [],
    scopes: new Set(),
    progress: new Map(),
    armed: null,
    nextId: 0,
    stopListening: null,
  });
}

function registryOf(options: ShortcutRegistryOptions = {}) {
  const view = (
    options.document ?? (typeof document === 'undefined' ? undefined : document)
  )?.defaultView;
  return view ? registryFor(view) : null;
}

const withinOf = (entry: Entry) => {
  const { within } = entry.options;
  return (typeof within === 'function' ? within() : within) ?? null;
};

/** The element focus is on, inside shadow roots too. */
function deepActiveElement(doc: Document): Element | null {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/** Elements that may host a shadow root, besides custom elements. */
const SHADOW_HOSTS = new Set([
  'article',
  'aside',
  'blockquote',
  'div',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'main',
  'nav',
  'p',
  'section',
  'span',
]);

/**
 * Whether focus is inside a closed shadow root that `target` hosts, where
 * the field a key types in can't be seen: outside the root, the key's
 * target is the host, which holds focus. A custom element counts even
 * when it can take focus itself, since typing it can't see is worse than a
 * shortcut that waits for a modifier.
 */
function holdsHiddenFocus(target: EventTarget | undefined, doc: Document) {
  const element = target as Element | undefined;
  if (typeof element?.localName !== 'string' || element.shadowRoot) {
    return false;
  }
  const isHost =
    element.localName.includes('-') ||
    (SHADOW_HOSTS.has(element.localName) && !element.hasAttribute('tabindex'));
  return isHost && deepActiveElement(doc) === element;
}

const isModalDialog = (target: EventTarget) =>
  (target as Element).localName === 'dialog' &&
  (target as Element).matches(':modal');

const LAYERS = Symbol.for('@uniaria/layers/v1');

type LayersWindow = Window & {
  [LAYERS]?: { readonly entries: readonly { readonly element: Element }[] };
};

/**
 * The open layers' elements, bottom first, from the window's layer stack
 * (`dom/layers.ts`), read through its shared key: a modal dialog in a
 * closed shadow root can't be found in the page.
 */
function layerElements(view: Window | null): readonly Element[] {
  const stack = view ? (view as LayersWindow)[LAYERS] : undefined;
  return stack?.entries.map((entry) => entry.element) ?? [];
}

/**
 * The modal dialog open over the page: the one the key was pressed in, else
 * the one focus is in, else the top layer's, else the last in the page.
 */
function openModal(doc: Document, path: readonly EventTarget[] | null) {
  const onPath = path?.find(isModalDialog);
  if (onPath) return onPath as Element;
  const layered = layerElements(doc.defaultView).filter(isModalDialog);
  const modals = [
    ...[...doc.querySelectorAll('dialog')].filter(
      (dialog) => isModalDialog(dialog) && !layered.includes(dialog),
    ),
    ...layered,
  ];
  if (!modals.length) return null;
  const active = deepActiveElement(doc);
  return (
    modals.find((modal) => active && modal.contains(active)) ??
    modals[modals.length - 1]!
  );
}

/**
 * Whether a shortcut may run now. With a key's `path`, one `within` an
 * element runs only for keys pressed inside it, and returns how close the
 * element is to the key (0 for the target); `Infinity` for no element.
 */
function placeOf(
  registry: Registry,
  entry: Entry,
  path: readonly EventTarget[] | null,
  modal: Element | null,
): number | null {
  const { scope, within, isEnabled } = entry.options;
  if (scope !== undefined && !registry.scopes.has(scope)) return null;
  const element = within === undefined ? null : withinOf(entry);
  if (within !== undefined && !element?.isConnected) return null;
  const place = element && path ? path.indexOf(element) : Infinity;
  if (place === -1) return null;
  if (modal) {
    // A modal dialog pauses the page: only shortcuts inside it run.
    if (!element) return null;
    const isInside = path
      ? place <= path.indexOf(modal)
      : modal === element || modal.contains(element);
    if (!isInside) return null;
  }
  if (isEnabled && !isEnabled()) return null;
  return place;
}

/**
 * Which step of its sequence a key press is, or `-1`. A held key's repeats
 * match too, so their default is prevented as the press's was.
 */
function stepOf(
  registry: Registry,
  entry: Entry,
  event: KeyboardEvent,
  isTyping: boolean,
) {
  const { allowsInTextField = 'modifier' } = entry.options;
  // A match has exactly its shortcut's modifiers, so the event's say
  // whether the shortcut holds Command, Control or Alt.
  const hasCommandKey = event.metaKey || event.ctrlKey || event.altKey;
  if (
    isTyping &&
    allowsInTextField !== true &&
    !(allowsInTextField === 'modifier' && hasCommandKey)
  ) {
    return -1;
  }
  const matches = (step: string) =>
    matchesShortcut(event, step, { allowsRepeat: true });
  const progress = registry.progress.get(entry);
  const step =
    progress && event.timeStamp - progress.at <= SEQUENCE_MS
      ? progress.step
      : 0;
  if (step > 0 && matches(entry.steps[step]!)) return step;
  return matches(entry.steps[0]!) ? 0 : -1;
}

function onKeyDown(registry: Registry, doc: Document, event: KeyboardEvent) {
  // Chromium's autofill dispatches a keydown that isn't a KeyboardEvent.
  if (typeof event.key !== 'string' || MODIFIER_KEYS.has(event.key)) return;
  if (event.key === 'Escape' && !event.defaultPrevented) settleEscape(event);
  if (event.defaultPrevented || isComposing(event)) {
    // A key another listener took breaks a sequence.
    if (!event.repeat) registry.progress.clear();
    return;
  }
  const path = event.composedPath();
  const isTyping = isTextEntry(path[0]) || holdsHiddenFocus(path[0], doc);
  let modal: Element | null | undefined;
  let best: { entry: Entry; place: number } | null = null;
  for (const entry of registry.entries) {
    const isSequence = entry.steps.length > 1;
    // Holding a key down neither moves a sequence on nor breaks it.
    if (isSequence && event.repeat) continue;
    const step = stepOf(registry, entry, event, isTyping);
    if (step === -1) {
      registry.progress.delete(entry);
      continue;
    }
    // Read only once some keys match, so typing that matches nothing is cheap.
    if (modal === undefined) modal = openModal(doc, path);
    const place = placeOf(registry, entry, path, modal);
    if (place === null) {
      registry.progress.delete(entry);
      continue;
    }
    if (step + 1 < entry.steps.length) {
      registry.progress.set(entry, { step: step + 1, at: event.timeStamp });
      continue;
    }
    registry.progress.delete(entry);
    if (
      !best ||
      place < best.place ||
      (place === best.place &&
        (entry.steps.length > best.entry.steps.length ||
          (entry.steps.length === best.entry.steps.length &&
            entry.id > best.entry.id)))
    ) {
      best = { entry, place };
    }
  }
  if (!best) return;
  const { entry } = best;
  if (entry.options.shouldPreventDefault !== false) event.preventDefault();
  // A held key's repeats stay prevented, so the browser's Save doesn't
  // open, but run the shortcut again only with allowsRepeat.
  if (event.repeat && !entry.options.allowsRepeat) return;
  if (entry.options.event === 'keyup') {
    registry.armed = { entry, code: event.code };
    return;
  }
  entry.handler(event);
}

function onKeyUp(registry: Registry, event: KeyboardEvent) {
  const { armed } = registry;
  if (!armed) return;
  if (event.code !== armed.code && !MODIFIER_KEYS.has(event.key)) return;
  registry.armed = null;
  if (registry.entries.includes(armed.entry)) armed.entry.handler(event);
}

function listen(view: Window, registry: Registry): () => void {
  const keydown = (event: KeyboardEvent) =>
    onKeyDown(registry, view.document, event);
  const keyup = (event: KeyboardEvent) => onKeyUp(registry, event);
  const blur = () => {
    registry.armed = null;
    registry.progress.clear();
  };
  view.addEventListener('keydown', keydown);
  view.addEventListener('keyup', keyup);
  view.addEventListener('blur', blur);
  return () => {
    view.removeEventListener('keydown', keydown);
    view.removeEventListener('keyup', keyup);
    view.removeEventListener('blur', blur);
  };
}

/** The keys of one step, the same on every platform, for comparing. */
const normalize = (step: string) =>
  ariaKeyshortcuts(step, { isApple: false })
    .split(' ')
    .map((one) => one.split('+').sort().join('+'));

function isSamePlace(a: Entry, b: Entry) {
  return (
    a.steps.length === b.steps.length &&
    a.steps.every((step, index) => {
      const other = normalize(b.steps[index]!);
      return normalize(step).some((one) => other.includes(one));
    }) &&
    a.options.scope === b.options.scope &&
    a.options.within === b.options.within &&
    (a.options.event ?? 'keydown') === (b.options.event ?? 'keydown') &&
    !a.options.isEnabled &&
    !b.options.isEnabled
  );
}

/**
 * Registers a page shortcut, like `registerShortcut('mod+k', openSearch)`,
 * and returns the function that removes it. In a definition, register it
 * in `ctx.effect()`, which also runs the cleanup:
 * `ctx.effect(() => registerShortcut('mod+k', () => api.open()))`.
 * On the server it registers nothing.
 */
export function registerShortcut(
  keys: ShortcutKeys,
  handler: ShortcutHandler,
  options: RegisterShortcutOptions = {},
): () => void {
  const within = typeof options.within === 'function' ? null : options.within;
  const doc =
    options.document ??
    within?.ownerDocument ??
    (typeof document === 'undefined' ? undefined : document);
  const view = doc?.defaultView;
  const steps = typeof keys === 'string' ? [keys] : [...keys];
  if (!view || !steps.length) return noop;
  const registry = registryFor(view);
  const entry: Entry = {
    id: registry.nextId++,
    steps,
    keys,
    handler,
    options,
  };
  if (
    isDevelopmentMode &&
    registry.entries.some((each) => isSamePlace(each, entry))
  ) {
    warn(
      `The shortcut "${steps.join(' then ')}" is registered twice in one place, so only the newest runs.`,
    );
  }
  registry.entries.push(entry);
  registry.stopListening ??= listen(view, registry);
  return () => {
    const index = registry.entries.indexOf(entry);
    if (index === -1) return;
    registry.entries.splice(index, 1);
    registry.progress.delete(entry);
    if (registry.armed?.entry === entry) registry.armed = null;
    if (!registry.entries.length) {
      registry.stopListening?.();
      registry.stopListening = null;
    }
  };
}

/**
 * Every registered shortcut, oldest first, with its keys for this
 * platform, for a help screen. `isAvailable` says which could run now.
 */
export function listShortcuts(
  options: ListShortcutsOptions = {},
): RegisteredShortcut[] {
  const registry = registryOf(options);
  const doc =
    options.document ?? (typeof document === 'undefined' ? null : document);
  const view = doc?.defaultView;
  if (!registry || !doc || !view) return [];
  const modal = openModal(doc, null);
  const platform = { isApple: options.isApple ?? isApple(view) };
  return registry.entries.map((entry) => ({
    keys: entry.keys,
    hint: entry.steps.map((step) => formatShortcut(step, platform)).join(' '),
    ariaKeyshortcuts:
      entry.steps.length === 1
        ? ariaKeyshortcuts(entry.steps[0]!, platform)
        : '',
    description: entry.options.description,
    scope: entry.options.scope,
    isAvailable: placeOf(registry, entry, null, modal) !== null,
  }));
}

/**
 * Turns a named scope on or off: shortcuts registered with that `scope`
 * run only while it is on.
 */
export function setShortcutScope(
  scope: string,
  isActive: boolean,
  options: ShortcutRegistryOptions = {},
): void {
  const registry = registryOf(options);
  if (!registry) return;
  if (isActive) registry.scopes.add(scope);
  else registry.scopes.delete(scope);
}

/** Whether a named scope is on. */
export function isShortcutScopeActive(
  scope: string,
  options: ShortcutRegistryOptions = {},
): boolean {
  return registryOf(options)?.scopes.has(scope) ?? false;
}
