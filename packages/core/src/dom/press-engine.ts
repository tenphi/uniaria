/*
 * Portions adapted from React Spectrum (usePress.ts):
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
 * The one press engine behind `createPress` and `createItemPress`
 * (`press.ts` describes the behavior): one press at a time, on one part or
 * on any item of a collection, found by the key its handlers get.
 *
 * It holds what every press needs: pointers, virtual clicks, focus, nested
 * pressables and the click a release waits for. Keys (`press-keys.ts`) and
 * long press (`press-hold.ts`) plug into it, so a list that handles its own
 * keys doesn't bundle them, and Button bundles no long press: Menu gives its
 * trigger one.
 */

import { isConsumedClick } from './consumed-click';
import { focusFromPress } from './focusable';
import type { PressEvent, PointerType } from './press';
import type { PressHold } from './press-hold';
import type { PressKeys } from './press-keys';
import { hiddenRootOf } from './shadow';
import { disableTextSelection, restoreTextSelection } from './text-selection';
import type { DomSharedHandlers, InteractionContext } from './types';
import { isVirtualClick } from './virtual-click';
import type { Cell } from '../runtime';

type PressCallback =
  | 'onPressStart'
  | 'onPressEnd'
  | 'onPress'
  | 'onLongPressStart'
  | 'onLongPressEnd'
  | 'onLongPress';

/** What to call for an event, if anything; asked again for each event. */
export type PressListener = (
  name: PressCallback,
) => ((event: PressEvent, key: string) => void) | undefined;

export interface PressEngineOptions {
  /** What is pressed, by key: an item's element, or the one part's. */
  element(key: string): HTMLElement | null;
  isDisabled(key: string): boolean;
  shouldPreventFocusOnPress?: (() => boolean) | undefined;
  readonly listener: PressListener;
  /** Runs an effect on every element pressed here, as each attaches. */
  onElement(effect: (element: HTMLElement) => (() => void) | undefined): void;
}

/** What is pressed, and by what. */
export interface PressSource {
  /** The item's key, or `''` for a single part. */
  readonly key: string;
  readonly target: HTMLElement;
  readonly pointerType: PointerType;
  readonly pointerId?: number;
  /** The key of a keyboard press. */
  readonly pressKey?: string;
  /** The keydown, when Meta was held on a Mac (see `press-keys.ts`). */
  readonly metaKeyDown?: KeyboardEvent;
}

export interface ActivePress extends PressSource {
  /** The pointer is over the target. */
  isOver: boolean;
  /** Released over the target; `press` fires on the click that follows. */
  isAwaitingClick: boolean;
}

export interface PressEngine {
  readonly ctx: InteractionContext;
  readonly options: PressEngineOptions;
  /** Plugged in by `createPressKeys()` and `createPressHold()`. */
  keys?: PressKeys;
  hold?: PressHold;
  /** What is pressed while releasing now would activate it. */
  readonly pressedKey: Cell<string | null>;
  active(): ActivePress | null;
  /** The element pressed: the one rendered now, else the one it began on. */
  targetOf(press: PressSource): HTMLElement;
  begin(press: PressSource, event: Event): void;
  /** Ends the press: `pressend` if still pressed, then `press`. */
  finish(shouldActivate: boolean, event?: Event): void;
  /** Forgets the press, reporting nothing but the end of a long press. */
  drop(event?: Event): void;
  /** Calls who listens, the engine's own `listener` unless given. */
  report(
    name: PressCallback,
    press: PressSource,
    event?: Event,
    listener?: PressListener,
  ): void;
  /**
   * Listens on the document of `target` until the press ends. When a closed
   * shadow root hides `target` from there, its own root listens first, which
   * sees the whole path of what happens in it.
   */
  listen<K extends keyof DocumentEventMap>(
    target: Element,
    type: K,
    listener: (event: DocumentEventMap[K]) => void,
    isCapture?: boolean,
  ): void;
  /**
   * The element whose text a touch keeps unselectable, now the caller's to
   * restore: a long press ends the press before the finger lifts.
   */
  takeUnselectable(): HTMLElement | null;
  /** For the part, or for every item part: a part has no key. */
  readonly handlers: DomSharedHandlers;
}

/**
 * `manipulation` is equivalent, but it stops Safari from sending
 * `pointercancel` when a scroll takes over (WebKit bug 240917).
 */
const TOUCH_ACTION = 'pan-x pan-y pinch-zoom';

/** iOS and Android drop the click after a long press; wait this long for it. */
const CLICK_TIMEOUT = 80;

/** Firefox's `mozInputSource` for an event a key caused. */
const MOZ_SOURCE_KEYBOARD = 6;

const PRESSABLES = Symbol.for('@uniaria/pressables/v1');

type PressableWindow = Window & { [PRESSABLES]?: WeakSet<Element> };

/** Every pressable element in a window, shared by copies of UniAria. */
function pressablesFor(view: Window): WeakSet<Element> {
  return ((view as PressableWindow)[PRESSABLES] ??= new WeakSet());
}

/** Per window, the pressables that joined since a pointer last went down. */
const newcomers = new WeakMap<Window, WeakSet<Element>>();

/** Joins the window's pressables, until the returned function is called. */
export function joinPressables(target: Element): (() => void) | undefined {
  const view = target.ownerDocument.defaultView;
  if (!view) return;
  if (!newcomers.has(view)) {
    const clear = () => newcomers.set(view, new WeakSet());
    clear();
    // Stays for the window's life, as the modality tracker's listeners do.
    view.addEventListener('pointerdown', clear, true);
  }
  const pressables = pressablesFor(view);
  pressables.add(target);
  newcomers.get(view)!.add(target);
  return () => pressables.delete(target);
}

/**
 * Makes an element pressable, until the returned function is called: it
 * joins the pressables for nesting, and gets the one behavioral style
 * UniAria ships (Button spec, resolved question 4): no double-tap zoom
 * delay, and a scroll cancels the press. An inline value the consumer set
 * wins.
 */
export function preparePressable(target: HTMLElement): () => void {
  const leavePressables = joinPressables(target);
  const hasOwnTouchAction = target.style.touchAction !== '';
  if (!hasOwnTouchAction) target.style.touchAction = TOUCH_ACTION;
  return () => {
    leavePressables?.();
    if (!hasOwnTouchAction && target.style.touchAction === TOUCH_ACTION) {
      target.style.removeProperty('touch-action');
    }
  };
}

/**
 * The click ends a pointer press that began before `target` was a
 * pressable. A click a script makes up proves no press, and Firefox gives
 * the one Enter causes on a link a pointer's `detail`.
 */
function isEarlierPress(event: MouseEvent, target: Element): boolean {
  const view = target.ownerDocument.defaultView;
  const { mozInputSource } = event as MouseEvent & { mozInputSource?: number };
  return (
    event.isTrusted &&
    !isVirtualClick(event) &&
    mozInputSource !== MOZ_SOURCE_KEYBOARD &&
    view !== null &&
    newcomers.get(view)?.has(target) === true
  );
}

/** The pointer behind a click; Safari's older clicks don't say. */
function pointerTypeOf(event: MouseEvent): PointerType {
  return ((event as PointerEvent).pointerType || 'mouse') as PointerType;
}

/**
 * The event happened inside `target` and not inside a pressable nested in
 * it, which handles the event itself.
 */
export function isOwnEvent(event: Event, target: HTMLElement): boolean {
  const view = target.ownerDocument.defaultView;
  const pressables = view ? pressablesFor(view) : null;
  let node = event.target as Node | null;
  for (; node && node !== target; node = node.parentNode) {
    if (pressables?.has(node as Element)) return false;
  }
  return node === target;
}

/**
 * The event happened on or inside `element`, for a listener anywhere: a
 * document listener sees an event from inside a shadow root as its host's,
 * so `contains()` on its target misses it.
 */
export function isInside(event: Event, element: Element): boolean {
  return event.composedPath().includes(element);
}

/**
 * The primary button came up while another one is still down (a chord):
 * that fires `pointermove`, not `pointerup`, and its click comes all the
 * same.
 */
function isChordRelease(event: PointerEvent): boolean {
  return event.button === 0 && event.buttons !== 0 && !(event.buttons & 1);
}

/**
 * Waits for the click a release over `target` causes, which activates the
 * press. A click the page stops before it reaches the part (a listener
 * between them calls `stopPropagation`) still passes the document's
 * capture phase: then the press ends without activating, as in React Aria,
 * rather than clicking a second time. Only a release that causes no click
 * at all (iOS and Android after a long touch) clicks the target here.
 * Returns the function that stops waiting.
 */
function awaitClick(
  target: HTMLElement,
  isWaiting: () => boolean,
  cancel: () => void,
): () => void {
  const doc = target.ownerDocument;
  let hasClicked = false;
  const onClick = () => {
    hasClicked = true;
  };
  doc.addEventListener('click', onClick, true);
  const timer = setTimeout(() => {
    doc.removeEventListener('click', onClick, true);
    if (!isWaiting()) return;
    if (hasClicked) cancel();
    else target.click();
  }, CLICK_TIMEOUT);
  return () => {
    clearTimeout(timer);
    doc.removeEventListener('click', onClick, true);
  };
}

/**
 * A touch focuses only as it is released over the target, as iOS does
 * natively: focusing as it goes down would blur a focused text field, and
 * close its keyboard, for a touch that turns into a scroll.
 */
function shouldFocusOnRelease(pointerType: string): boolean {
  return pointerType === 'touch';
}

function pressEvent(
  type: PressEvent['type'],
  target: HTMLElement,
  pointerType: PointerType,
  source?: Event,
): PressEvent {
  const rect = target.getBoundingClientRect();
  const input = source as (MouseEvent & KeyboardEvent) | undefined;
  const hasPosition =
    pointerType !== 'keyboard' &&
    pointerType !== 'virtual' &&
    input !== undefined &&
    'clientX' in input;
  return {
    type,
    pointerType,
    target,
    shiftKey: input?.shiftKey ?? false,
    ctrlKey: input?.ctrlKey ?? false,
    metaKey: input?.metaKey ?? false,
    altKey: input?.altKey ?? false,
    ...(pointerType === 'keyboard' && input?.key !== undefined
      ? { key: input.key }
      : {}),
    x: hasPosition ? input.clientX - rect.left : rect.width / 2,
    y: hasPosition ? input.clientY - rect.top : rect.height / 2,
  };
}

export function createPressEngine(
  ctx: InteractionContext,
  options: PressEngineOptions,
): PressEngine {
  const pressedKey = ctx.state<string | null>(null);
  let active: ActivePress | null = null;
  const listeners: (() => void)[] = [];
  let stopAwaitingClick: (() => void) | undefined;
  // The element whose text selection a touch press turned off.
  let unselectable: HTMLElement | null = null;

  const targetOf = (press: PressSource) =>
    options.element(press.key) ?? press.target;

  const report: PressEngine['report'] = (
    name,
    press,
    event,
    listener = options.listener,
  ) => {
    listener(name)?.(
      pressEvent(
        // `onLongPress` hears `longpress`.
        name.slice(2).toLowerCase() as PressEvent['type'],
        targetOf(press),
        press.pointerType,
        event,
      ),
      press.key,
    );
  };

  /** Focuses the target as a pointer press does, unless focus is to stay. */
  const focusOnPress = (target: HTMLElement) => {
    if (options.shouldPreventFocusOnPress?.()) return;
    if (target.ownerDocument.activeElement !== target) focusFromPress(target);
  };

  const stopListening = () => {
    for (const remove of listeners.splice(0)) remove();
  };

  const listen: PressEngine['listen'] = (target, type, listener, isCapture) => {
    // Document listeners run outside part handlers, so batch them here.
    const batched = ((event: DocumentEventMap[typeof type]) =>
      ctx.batch(() => listener(event))) as EventListener;
    const add = (place: Node, isCapturing?: boolean) => {
      place.addEventListener(type, batched, isCapturing);
      listeners.push(() =>
        place.removeEventListener(type, batched, isCapturing),
      );
    };
    const hidden = hiddenRootOf(target);
    if (hidden) add(hidden, isCapture);
    // After that root, so not while capturing.
    add(target.ownerDocument, hidden ? false : isCapture);
  };

  const drop = (event?: Event) => {
    stopListening();
    engine.hold?.end(event);
    stopAwaitingClick?.();
    stopAwaitingClick = undefined;
    active = null;
    if (unselectable) restoreTextSelection(unselectable);
    unselectable = null;
  };

  const begin = (press: PressSource, event: Event) => {
    // A press right after a long press keeps its own click.
    engine.hold?.release();
    active = { ...press, isOver: true, isAwaitingClick: false };
    pressedKey.set(press.key);
    report('onPressStart', press, event);
    engine.hold?.start(event);
  };

  const finish = (shouldActivate: boolean, event?: Event) => {
    const current = active;
    if (!current) return;
    drop(event);
    engine.hold?.release();
    if (pressedKey.get() !== null) {
      pressedKey.set(null);
      report('onPressEnd', current, event);
    }
    if (shouldActivate) report('onPress', current, event);
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.pointerId) return;
    if (event.button !== 0) return;
    engine.hold?.end(event);
    const target = targetOf(active);
    if (active.isOver && isInside(event, target)) {
      if (shouldFocusOnRelease(active.pointerType)) focusOnPress(target);
      // Activate on the click that follows, so `press` lines up with native
      // click semantics (`awaitClick`).
      stopListening();
      active.isAwaitingClick = true;
      stopAwaitingClick = awaitClick(
        target,
        () => active?.isAwaitingClick === true,
        () => ctx.batch(() => finish(false)),
      );
    } else {
      finish(false, event);
    }
  };

  // Its `pointerup` would come with another button, once every button is
  // up, after the click.
  const onPointerMove = (event: PointerEvent) => {
    if (isChordRelease(event)) onPointerUp(event);
  };

  const onPointerCancel = (event: PointerEvent) => {
    if (active && event.pointerId === active.pointerId) finish(false, event);
  };

  /** The active press, when the pointer of `event` holds it on this item. */
  const heldBy = (event: PointerEvent, key: string) =>
    active?.key === key &&
    active.pointerId === event.pointerId &&
    !active.isAwaitingClick
      ? active
      : null;

  // Becoming disabled cancels the press; leaving the document drops it.
  ctx.watch(
    () => active !== null && options.isDisabled(active.key),
    (isDisabled) => {
      if (isDisabled) finish(false);
    },
  );
  ctx.effect(() => () => {
    // Stopping reports nothing.
    engine.hold?.abandon();
    drop();
    engine.keys?.forget();
    pressedKey.set(null);
  });

  const engine: PressEngine = {
    ctx,
    options,
    pressedKey,
    active: () => active,
    targetOf,
    begin,
    finish,
    drop,
    report,
    listen,
    takeUnselectable() {
      const taken = unselectable;
      unselectable = null;
      return taken;
    },
    handlers: {
      pointerdown(event, key = '') {
        const target = options.element(key);
        if (!target || event.button !== 0 || !isOwnEvent(event, target)) {
          return;
        }
        engine.keys?.forget();
        if (options.isDisabled(key) || active) return;
        if (!shouldFocusOnRelease(event.pointerType)) focusOnPress(target);
        // Touch pointers are captured by the element they start on; release
        // the capture so leaving the target fires pointerleave.
        const origin = event.target as Element;
        if (origin.hasPointerCapture?.(event.pointerId)) {
          origin.releasePointerCapture(event.pointerId);
        }
        // A long press would select the label and the text around it.
        if (event.pointerType === 'touch') {
          disableTextSelection(target);
          unselectable = target;
        }
        const pointerType = (event.pointerType || 'mouse') as PointerType;
        const { pointerId } = event;
        begin({ key, target, pointerType, pointerId }, event);
        listen(target, 'pointerup', onPointerUp);
        listen(target, 'pointermove', onPointerMove);
        listen(target, 'pointercancel', onPointerCancel);
      },
      mousedown(event, key = '') {
        const target = options.element(key);
        if (!target || !isOwnEvent(event, target)) return;
        if (event.button === 0 && options.shouldPreventFocusOnPress?.()) {
          event.preventDefault();
        }
      },
      pointerenter(event, key = '') {
        const press = heldBy(event, key);
        if (!press || press.isOver) return;
        press.isOver = true;
        pressedKey.set(key);
        report('onPressStart', press, event);
        engine.hold?.start(event);
      },
      pointerleave(event, key = '') {
        const press = heldBy(event, key);
        if (!press?.isOver) return;
        press.isOver = false;
        engine.hold?.end(event);
        pressedKey.set(null);
        report('onPressEnd', press, event);
      },
      dragstart(_event, key = '') {
        // Safari sends no pointercancel when a drag takes over.
        if (active?.key === key) finish(false);
      },
      click(event, key = '') {
        const target = options.element(key);
        if (!target || !isOwnEvent(event, target)) return;
        if (isConsumedClick(event)) {
          // A long touch that opened a context menu (`consumed-click.ts`).
          event.preventDefault();
          finish(false, event);
          return;
        }
        if (engine.hold?.takesClick(event)) return;
        if (engine.keys?.takesClick(event, target)) return;
        if (options.isDisabled(key)) {
          event.preventDefault();
          return;
        }
        if (active) {
          // A keyboard press ignores the native click it causes (Enter on
          // links and submit buttons); a pointer press activates on its
          // click.
          if (active.key === key && active.isAwaitingClick) finish(true, event);
          return;
        }
        if (isVirtualClick(event)) {
          begin({ key, target, pointerType: 'virtual' }, event);
          finish(true, event);
        } else if (isEarlierPress(event, target)) {
          focusOnPress(target);
          begin({ key, target, pointerType: pointerTypeOf(event) }, event);
          finish(true, event);
        }
      },
    },
  };
  return engine;
}
