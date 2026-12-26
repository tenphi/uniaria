/*
 * Portions adapted from React Spectrum (useFocusVisible.ts, useHover.ts):
 * Copyright 2020 Adobe. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR REPRESENTATIONS OF ANY KIND, either express or implied. See
 * the License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Input modality, shared by every instance in a window: whether the user last
 * used a keyboard, a pointer, or assistive technology (`virtual`: a
 * screen-reader click, or focus that arrives with no input before it, as
 * when VoiceOver moves focus or iOS's form arrows do). Focus is visible unless
 * the last input was a pointer. Modelled on React Aria's `useFocusVisible`
 * (`references/react-spectrum/packages/react-aria/src/interactions/useFocusVisible.ts`).
 *
 * There is one tracker per window, stored on the window under a `Symbol.for`
 * key so that every copy of UniAria on a page shares it. It starts listening
 * when the first interaction asks for it and never stops, so the modality is
 * already known when the next instance mounts. It also marks the pointer
 * moves that didn't move the pointer (`isRestingMove()`), which WebKit sends
 * after a scroll and which change no modality, and the focus that comes back
 * with the window from outside the page, as a Tab inside a frame brings it
 * (`isFocusFromOutside()`). The first move it sees changes none either: WebKit
 * sends one soon after a page has loaded, wherever the mouse rests.
 *
 * It can start after the input that matters, as when a press loads UniAria
 * (found on a Cookbook site). Until it sees any, the browser says whether
 * focus is visible, while `get()` stays `null`: the browser can't tell a
 * press from a screen reader's click.
 *
 * Like React Aria, the tracker wraps `HTMLElement.prototype.focus` (once per
 * window, calling the original): a script's `focus()` call is not input, and
 * without the wrapper it would look like a screen reader moving focus. It
 * wraps the dialog and popover methods that move focus too, which React Aria
 * doesn't use: closing a dialog with the mouse would otherwise return focus
 * to its trigger with a visible ring.
 */

import { isFocusShown } from './focusable';
import { isMac } from './platform';
import { deepActiveElement } from './shadow';
import { isVirtualClick } from './virtual-click';

export type Modality = 'keyboard' | 'pointer' | 'virtual';

/** The event that changed the modality; `null` when set explicitly. */
export type ModalityEvent = KeyboardEvent | PointerEvent | FocusEvent | null;

export interface ModalityTracker {
  /** The last input modality; `null` before any input. */
  get(): Modality | null;
  /**
   * Sets the modality explicitly, as a widget that moves virtual focus with
   * the arrow keys does, and notifies listeners.
   */
  set(modality: Modality): void;
  /**
   * Focus should look visible: the last input was not a pointer. Before any
   * input, whether the browser shows it.
   */
  isFocusVisible(): boolean;
  /**
   * A touch pointer went up in the last 500 ms, so a mouse event now is the
   * one iOS emulates after a tap.
   */
  isEmulatingMouse(): boolean;
  /**
   * A `pointermove` where the pointer's last one was, which no hand made:
   * WebKit sends one to a resting pointer after the page scrolls (probed in
   * WebKit 26). Hover that follows the pointer's moves skips it.
   */
  isRestingMove(event: PointerEvent): boolean;
  /**
   * When the page was done with the last `keydown` or `keyup`, any key, on
   * `performance.now()`'s clock, and now while it handles one: a click a key
   * set off (Space on a checkbox) comes right after it, so it isn't taken for
   * a screen reader's (change details spec, Sources), however long the page's
   * own listeners took for the key (#660). Not the key's `timeStamp`,
   * which can be when the OS made it, long before a busy page handles it
   * and the events it sets off.
   */
  lastKeyTime(): number;
  /**
   * Whether `element` took focus as the window got it back, with no input on
   * the page before it (#439): a Tab or Shift+Tab pressed inside a frame or
   * in the browser's own controls, whose `keydown` the page never sees, a
   * screen reader moving out of a frame, or the browser giving focus back to
   * the element that had it. It answers for the latest focus only. It
   * changes no modality and notifies nothing, since that focus may not be
   * the keyboard's.
   */
  isFocusFromOutside(element: Element): boolean;
  /**
   * Whether the window lost focus and hasn't got it back, to another window
   * or to a frame in the page. Known from its `blur` and `focus` events, so
   * a window that never had focus isn't blurred: `document.hasFocus()` would
   * say so of a page in a frame nobody clicked. Missing on a tracker an
   * older copy of UniAria made.
   */
  isWindowBlurred?(): boolean;
  /**
   * Called on keyboard input, pointer down, focus with no input before it,
   * and `set()`. Pointer moves change the modality without notifying, so a
   * visible focus ring stays until the next press.
   */
  subscribe(
    listener: (modality: Modality, event: ModalityEvent) => void,
  ): () => void;
}

/** The window property; part of the contract between copies of UniAria. */
const KEY = Symbol.for('@uniaria/modality/v1');

/** iOS emulates mouse events this long after a touch ends. */
const EMULATED_MOUSE_WINDOW = 500;

/** Only Tab and Escape make focus visible while a text field has it. */
const TEXT_INPUT_KEYS = new Set(['Tab', 'Escape']);

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'image',
  'button',
  'submit',
  'reset',
]);

type TrackerWindow = Window & { [KEY]?: ModalityTracker };

/** The modality tracker for a window, created on first use. */
export function modalityTracker(view: Window): ModalityTracker {
  const host = view as TrackerWindow;
  return (host[KEY] ??= createTracker(view));
}

/** The tracker for the window an element belongs to. */
export function modalityTrackerFor(element: Element): ModalityTracker | null {
  const view = element.ownerDocument.defaultView;
  return view ? modalityTracker(view) : null;
}

/**
 * Whether a keyboard event should make focus visible: typing into a text
 * field does not, except Tab and Escape.
 */
export function isFocusVisibleKey(
  event: ModalityEvent,
  isTextInput = false,
): boolean {
  if (!event || (event.type !== 'keydown' && event.type !== 'keyup')) {
    return true;
  }
  const doc = (event.target as Node | null)?.ownerDocument;
  const active = doc && deepActiveElement(doc);
  const isTyping = isTextInput || (active != null && isTextField(active));
  return !isTyping || TEXT_INPUT_KEYS.has((event as KeyboardEvent).key);
}

function isTextField(element: Element): boolean {
  if (element.localName === 'input') {
    return !NON_TEXT_INPUT_TYPES.has((element as HTMLInputElement).type);
  }
  return (
    element.localName === 'textarea' ||
    (element as HTMLElement).isContentEditable
  );
}

function createTracker(view: Window): ModalityTracker {
  const document = view.document;
  const listeners = new Set<
    (modality: Modality, event: ModalityEvent) => void
  >();
  let modality: Modality | null = null;
  // Input arrived since the last focus event, so that focus is not virtual.
  let hasInputBeforeFocus = false;
  // The window lost focus; the browser restores focus when it comes back.
  let hasBlurredWindow = false;
  let isWindowBlurred = false;
  // The element the latest focus came to from outside the page, held
  // weakly so no removed element stays referenced.
  let focusFromOutside: WeakRef<EventTarget> | undefined;
  let lastTouchUp = -Infinity;
  let lastKey = -Infinity;
  let isHandlingKey = false;
  // Where the last pointer move put the pointer (numbers only, so no removed
  // element stays referenced), and the moves that didn't move it.
  let lastMove = '';
  const restingMoves = new WeakSet<PointerEvent>();
  const isMacPlatform = isMac(view);

  const isEmulatingMouse = () =>
    view.performance.now() - lastTouchUp < EMULATED_MOUSE_WINDOW;

  const notify = (next: Modality, event: ModalityEvent) => {
    modality = next;
    for (const listener of [...listeners]) listener(next, event);
  };

  // Modifier keys alone (as when switching back to the tab with a shortcut)
  // are not keyboard navigation. Option types characters on a Mac.
  const isNavigationKey = (event: KeyboardEvent) =>
    !(
      event.metaKey ||
      (!isMacPlatform && event.altKey) ||
      event.ctrlKey ||
      event.key === 'Control' ||
      event.key === 'Shift' ||
      event.key === 'Meta'
    );

  const onKey = (event: KeyboardEvent) => {
    hasInputBeforeFocus = true;
    if (!isHandlingKey) {
      isHandlingKey = true;
      // After the key's other listeners and the click it sets off.
      view.setTimeout(() => {
        isHandlingKey = false;
        lastKey = view.performance.now();
      });
    }
    if (isNavigationKey(event)) notify('keyboard', event);
  };

  const onPointer = (event: PointerEvent) => {
    if (event.type === 'pointerup' && event.pointerType === 'touch') {
      lastTouchUp = view.performance.now();
    }
    if (event.type === 'pointermove') {
      const { pointerId, clientX, clientY, screenX, screenY } = event;
      const move = `${pointerId} ${clientX} ${clientY} ${screenX} ${screenY}`;
      // No hand moved it, so the last input is still the last one.
      if (move === lastMove) {
        restingMoves.add(event);
        return;
      }
      const isFirst = lastMove === '';
      lastMove = move;
      // Nothing tells whether a hand made it. A hand makes more of them.
      if (isFirst) return;
    }
    if (event.type === 'pointerdown') {
      hasInputBeforeFocus = true;
      notify('pointer', event);
      return;
    }
    modality = 'pointer';
  };

  const onClick = (event: MouseEvent) => {
    if (!isVirtualClick(event)) return;
    hasInputBeforeFocus = true;
    modality = 'virtual';
  };

  const onFocus = (event: FocusEvent) => {
    const target = event.target;
    // Coming back to the window: the browser restores focus itself. Safari
    // fires the window and element focus pair twice, so re-arm every time.
    if (target === view) {
      isWindowBlurred = false;
      hasBlurredWindow = true;
      return;
    }
    // Firefox focuses the window and then the document on the first click
    // into an iframe.
    if (target === document || !event.isTrusted) return;
    // Focus coming back from a frame lands with the window's: a frame's
    // keys never reach the page, so no input came first. A pointer press
    // or a script's `focus()` from the frame counts as input.
    const focused = event.composedPath()[0] ?? target;
    focusFromOutside =
      hasBlurredWindow && !hasInputBeforeFocus && focused
        ? new WeakRef(focused)
        : undefined;
    // A touch moves focus as it ends, and the tracker may have started since
    // its `pointerdown`.
    if (!hasInputBeforeFocus && !hasBlurredWindow && !isEmulatingMouse()) {
      notify('virtual', event);
    }
    hasInputBeforeFocus = false;
    hasBlurredWindow = false;
  };

  // Tabbing out of the window fires no focus event to reset the flags.
  const onWindowBlur = () => {
    isWindowBlurred = true;
    hasInputBeforeFocus = false;
    hasBlurredWindow = true;
  };

  // A forms library that focuses the first invalid field on submit.
  const onInvalid = () => {
    const active = deepActiveElement(document);
    queueMicrotask(() => {
      if (deepActiveElement(document) !== active) notify('keyboard', null);
    });
  };

  document.addEventListener('keydown', onKey, true);
  document.addEventListener('keyup', onKey, true);
  document.addEventListener('pointerdown', onPointer, true);
  document.addEventListener('pointermove', onPointer, true);
  document.addEventListener('pointerup', onPointer, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('invalid', onInvalid, true);
  // On the window, so it runs before listeners on the document.
  view.addEventListener('focus', onFocus, true);
  view.addEventListener('blur', onWindowBlur);

  // Focus that a script moves is not input: `focus()`, and the dialog and
  // popover methods that move focus themselves, `showModal()` into the
  // dialog and `close()` back to where focus was.
  const asScript = (prototype: object, name: string) => {
    const method: unknown = Reflect.get(prototype, name);
    if (typeof method !== 'function') return;
    Object.defineProperty(prototype, name, {
      configurable: true,
      writable: true,
      value: function (this: unknown, ...args: unknown[]): unknown {
        hasInputBeforeFocus = true;
        return Reflect.apply(method, this, args);
      },
    });
  };
  const globals = view as Window & typeof globalThis;
  for (const name of ['focus', 'showPopover', 'hidePopover', 'togglePopover']) {
    asScript(globals.HTMLElement.prototype, name);
  }
  // Some DOM implementations for tests have no dialog element.
  const dialog = globals.HTMLDialogElement as
    typeof HTMLDialogElement | undefined;
  for (const name of ['show', 'showModal', 'close', 'requestClose']) {
    if (dialog) asScript(dialog.prototype, name);
  }

  return {
    get: () => modality,
    set: (next) => notify(next, null),
    isFocusVisible: () =>
      modality ? modality !== 'pointer' : isFocusShown(document),
    isEmulatingMouse,
    isRestingMove: (event) => restingMoves.has(event),
    lastKeyTime: () => (isHandlingKey ? view.performance.now() : lastKey),
    isFocusFromOutside: (element) => focusFromOutside?.deref() === element,
    isWindowBlurred: () => isWindowBlurred,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
