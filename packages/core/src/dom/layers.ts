/*
 * Portions adapted from React Spectrum (useOverlay.ts):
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
 * The dismissable layer stack (`docs/_internal/interaction-layer.md` §7), after
 * React Aria's `useOverlay`. Every open layer (popover, dialog, menu) joins one
 * stack per window, stored under `Symbol.for` so copies of UniAria share it:
 *
 * - Escape, with focus inside, not repeated, not composing, no modifiers,
 *   closes the top layer only. Holding Escape closes one layer. It is read
 *   on the window, after every listener on the event's path: a widget inside
 *   that handles Escape itself (a combobox closing its list or putting its
 *   text back) prevents it first, also when its listener is delegated from
 *   a React root or the document, and an Escape whose default was prevented
 *   closes nothing. That is how nesting works without `stopPropagation`.
 * - A press outside closes every layer it is outside of, from the top down,
 *   stopping at a layer that holds it (Popover spec, Resolved questions 9).
 *   A modal layer (a modal dialog) closes only when it is on top and shields
 *   the layers below it. The layers are those open at `pointerdown`; they
 *   close on the primary button's `click`, and the press still reaches its
 *   target (see `./interact-outside.ts`), unless it is blocked.
 * - A press is blocked when a layer it closes blocks it
 *   (`shouldBlockOutsidePress`, a modal popover's; owner, 2026-12-07), even
 *   a press inside a layer below. It closes the layers and reaches nothing
 *   else, as if an underlay caught it, though there is none: its events
 *   stop at the window, before any other listener on their path, and their
 *   defaults are prevented where that moves focus, selects text, opens a
 *   menu or a native `<select>`, follows a link or toggles a control. Any
 *   button closes, on the `click`, `auxclick` or `contextmenu` that ends
 *   the press. A touch that turns into a scroll closes nothing and scrolls:
 *   pointer and touch events are never prevented. Pointer moves, hover and
 *   the wheel are left alone. One set of window listeners serves every
 *   layer, and outlives the last layer until a press it blocks has ended.
 * - Focus moving outside, when it should close on blur, unless focus went
 *   nowhere (switching tabs; VoiceOver's Ctrl+Option+Arrow in Chrome) or
 *   into a layer above (a submenu placed elsewhere).
 * - When a layer closes, the layers above it that it holds, or whose source
 *   (the trigger that opened them) it holds, close too, with reason
 *   `'parent'`: a popover inside a hidden one would otherwise stay open.
 *
 * A layer never closes itself: it calls `onDismiss` with the reason, and the
 * component sets its open state.
 */

import { isComposing } from './events';
import { isPressOutside } from './interact-outside';
import { modalityTracker } from './modality';
import type { InteractionContext } from './types';
import { partEffect } from './types';
import { isVirtualClick } from './virtual-click';

export type DismissReason = 'escape' | 'outside' | 'blur' | 'parent';

export interface LayerOptions {
  /** The layer's part, such as a popover's content. */
  readonly part: string;
  isOpen(): boolean;
  /** A press outside closes the layer. */
  isDismissable?(): boolean;
  /** Escape leaves the layer open. */
  isKeyboardDismissDisabled?(): boolean;
  /** Focus moving outside, to `next`, closes the layer. */
  shouldCloseOnBlur?(next: Element): boolean;
  /** Whether a press outside on `target` may close the layer. */
  shouldCloseOnInteractOutside?(target: Element): boolean;
  /**
   * A modal layer: a press outside closes it only when it is on top, and
   * never reaches the layers below it.
   */
  isModal?(): boolean;
  /**
   * Whether a press outside on `target` that closes the layer is blocked:
   * it reaches nothing else, and any button closes the layer. A press that
   * closes several layers is blocked when one of them blocks it, even
   * inside a layer below, so a layer that lets presses in its parent
   * through (a submenu's) returns `false` for them.
   */
  shouldBlockOutsidePress?(target: Element): boolean;
  /**
   * The element that opened the layer, such as a popover's trigger. A layer
   * below that holds it closes this one along with itself.
   */
  source?(): Element | null;
  onDismiss(reason: DismissReason): void;
}

export interface Layer {
  /**
   * A press that started outside will close the layer when it completes,
   * so focus the press moves outside is no reason to pull it back.
   */
  isClosingPress(): boolean;
}

interface Entry {
  readonly element: HTMLElement;
  readonly options: LayerOptions;
  dismiss(reason: DismissReason): void;
}

interface Stack {
  readonly entries: Entry[];
  /** The layers the press in progress will close, top down. */
  pressed: Entry[] | null;
  stopListening: (() => void) | null;
  /** Escape key events already handled (`settleEscape()`). */
  escapes?: WeakSet<Event>;
}

const KEY = Symbol.for('@uniaria/layers/v1');

type StackWindow = Window & { [KEY]?: Stack };

function stackFor(view: Window): Stack {
  return ((view as StackWindow)[KEY] ??= {
    entries: [],
    pressed: null,
    stopListening: null,
  });
}

function isEscape(event: KeyboardEvent): boolean {
  return (
    event.key === 'Escape' &&
    !event.repeat &&
    !isComposing(event) &&
    !event.shiftKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey
  );
}

/** Closes the top layer for an Escape inside it, once per event. */
function onEscape(stack: Stack, event: KeyboardEvent): void {
  const escapes = (stack.escapes ??= new WeakSet());
  if (escapes.has(event)) return;
  escapes.add(event);
  if (!isEscape(event) || event.defaultPrevented) return;
  const top = stack.entries[stack.entries.length - 1];
  if (!top || !event.composedPath().includes(top.element)) return;
  if (top.options.isKeyboardDismissDisabled?.()) return;
  event.preventDefault();
  top.dismiss('escape');
}

/**
 * Lets the layers handle an Escape now, if they haven't yet, so a listener
 * that then prevents it (a modal dialog keeping the browser from closing
 * it) doesn't hide it from them, whichever runs first.
 */
export function settleEscape(event: KeyboardEvent): void {
  const view = (event.target as Node | null)?.ownerDocument?.defaultView;
  if (view) onEscape(stackFor(view), event);
}

/** Whether a press outside on `target` may close the layer. */
function mayClose(entry: Entry, target: Element): boolean {
  const { options } = entry;
  return (
    (options.isDismissable?.() ?? false) &&
    options.shouldCloseOnInteractOutside?.(target) !== false
  );
}

/**
 * Top down, the layers a press is outside of, up to a layer that holds it
 * or a modal one, which counts only on top.
 */
function layersOutside(entries: readonly Entry[], event: Event): Entry[] {
  const outside: Entry[] = [];
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]!;
    if (!isPressOutside(entry.element, event)) break;
    if (entry.options.isModal?.()) {
      if (index === entries.length - 1) outside.push(entry);
      break;
    }
    outside.push(entry);
  }
  return outside;
}

/**
 * The events of a press after its `pointerdown`, which a blocked press stops
 * at the window. Touch events too, for a page that listens to them.
 */
const PRESS_EVENTS = [
  'pointerup',
  'pointercancel',
  'mousedown',
  'mouseup',
  'click',
  'auxclick',
  'dblclick',
  'contextmenu',
  'touchstart',
  'touchend',
] as const;

/**
 * Of those, the ones a blocked press prevents too: focus and text selection
 * start, and a native `<select>` opens, on `mousedown`; links, controls and
 * labels act on the clicks; the browser's menu opens on `contextmenu`.
 * Never a pointer or touch event: that would keep a touch from scrolling,
 * or keep the mouse events that carry the rest from coming.
 */
const PREVENTED = new Set([
  'mousedown',
  'mouseup',
  'click',
  'auxclick',
  'dblclick',
  'contextmenu',
]);

/**
 * How long a blocked touch waits for its click after the finger lifts: the
 * click comes in a later task, after the touch events (iOS waits up to
 * 350 ms for a second tap where the page can zoom).
 */
const TOUCH_CLICK_WAIT = 1000;

/**
 * The window's press listeners, while any layer is open or a press they
 * block hasn't ended. Returns the function that stops them, once that press
 * has.
 */
function listen(view: Window, stack: Stack): () => void {
  let timeout = 0;
  /** The pointer type of the press in progress, while it is blocked. */
  let blocked: string | null = null;
  let blockTimeout = 0;

  /** Closes the layers the press will close, as far as it is still outside. */
  const close = (event: MouseEvent) => {
    const pressed = stack.pressed;
    stack.pressed = null;
    if (!pressed) return;
    const target = event.target as Element;
    for (const entry of pressed) {
      if (!stack.entries.includes(entry)) continue;
      if (!isPressOutside(entry.element, event)) continue;
      if (mayClose(entry, target)) entry.dismiss('outside');
    }
  };

  const unblock = () => {
    view.clearTimeout(blockTimeout);
    blocked = null;
    if (stack.entries.length === 0) remove();
  };
  const unblockAfter = (delay: number) => {
    view.clearTimeout(blockTimeout);
    blockTimeout = view.setTimeout(unblock, delay);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (blocked !== null) unblock();
    view.clearTimeout(timeout);
    const target = event.target as Element;
    const closing = layersOutside(stack.entries, event).filter((entry) =>
      mayClose(entry, target),
    );
    const isBlocked = closing.some(
      (entry) => entry.options.shouldBlockOutsidePress?.(target) === true,
    );
    stack.pressed = isBlocked || event.button === 0 ? closing : null;
    if (!isBlocked) return;
    blocked = event.pointerType;
    event.stopPropagation();
    // The modality tracker listens on the document, past the window.
    modalityTracker(view).set('pointer');
  };

  const onPress = (event: Event) => {
    const pointerType = blocked;
    // A click from a key or a screen reader is no part of the press.
    const isBlocked =
      pointerType !== null &&
      !(event.type === 'click' && isVirtualClick(event as MouseEvent));
    if (isBlocked) {
      event.stopPropagation();
      if (PREVENTED.has(event.type)) event.preventDefault();
    }
    switch (event.type) {
      case 'pointerup':
        // A mouse click follows its pointerup in the same task; a press
        // that ends without one closes nothing.
        if ((event as PointerEvent).pointerType === 'mouse') {
          timeout = view.setTimeout(() => {
            stack.pressed = null;
          });
        }
        if (isBlocked) {
          unblockAfter(pointerType === 'touch' ? TOUCH_CLICK_WAIT : 0);
        }
        break;
      // A touch that scrolls: it closes nothing.
      case 'pointercancel':
        if (isBlocked) unblock();
        break;
      case 'click':
        if (isBlocked) {
          close(event as MouseEvent);
          if (pointerType === 'touch') unblockAfter(0);
        } else if (pointerType === null) {
          if ((event as MouseEvent).button === 0) close(event as MouseEvent);
          else stack.pressed = null;
        }
        break;
      // Another button, or Control and the primary one on a Mac.
      case 'auxclick':
      case 'contextmenu':
        if (isBlocked) close(event as MouseEvent);
        break;
    }
  };

  // A press released outside the window may never send its pointerup.
  const onWindowBlur = () => {
    if (blocked !== null) unblock();
  };

  // Bubbling to the window comes after every other listener on the path.
  const onKeyDown = (event: KeyboardEvent) => onEscape(stack, event);

  // Capturing on the window comes before every other listener on the path.
  view.addEventListener('pointerdown', onPointerDown, true);
  for (const type of PRESS_EVENTS) view.addEventListener(type, onPress, true);
  view.addEventListener('blur', onWindowBlur);
  view.addEventListener('keydown', onKeyDown);

  function remove() {
    view.clearTimeout(timeout);
    view.clearTimeout(blockTimeout);
    view.removeEventListener('pointerdown', onPointerDown, true);
    for (const type of PRESS_EVENTS) {
      view.removeEventListener(type, onPress, true);
    }
    view.removeEventListener('blur', onWindowBlur);
    view.removeEventListener('keydown', onKeyDown);
    if (stack.stopListening === stop) stack.stopListening = null;
  }
  function stop() {
    if (blocked === null) remove();
  }
  return stop;
}

/**
 * Whether `element` is an open layer's element in its window, such as a
 * popover open in place where the Popover API is missing.
 */
export function isOpenLayer(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  return view
    ? stackFor(view).entries.some((entry) => entry.element === element)
    : false;
}

/** Whether `element` is the topmost open layer in its window. */
export function isTopLayer(element: HTMLElement): boolean {
  const view = element.ownerDocument.defaultView;
  const entries = view ? stackFor(view).entries : [];
  return entries[entries.length - 1]?.element === element;
}

/** Puts a part on the layer stack while `isOpen()` holds. */
export function createLayer(
  ctx: InteractionContext,
  options: LayerOptions,
): Layer {
  let current: { readonly stack: Stack; readonly entry: Entry } | null = null;

  const open = (element: HTMLElement) => {
    const view = element.ownerDocument.defaultView;
    if (!view) return;
    const stack = stackFor(view);
    const entry: Entry = {
      element,
      options,
      dismiss: (reason) => ctx.batch(() => options.onDismiss(reason)),
    };
    stack.entries.push(entry);
    stack.stopListening ??= listen(view, stack);
    current = { stack, entry };

    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Element | null;
      if (!next || element.contains(next)) return;
      if (!options.shouldCloseOnBlur?.(next)) return;
      const above = stack.entries.slice(stack.entries.indexOf(entry) + 1);
      if (above.some((layer) => layer.element.contains(next))) return;
      entry.dismiss('blur');
    };

    element.addEventListener('focusout', onFocusOut);
    return () => {
      element.removeEventListener('focusout', onFocusOut);
      current = null;
      const index = stack.entries.indexOf(entry);
      const above = index === -1 ? [] : stack.entries.slice(index + 1);
      if (index !== -1) stack.entries.splice(index, 1);
      if (stack.entries.length === 0) {
        stack.pressed = null;
        // Not before a press it blocks has ended.
        stack.stopListening?.();
      }
      // Stopping or swapping elements while open closes no one.
      if (options.isOpen()) return;
      // A layer without a source (a dialog) closes only when it sits inside.
      for (const layer of above.reverse()) {
        if (!stack.entries.includes(layer)) continue;
        const source = layer.options.source?.() ?? null;
        if (
          element.contains(layer.element) ||
          (source !== null && element.contains(source))
        ) {
          layer.dismiss('parent');
        }
      }
    };
  };

  partEffect(ctx, options.part, open, options.isOpen);

  return {
    isClosingPress: () =>
      current?.stack.pressed?.includes(current.entry) ?? false,
  };
}
