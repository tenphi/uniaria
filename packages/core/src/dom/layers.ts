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
 *   A native overlay open inside the top layer, which the browser closes on
 *   Escape itself (an `auto` or `hint` popover, a modal `<dialog>`), takes
 *   it instead: the layer stays open and the browser closes that one
 *   (#447).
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
 *
 * Persistent layers (owner, 2026-12-08, #362; `bindPersistentLayer`) stay
 * live above every layer, as a toast region must, after UI SDK's
 * `bindPersistentLayer`:
 *
 * - A press in one closes no layer it doesn't hold and is never blocked, and
 *   focus moving into one closes no layer on blur. A layer inside it, or
 *   opened from inside it, still closes for a press elsewhere in it.
 * - Hiding outside a modal (`./hide-outside.ts`) keeps it exposed, and focus
 *   scopes (`./focus-scope.ts`) let focus into it.
 * - Shown in the top layer as a manual popover, it is shown again whenever a
 *   layer's popover opens, since the top layer stacks in the order things
 *   were shown. Never while a modal `<dialog>` is open: the browser makes
 *   everything outside the dialog inert whatever the order (probed in
 *   Chromium, Firefox and WebKit), so a region drawn above it would only
 *   send presses to its backdrop.
 */

import { isComposing } from './events';
import { exposePersistentLayer } from './hide-outside';
import { isPressOutside, pressTargetOf } from './interact-outside';
import { modalityTracker } from './modality';
import {
  isInPersistentLayer,
  isInPersistentLayerApart,
  persistentLayerRegistry,
  persistentLayersIn,
} from './persistent-layer';
import { restoreFocus } from './restore-focus';
import {
  containsDeep,
  deepActiveElement,
  hiddenRootOf,
  retarget,
} from './shadow';
import { holdsFocus } from './focusable';
import { supportsPopover } from './support';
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
   * It was moved, and isn't shown until those over it have closed
   * (`./moved.ts`): Escape goes to the topmost one a person sees.
   */
  isWaiting?(): boolean;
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
  /** It closed while its instance had stopped, so it opens anew. */
  forgetOrder(): void;
}

interface Entry {
  readonly element: HTMLElement;
  /** When it opened, which gives its place in the stack. */
  readonly order: number;
  readonly options: LayerOptions;
  dismiss(reason: DismissReason): void;
  /**
   * Closes it with the layer it was opened from. One that was just asked to
   * close is asked again only if it is still open once its owner had time to
   * answer: a controlled one closes with the render that comes next (#723).
   */
  dismissWithParent(): void;
}

interface Stack {
  readonly entries: Entry[];
  /** How many layers have opened. */
  opened?: number;
  /** The layers the press in progress will close, top down. */
  pressed: Entry[] | null;
  stopListening: (() => void) | null;
  /** Escape key events already handled (`settleEscape()`). */
  escapes?: WeakSet<Event>;
  /** Hears of each layer that closed (`dom/moved.ts`). */
  onClosed?: Set<(element: Element) => void>;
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

/** Whether a key was pressed in `element`, in a closed shadow root too. */
export function isKeyIn(event: KeyboardEvent, element: Element): boolean {
  return (
    event.composedPath().includes(element) ||
    (hiddenRootOf(element) !== null && holdsFocus(element))
  );
}

/** Closes the top layer that is shown for an Escape inside it, once per event. */
function onEscape(stack: Stack, event: KeyboardEvent): void {
  const escapes = (stack.escapes ??= new WeakSet());
  if (escapes.has(event)) return;
  escapes.add(event);
  if (!isEscape(event) || event.defaultPrevented) return;
  const top = stack.entries.findLast((each) => !each.options.isWaiting?.());
  if (!top || !isKeyIn(event, top.element)) return;
  if (top.options.isKeyboardDismissDisabled?.()) return;
  if (hasNativeOverlayIn(stack, top.element)) return;
  event.preventDefault();
  top.dismiss('escape');
}

/**
 * Whether a native overlay that closes on Escape itself is open inside
 * `element`, and isn't a layer: an `auto` or `hint` popover, or a modal
 * `<dialog>`. The browser closes it on that Escape, unless the Escape is
 * prevented, so the layer leaves it alone (#447).
 */
function hasNativeOverlayIn(stack: Stack, element: HTMLElement): boolean {
  const view = element.ownerDocument.defaultView;
  const selector =
    view && supportsPopover(view)
      ? ':popover-open, dialog:modal'
      : 'dialog:modal';
  for (const open of element.querySelectorAll<HTMLElement>(selector)) {
    if (stack.entries.some((entry) => entry.element === open)) continue;
    if (open.localName === 'dialog' && open.matches(':modal')) return true;
    if (open.popover === 'auto' || open.popover === 'hint') return true;
  }
  return false;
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

const targetFor = (element: Element, event: Event) =>
  retarget(pressTargetOf(event, element) as Element, element);

/**
 * Whether a press outside may close the layer, which is told of its target as
 * its own tree sees it.
 */
function mayClose(entry: Entry, event: Event): boolean {
  const { options, element } = entry;
  return (
    (options.isDismissable?.() ?? false) &&
    options.shouldCloseOnInteractOutside?.(targetFor(element, event)) !== false
  );
}

/**
 * The layer's element and the element that opened it, then the same for the
 * layer that holds that element, and so on down: a submenu, its item, the
 * menu, the menu's trigger.
 */
function anchorsOf(entries: readonly Entry[], entry: Entry): Element[] {
  const anchors: Element[] = [];
  let current: Entry | undefined = entry;
  while (current && !anchors.includes(current.element)) {
    const element: HTMLElement = current.element;
    const source: Element | null = current.options.source?.() ?? null;
    anchors.push(element);
    if (source) anchors.push(source);
    const from: Element = source ?? element;
    current = entries.findLast(
      (other): boolean =>
        other.element !== element && containsDeep(other.element, from),
    );
  }
  return anchors;
}

/**
 * Whether `node` sits in a persistent layer that the layer wasn't opened
 * from, directly or through the layers that opened it (`anchorsOf`).
 */
function isInPersistentLayerBeside(
  entries: readonly Entry[],
  entry: Entry,
  node: Node | null,
): boolean {
  return (
    node !== null && isInPersistentLayerApart(node, anchorsOf(entries, entry))
  );
}

/**
 * Top down, the layers a press is outside of, up to a layer that holds it,
 * a modal one, which counts only on top, or one a persistent layer the press
 * is in sits beside.
 */
function layersOutside(entries: readonly Entry[], event: Event): Entry[] {
  const outside: Entry[] = [];
  const target = pressTargetOf(event);
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index]!;
    if (!isPressOutside(entry.element, event)) break;
    if (isInPersistentLayerBeside(entries, entry, target)) break;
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
    const target = pressTargetOf(event);
    for (const entry of pressed) {
      if (!stack.entries.includes(entry)) continue;
      if (!isPressOutside(entry.element, event)) continue;
      if (isInPersistentLayerBeside(stack.entries, entry, target)) continue;
      if (mayClose(entry, event)) entry.dismiss('outside');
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
    const closing = layersOutside(stack.entries, event).filter((entry) =>
      mayClose(entry, event),
    );
    const isBlocked = closing.some(
      ({ options, element }) =>
        options.shouldBlockOutsidePress?.(targetFor(element, event)) === true,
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

/** The open layers' elements in a window, bottom first. */
export function layerElements(view: Window | null): readonly Element[] {
  const stack = view ? (view as StackWindow)[KEY] : undefined;
  return stack?.entries.map((entry) => entry.element) ?? [];
}

/** Calls `onClosed` for each layer of the window that leaves the stack. */
export function watchLayers(
  view: Window,
  onClosed: (element: Element) => void,
): void {
  (stackFor(view).onClosed ??= new Set()).add(onClosed);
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
  /**
   * When it opened. One that stops while open comes back at that place, as
   * when a custom element's host is moved (#622), whichever starts first.
   * One that closed, or that has another element now, is shown over the others,
   * so it gets a new one.
   */
  let order = 0;
  // Set by the last cleanup on `stop()`, which runs before the others.
  let isStopping = false;

  const open = (element: HTMLElement) => {
    const view = element.ownerDocument.defaultView;
    if (!view) return;
    const stack = stackFor(view);
    if (order === 0) order = stack.opened = (stack.opened ?? 0) + 1;
    let isAsked = false;
    let isOwed = false;
    const entry: Entry = {
      element,
      order,
      options,
      dismiss(reason) {
        const isFirst = !isAsked;
        isAsked = true;
        try {
          ctx.batch(() => options.onDismiss(reason));
        } finally {
          // Behind the render that the owner's answer has scheduled, and before
          // a frame, which would show its trigger gone with the parent.
          if (isFirst) {
            queueMicrotask(() => {
              isAsked = false;
              if (isOwed && stack.entries.includes(entry)) {
                entry.dismiss('parent');
              }
              isOwed = false;
            });
          }
        }
      },
      dismissWithParent() {
        if (isAsked) isOwed = true;
        else entry.dismiss('parent');
      },
    };
    const place = stack.entries.findIndex((each) => each.order > entry.order);
    if (place === -1) stack.entries.push(entry);
    else stack.entries.splice(place, 0, entry);
    stack.stopListening ??= listen(view, stack);
    current = { stack, entry };

    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Element | null;
      // Hidden by something around it, as the dialog it is in: no one left it.
      if (!next || !element.checkVisibility()) return;
      // A host stands for what takes focus in its root, and only the `focusin`
      // that comes next tells what that is.
      if (next.shadowRoot && !containsDeep(element, next)) {
        view.addEventListener('focusin', onFocusIn, {
          capture: true,
          once: true,
        });
      } else leave(next);
    };
    const onFocusIn = (event: FocusEvent) => {
      if (stack.entries.includes(entry)) {
        leave(event.composedPath()[0] as Element);
      }
    };
    const leave = (next: Element) => {
      if (containsDeep(element, next)) return;
      if (isInPersistentLayerBeside(stack.entries, entry, next)) return;
      if (!options.shouldCloseOnBlur?.(retarget(next, element))) return;
      const above = stack.entries.slice(stack.entries.indexOf(entry) + 1);
      if (above.some((layer) => containsDeep(layer.element, next))) return;
      entry.dismiss('blur');
    };

    element.addEventListener('focusout', onFocusOut);
    return () => {
      element.removeEventListener('focusout', onFocusOut);
      current = null;
      const index = stack.entries.indexOf(entry);
      const above = index === -1 ? [] : stack.entries.slice(index + 1);
      if (index !== -1) stack.entries.splice(index, 1);
      stack.onClosed?.forEach((tell) => tell(element));
      if (stack.entries.length === 0) {
        stack.pressed = null;
        // Not before a press it blocks has ended.
        stack.stopListening?.();
      }
      if (!isStopping || !options.isOpen()) order = 0;
      // Stopping or swapping elements while open closes no one.
      if (options.isOpen()) return;
      // A layer without a source (a dialog) closes only when it sits inside.
      for (const layer of above.reverse()) {
        if (!stack.entries.includes(layer)) continue;
        const source = layer.options.source?.() ?? null;
        if (
          containsDeep(element, layer.element) ||
          (source !== null && containsDeep(element, source))
        ) {
          layer.dismissWithParent();
        }
      }
    };
  };

  partEffect(ctx, options.part, open, options.isOpen);
  ctx.effect(() => {
    isStopping = false;
    if (!options.isOpen()) order = 0;
    return () => {
      isStopping = true;
    };
  });

  return {
    forgetOrder() {
      order = 0;
    },
    isClosingPress: () =>
      current?.stack.pressed?.includes(current.entry) ?? false,
  };
}

const noop = () => undefined;

/** Whether `element` is a popover shown in the top layer. */
function isOpenPopover(element: Element): element is HTMLElement {
  return 'showPopover' in element && element.matches(':popover-open');
}

/**
 * Whether a modal `<dialog>` is open in the document, or as one of the
 * window's layers inside a shadow root.
 */
function isModalDialogOpen(doc: Document, stack: Stack): boolean {
  return (
    doc.querySelector('dialog:modal') !== null ||
    stack.entries.some((entry) => entry.element.matches('dialog:modal'))
  );
}

/**
 * Shows a popover again, which moves it to the top of the top layer, and
 * keeps focus where it was: hiding sends focus inside the popover back to
 * where it was before the popover showed.
 */
function showAgain(element: HTMLElement): void {
  const doc = element.ownerDocument;
  const focused = deepActiveElement(doc);
  try {
    element.hidePopover();
    element.showPopover();
  } catch {
    // A `beforetoggle` listener took it out of the page meanwhile.
    return;
  }
  if (focused?.isConnected && focused !== deepActiveElement(doc)) {
    restoreFocus(focused as HTMLElement, { preventScroll: true });
  }
}

/** Shows `element` again if it is a manual popover in the top layer. */
function raise(element: Element, stack: Stack): void {
  if (!element.isConnected || !isOpenPopover(element)) return;
  // `showPopover()` on an auto popover would close the others.
  if (element.popover !== 'manual') return;
  if (isModalDialogOpen(element.ownerDocument, stack)) return;
  showAgain(element);
}

/**
 * Whether `opened` is a layer's popover that neither sits in a persistent
 * layer nor was opened from one, directly or through other layers (a menu
 * in a toast, or its submenu, stays above the toast). Popovers no layer
 * owns are left alone: one that shows itself again to stay on top, as an
 * extension's may, would race the persistent layers forever.
 */
function isLayerPopover(stack: Stack, opened: Element): boolean {
  if (isInPersistentLayer(opened)) return false;
  const entry = stack.entries.findLast(
    (candidate) =>
      candidate.element === opened ||
      containsDeep(candidate.element, opened) ||
      containsDeep(opened, candidate.element),
  );
  return (
    !!entry &&
    !anchorsOf(stack.entries, entry).some((anchor) =>
      isInPersistentLayer(anchor),
    )
  );
}

/** Documents that raise persistent layers, with how many bindings each. */
const raising = new WeakMap<Document, { count: number; stop(): void }>();

/**
 * Shows the window's persistent layers again, in the order they were bound,
 * above each popover a layer opens in `doc`. One listener per document,
 * counted by binding. Returns the function that lets go of it.
 */
function raiseAbovePopovers(doc: Document, view: Window): () => void {
  let entry = raising.get(doc);
  if (!entry) {
    const stack = stackFor(view);
    const onBeforeToggle = (event: Event) => {
      const opened = event.target as Element | null;
      if ((event as ToggleEvent).newState !== 'open' || !opened) return;
      // `beforetoggle` comes before the popover is shown; it is by then.
      queueMicrotask(() => {
        if (!isOpenPopover(opened) || !isLayerPopover(stack, opened)) return;
        for (const layer of persistentLayersIn(view)) raise(layer, stack);
      });
    };
    // `beforetoggle` doesn't bubble, so the document hears it while
    // capturing. It doesn't leave a shadow root either: a popover opened
    // inside one raises nothing.
    doc.addEventListener('beforetoggle', onBeforeToggle, true);
    entry = {
      count: 0,
      stop: () => doc.removeEventListener('beforetoggle', onBeforeToggle, true),
    };
    raising.set(doc, entry);
  }
  const current = entry;
  current.count += 1;
  let isHeld = true;
  return () => {
    if (!isHeld) return;
    isHeld = false;
    current.count -= 1;
    if (current.count > 0) return;
    current.stop();
    raising.delete(doc);
  };
}

/**
 * Keeps `element` live above every layer, as a toast region must (owner,
 * 2026-12-08, #362): a press in it closes no layer and is never blocked,
 * focus may move into it, and hiding outside a modal leaves it exposed.
 * While it is shown as a manual popover, it goes back above each popover a
 * layer opens. Returns the function that undoes it.
 */
export function bindPersistentLayer(element: Element): () => void {
  const view = element.ownerDocument.defaultView;
  if (!view) return noop;
  const registry = persistentLayerRegistry(view);
  const isFirst = !registry.has(element);
  registry.set(element, (registry.get(element) ?? 0) + 1);
  const conceal = exposePersistentLayer(element);
  const stopRaising = raiseAbovePopovers(element.ownerDocument, view);
  // Bound while a layer's popover is open: go above it now.
  const stack = stackFor(view);
  if (
    isFirst &&
    stack.entries.some(
      (entry) =>
        isOpenPopover(entry.element) && isLayerPopover(stack, entry.element),
    )
  ) {
    raise(element, stack);
  }

  let isBound = true;
  return () => {
    if (!isBound) return;
    isBound = false;
    stopRaising();
    const count = (registry.get(element) ?? 1) - 1;
    if (count > 0) {
      registry.set(element, count);
      return;
    }
    registry.delete(element);
    conceal();
  };
}
