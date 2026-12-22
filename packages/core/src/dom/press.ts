/*
 * Portions adapted from React Spectrum (usePress.ts, isVirtualEvent.ts):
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
 * Press: one `press` event for mouse, pen, keyboard and screen-reader clicks
 * (Button spec → Keyboard, Pointer and touch). Modelled on React Aria's
 * `usePress` (`references/react-spectrum/packages/react-aria/src/interactions/usePress.ts`).
 *
 * Covers keyboard, mouse, pen and touch pointers, virtual clicks, disabled
 * behavior, `touch-action`, text-selection suppression during touch presses
 * and nested pressables.
 *
 * Focus (owner, 2026-12-07, #266): a mouse or pen press focuses the part
 * as it goes down, as a native button does; a touch only as it is
 * released over the part, as iOS focuses natively, so a touch that turns
 * into a scroll, or is cancelled, leaves a focused text field alone.
 *
 * A release activates on the click that follows it. A click stopped before
 * it reaches the part ends the press without `press`, as in React Aria;
 * only a release with no click at all is clicked again (`awaitClick`). The
 * primary button coming up while another is held (a chord) releases too.
 * The document hears releases and keyups, and sees one from inside a shadow
 * root as its host's, so the event's composed path says whether it was on
 * the part.
 *
 * A press can start before the part is one, as when it loads UniAria: its
 * `pointerdown` went unseen, so its click does the whole press
 * (`isEarlierPress`).
 *
 * Nested pressables: only the innermost one handles a press. UniAria can't stop
 * propagation, and both adapters hand an event to every part on its path
 * (React's listeners on each element, the element adapter's delegation from
 * the root), so every pressable element joins a per-window registry
 * (`Symbol.for`) and a pressable ignores events whose target sits inside a
 * nearer one. That works in any order. An item press given its `part`
 * registers each item element as it attaches, so an item part pressed
 * inside another (a tag's remove button, a menu item's inline action)
 * presses only itself (TagGroup spec, Changes outside this spec).
 *
 * Native controls nested in the part (a link, a button, an `<input>`, a
 * `<select>`, a `<textarea>`, a `<summary>`, editable content) keep their
 * own Enter and Space (decided 2026-12-07): the part neither prevents the
 * key's default nor presses, and the click the control's activation causes,
 * which has no pointer behind it, doesn't press the part either. React Aria
 * leaves the default alone too but still presses the part. A pointer press
 * on such a control still presses the part.
 *
 * Links (owner, 2026-12-07, #266), as in React Aria: Enter on an
 * `<a href>` part keeps its default, so the browser follows the link,
 * modifiers included, whatever its role. A role that makes Space press it
 * too (`role="button"`, a menu item) opens it on Space's release through
 * the anchor's own click (`openLink`), since browsers follow a link on
 * Enter alone.
 *
 * Order on activation: `pressstart`, `pressend`, `press`. A cancelled press
 * fires `pressstart` and `pressend` only.
 *
 * Long press (issue #116, React Aria's `useLongPress`): with `onLongPress`,
 * a mouse, pen or touch press held over the target for `longPressDelay`
 * (500 ms) ends without `press`: `pressstart`, `pressend`, `longpress`. The
 * click its release causes is prevented, so a link doesn't follow, and a
 * touch opens no context menu, and the target takes focus. Leaving the
 * target restarts the wait. `onLongPressStart` and `onLongPressEnd` bracket
 * each wait, as in React Aria, for a hold affordance;
 * `longPressPointerTypes` narrows the pointers, as React Aria's menu
 * trigger takes touch only. A screen reader never long presses, and a key
 * only when `longPressPointerTypes` names `keyboard`: a hold-to-confirm
 * button, as UI SDK's `bindHold`, which holding Space or Enter confirms.
 * React Aria leaves keys out, since a menu has the context-menu key; a
 * link or a submit button never holds from a key, since the browser acts
 * on its keydown. After a key's long press, its repeats and its keyup are
 * swallowed, so neither presses nor clicks. Otherwise the definition offers
 * another way to the same action and describes it: `longPressDescription()`
 * is a hidden description the part names through `descriptionId()` while
 * long press is enabled, left off while the user is on a keyboard unless
 * keys hold too (`createDescription`). `isHolding()` and `isHeld()` give a
 * hold affordance its state (UI SDK's `data-holding` and `data-held`).
 */

import { isConsumedClick } from './consumed-click';
import { createDescription } from './description';
import { focusFromPress, isFocusable } from './focusable';
import { isAnchorLink, openLink } from './link';
import { isMac } from './platform';
import { disableTextSelection, restoreTextSelection } from './text-selection';
import type {
  DomHandlers,
  InteractionContext,
  ItemInteractionContext,
} from './types';
import { partEffect, partElement } from './types';
import { isVirtualClick } from './virtual-click';

export { isVirtualClick };

export type PointerType = 'mouse' | 'pen' | 'touch' | 'keyboard' | 'virtual';

export interface PressEvent {
  readonly type:
    | 'pressstart'
    | 'pressend'
    | 'press'
    | 'longpressstart'
    | 'longpressend'
    | 'longpress';
  readonly pointerType: PointerType;
  /** The pressable part. */
  readonly target: Element;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  /** Keyboard presses only. */
  readonly key?: string;
  /** Relative to the target; its centre when the press has no coordinates. */
  readonly x: number;
  readonly y: number;
}

export interface PressOptions {
  /** The pressable part. */
  readonly part: string;
  isDisabled(): boolean;
  /**
   * A pointer press leaves focus where it was. Otherwise a mouse or pen
   * press focuses the part as it goes down, and a touch as it is released
   * over it.
   */
  shouldPreventFocusOnPress?(): boolean;
  onPressStart?(event: PressEvent): void;
  onPressEnd?(event: PressEvent): void;
  onPress?(event: PressEvent): void;
  /**
   * A mouse, pen or touch press held over the target for `longPressDelay`
   * (and a key's, when `longPressPointerTypes` names `keyboard`): the press
   * ends without `press`, and its click does nothing.
   */
  onLongPress?(event: PressEvent): void;
  /**
   * The wait for a long press started: a pointer that can long press went
   * down on the target, or came back over it. Only with `onLongPress`.
   */
  onLongPressStart?(event: PressEvent): void;
  /**
   * The wait ended: the long press fired, or the press ended, left the
   * target or moved away before it did.
   */
  onLongPressEnd?(event: PressEvent): void;
  /** Milliseconds a press is held before it is a long press; 500. */
  readonly longPressDelay?: number;
  /**
   * The pointers that long press; mouse, pen and touch. React Aria's menu
   * trigger takes touch only, so a slow mouse click stays a click.
   * `keyboard` lets Space and Enter hold too, for a hold-to-confirm button
   * a keyboard user must reach; never on a link or a submit button.
   */
  readonly longPressPointerTypes?: readonly (
    'mouse' | 'pen' | 'touch' | 'keyboard'
  )[];
  /**
   * Tells assistive technology a long press is there, such as "Long press
   * to open the menu" (React Aria's `accessibilityDescription`): a hidden
   * element `descriptionId()` names while long press is enabled, except
   * while the last input was a keyboard.
   */
  longPressDescription?(): string | undefined;
}

export interface Press {
  /** A press is active and releasing now would activate. */
  isPressed(): boolean;
  /**
   * Waiting for a long press: held by a pointer or key that long presses,
   * not yet for `longPressDelay`. A hold-to-confirm fill runs while it is
   * (UI SDK's `data-holding`).
   */
  isHolding(): boolean;
  /**
   * A long press fired and its pointer or key isn't released yet (UI SDK's
   * `data-held`).
   */
  isHeld(): boolean;
  /** Handlers for the pressable part. */
  readonly handlers: DomHandlers;
  /**
   * The id of the long press description for the part's
   * `aria-describedby`, joined with any other ids it names; `undefined`
   * without one.
   */
  descriptionId(): string | undefined;
}

interface Active {
  readonly pointerType: PointerType;
  readonly pointerId?: number;
  readonly key?: string;
  /** The keydown, when Meta was held on a Mac (see `onKeyUp`). */
  readonly metaKeyDown?: KeyboardEvent;
  /** The pointer is over the target. */
  isOver: boolean;
  /** Released over the target; `press` fires on the click that follows. */
  isAwaitingClick: boolean;
}

/**
 * `manipulation` is equivalent, but it stops Safari from sending
 * `pointercancel` when a scroll takes over (WebKit bug 240917).
 */
const TOUCH_ACTION = 'pan-x pan-y pinch-zoom';
const TOUCH_CALLOUT = '-webkit-touch-callout';

/** iOS and Android drop the click after a long press; wait this long for it. */
const CLICK_TIMEOUT = 80;

const LONG_PRESS_DELAY = 500;

/**
 * After a long press, how long the click or context menu its release may
 * cause is still prevented (React Aria's 100 ms).
 */
const LONG_PRESS_LINGER = 100;
/**
 * Pixels a pointer may move before a long press is off (UI Kit's and UI
 * SDK's 10), for parts whose `touch-action: none` means no `pointercancel`
 * ends the press when a finger drags.
 */
const LONG_PRESS_TOLERANCE = 10;
const LONG_PRESS_POINTERS = ['mouse', 'pen', 'touch'] as const;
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
function joinPressables(target: Element): (() => void) | undefined {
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
function isOwnEvent(event: Event, target: HTMLElement): boolean {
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
function isInside(event: Event, element: Element): boolean {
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

function isMacElement(element: Element): boolean {
  const view = element.ownerDocument.defaultView;
  return view !== null && isMac(view);
}

function isLink(element: Element): boolean {
  const role = element.getAttribute('role');
  return (
    role === 'link' ||
    (!role && element.localName === 'a' && element.hasAttribute('href'))
  );
}

/** Enter and Space press buttons; links take only Enter, text fields neither. */
function isPressKey(event: KeyboardEvent, element: HTMLElement): boolean {
  if (event.key !== 'Enter' && event.key !== ' ') return false;
  if (element.localName === 'textarea' || element.isContentEditable) {
    return false;
  }
  if (element.localName === 'input') {
    const { type } = element as HTMLInputElement;
    const isTextField = !['button', 'submit', 'reset', 'image'].includes(type);
    if (isTextField) return false;
  }
  return !isLink(element) || event.key === 'Enter';
}

/**
 * Where a key or a click inside the part came from: `composedPath()[0]`,
 * which reaches into shadow roots, as `event.target` at the part doesn't.
 */
function originOf(event: Event): EventTarget | null {
  return event.composedPath?.()[0] ?? event.target;
}

/**
 * A native control inside `part`, not the part itself, that acts on Enter
 * or Space on its own: a link, a button, an `<input>` (a checkbox, a text
 * field), a `<select>`, a `<textarea>`, a `<summary>` or editable content.
 */
function isNestedControl(origin: EventTarget | null, part: Element): boolean {
  const element = origin as HTMLElement | null;
  if (!element || element === part || typeof element.localName !== 'string') {
    return false;
  }
  if (element.isContentEditable) return true;
  switch (element.localName) {
    case 'button':
    case 'input':
    case 'select':
    case 'textarea':
    case 'summary':
      return true;
    case 'a':
    case 'area':
      return element.hasAttribute('href');
    default:
      return false;
  }
}

/**
 * Where the browser's own activation does something UniAria can't do itself
 * (submit, reset, follow a link), keyboard events are left alone and the
 * native click that follows is ignored. Everywhere else the native activation
 * is prevented. An `<a href>` is a link here whatever its role.
 */
function hasNativeActivation(element: HTMLElement): boolean {
  if (isLink(element) || isAnchorLink(element)) return true;
  if (element.localName !== 'button' && element.localName !== 'input') {
    return false;
  }
  return ['submit', 'reset', 'image'].includes(
    (element as HTMLButtonElement).type,
  );
}

/**
 * The browser acts on this key itself: Enter on a link, and either key on
 * a submit or reset button. Space on an `<a href>` whose role makes it
 * press only scrolls the page, so the part takes it.
 */
function isNativeActivationKey(
  event: KeyboardEvent,
  element: HTMLElement,
): boolean {
  if (isAnchorLink(element)) return event.key === 'Enter';
  return hasNativeActivation(element);
}

/**
 * `createPress()` without the long press description, for a definition whose
 * long press, if any, a composing one gives: Button (#457). The description
 * is a state, two watchers and an effect on every button, for Menu's trigger
 * alone, which makes its own.
 */
export function createPlainPress(
  ctx: InteractionContext,
  options: PressOptions,
): Omit<Press, 'descriptionId'> {
  const isPressed = ctx.state(false);
  const isHolding = ctx.state(false);
  const isHeld = ctx.state(false);
  const longPressTypes: readonly PointerType[] =
    options.longPressPointerTypes ?? LONG_PRESS_POINTERS;
  /** The key a long press fired from, swallowed until it comes up. */
  let heldKey: string | null = null;
  let active: Active | null = null;
  let shouldIgnoreClick = false;
  const listeners: (() => void)[] = [];
  let stopAwaitingClick: (() => void) | undefined;
  // The element whose text selection a touch press turned off.
  let unselectable: HTMLElement | null = null;
  let longPressTimer: ReturnType<typeof setTimeout> | undefined;
  /** The pointer waiting for a long press, between its start and end. */
  let waiting: PointerType | null = null;
  let stopWatchingHold: (() => void) | undefined;
  // From a touch press to just after the release of a long press: what
  // prevents the context menu and the click.
  const lingering: (() => void)[] = [];
  let shouldPreventClick = false;
  /**
   * A control inside the part whose Enter or Space was left to it, until
   * just after that key comes up: the click its activation causes is the
   * control's. Firefox gives the click Enter causes on a link a `detail`
   * of 1, so `isVirtualClick` misses it.
   */
  let controlKey: EventTarget | null = null;
  let forgetControlKey: (() => void) | undefined;

  const element = () => partElement(ctx, options.part);

  /** Focuses the part as a pointer press does, unless it leaves focus be. */
  const focusOnPress = (target: HTMLElement) => {
    if (options.shouldPreventFocusOnPress?.()) return;
    if (target.ownerDocument.activeElement !== target) focusFromPress(target);
  };

  const leaveToControl = (control: EventTarget, key: string, doc: Document) => {
    forgetControlKey?.();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== key) return;
      doc.removeEventListener('keyup', onKeyUp, true);
      // Space clicks in the keyup's default action, after its listeners.
      timer = setTimeout(forget);
    };
    const forget = () => {
      clearTimeout(timer);
      doc.removeEventListener('keyup', onKeyUp, true);
      if (forgetControlKey !== forget) return;
      controlKey = null;
      forgetControlKey = undefined;
    };
    doc.addEventListener('keyup', onKeyUp, true);
    controlKey = control;
    forgetControlKey = forget;
  };

  const removeListeners = () => {
    for (const remove of listeners.splice(0)) remove();
  };

  const stopLongPress = (source?: Event) => {
    clearTimeout(longPressTimer);
    longPressTimer = undefined;
    stopWatchingHold?.();
    stopWatchingHold = undefined;
    const pointerType = waiting;
    waiting = null;
    isHolding.set(false);
    if (pointerType === null || !element()) return;
    options.onLongPressEnd?.(pressEvent('longpressend', pointerType, source));
  };

  const stopLingering = () => {
    for (const remove of lingering.splice(0)) remove();
    shouldPreventClick = false;
    heldKey = null;
    isHeld.set(false);
  };

  const reset = (source?: Event) => {
    removeListeners();
    stopLongPress(source);
    stopAwaitingClick?.();
    stopAwaitingClick = undefined;
    active = null;
    if (unselectable) restoreTextSelection(unselectable);
    unselectable = null;
  };

  const listen = <K extends keyof DocumentEventMap>(
    doc: Document,
    type: K,
    listener: (event: DocumentEventMap[K]) => void,
    isCapture: boolean,
  ) => {
    // Document listeners run outside part handlers, so batch them here.
    const batched = (event: DocumentEventMap[K]) =>
      ctx.batch(() => listener(event));
    doc.addEventListener(type, batched, isCapture);
    listeners.push(() => doc.removeEventListener(type, batched, isCapture));
  };

  const pressEvent = (
    type: PressEvent['type'],
    pointerType: PointerType,
    source?: Event,
  ): PressEvent => {
    const target = element()!;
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
  };

  /** A long press: the press ends without `press`, and its click is prevented. */
  const longPress = (source: Event) => {
    const current = active;
    const target = element();
    if (!current || !current.isOver || !target) return;
    // Text stays unselectable until the finger lifts, as in UI Kit: the
    // press ends here, but the touch goes on.
    const held = unselectable;
    unselectable = null;
    reset(source);
    if (held) lingering.push(() => restoreTextSelection(held));
    // What a long press opens takes focus from the target, as in React
    // Aria, even when a press leaves focus alone: a touch focuses only on
    // release.
    if (target.ownerDocument.activeElement !== target && isFocusable(target)) {
      if (current.pointerType === 'keyboard') {
        target.focus({ preventScroll: true });
      } else focusFromPress(target);
    }
    isPressed.set(false);
    isHeld.set(true);
    options.onPressEnd?.(pressEvent('pressend', current.pointerType, source));
    const doc = target.ownerDocument;
    if (current.pointerType === 'keyboard') {
      holdKey(target, current.key!);
      options.onLongPress?.(pressEvent('longpress', 'keyboard', source));
      return;
    }
    shouldPreventClick = true;
    const onRelease = (event: PointerEvent) => {
      if (
        current.pointerId !== undefined &&
        event.pointerId !== current.pointerId
      ) {
        return;
      }
      doc.removeEventListener('pointerup', onRelease);
      doc.removeEventListener('pointercancel', onRelease);
      ctx.batch(() => isHeld.set(false));
      const timer = setTimeout(stopLingering, LONG_PRESS_LINGER);
      lingering.push(() => clearTimeout(timer));
    };
    doc.addEventListener('pointerup', onRelease);
    doc.addEventListener('pointercancel', onRelease);
    lingering.push(() => {
      doc.removeEventListener('pointerup', onRelease);
      doc.removeEventListener('pointercancel', onRelease);
    });
    options.onLongPress?.(pressEvent('longpress', current.pointerType, source));
  };

  /**
   * Swallows the key a long press fired from until it comes up: Enter's
   * repeats and Space's keyup would press or click again (UI SDK's
   * `swallowKey`). Focus leaving gives up waiting for it.
   */
  const holdKey = (target: HTMLElement, key: string) => {
    heldKey = key;
    const doc = target.ownerDocument;
    const release = () => {
      doc.removeEventListener('keyup', onKeyUpHeld, true);
      target.removeEventListener('blur', onBlur);
    };
    const onKeyUpHeld = (event: KeyboardEvent) => {
      if (event.key !== key) return;
      event.preventDefault();
      ignoreNextClick();
      release();
      ctx.batch(stopLingering);
    };
    const onBlur = () => {
      release();
      ctx.batch(stopLingering);
    };
    doc.addEventListener('keyup', onKeyUpHeld, true);
    target.addEventListener('blur', onBlur);
    lingering.push(release);
  };

  /** Starts the wait for a long press, for a pointer over the target. */
  const waitForLongPress = (source: Event) => {
    const target = element();
    if (!options.onLongPress || !active || !target) return;
    const { pointerType } = active;
    if (pointerType === 'virtual') return;
    if (pointerType === 'keyboard' && hasNativeActivation(target)) return;
    if (!longPressTypes.includes(pointerType)) return;
    stopLongPress(source);
    waiting = pointerType;
    isHolding.set(true);
    options.onLongPressStart?.(
      pressEvent('longpressstart', pointerType, source),
    );
    longPressTimer = setTimeout(
      () => ctx.batch(() => longPress(source)),
      options.longPressDelay ?? LONG_PRESS_DELAY,
    );
    // A pointer that drags away from where it went down isn't holding.
    const start = source as PointerEvent;
    if (typeof start.clientX === 'number') {
      const doc = target.ownerDocument;
      const onMove = (event: PointerEvent) => {
        if (event.pointerId !== start.pointerId) return;
        const distance = Math.hypot(
          event.clientX - start.clientX,
          event.clientY - start.clientY,
        );
        if (distance > LONG_PRESS_TOLERANCE) {
          ctx.batch(() => stopLongPress(event));
        }
      };
      doc.addEventListener('pointermove', onMove);
      stopWatchingHold = () => doc.removeEventListener('pointermove', onMove);
    } else if (pointerType === 'keyboard') {
      // Focus leaving gives a key's hold up, as in UI SDK.
      const onBlur = (event: FocusEvent) =>
        ctx.batch(() => stopLongPress(event));
      target.addEventListener('blur', onBlur);
      stopWatchingHold = () => target.removeEventListener('blur', onBlur);
    }
    // A long touch or pen press opens the context menu where it would be
    // long pressed.
    const isTouchLike = pointerType === 'touch' || pointerType === 'pen';
    if (isTouchLike && lingering.length === 0) {
      const prevent = (event: Event) => event.preventDefault();
      target.addEventListener('contextmenu', prevent);
      lingering.push(() => target.removeEventListener('contextmenu', prevent));
    }
  };

  const begin = (
    pointerType: PointerType,
    source: Event,
    extra: {
      pointerId?: number;
      key?: string;
      metaKeyDown?: KeyboardEvent;
    } = {},
  ) => {
    // A press right after a long press keeps its own click.
    stopLingering();
    active = { pointerType, isOver: true, isAwaitingClick: false, ...extra };
    isPressed.set(true);
    options.onPressStart?.(pressEvent('pressstart', pointerType, source));
    waitForLongPress(source);
  };

  /** Ends the active press: `pressend` if still pressed, then `press`. */
  const finish = (shouldActivate: boolean, source?: Event) => {
    const current = active;
    if (!current) return;
    reset(source);
    stopLingering();
    if (isPressed.get()) {
      isPressed.set(false);
      options.onPressEnd?.(pressEvent('pressend', current.pointerType, source));
    }
    if (shouldActivate) {
      options.onPress?.(pressEvent('press', current.pointerType, source));
    }
  };

  /** Swallows the native click a keyboard activation may still produce. */
  const ignoreNextClick = () => {
    shouldIgnoreClick = true;
    setTimeout(() => {
      shouldIgnoreClick = false;
    }, 0);
  };

  const onKeyUp = (event: KeyboardEvent) => {
    const target = element();
    if (!active || active.pointerType !== 'keyboard' || !target) return;
    // macOS sends no keyup for other keys while Meta is held (Chromium
    // 1393524, WebKit 55291, Mozilla 1299553): releasing Meta stands in for
    // them, as in React Aria.
    if (event.key === 'Meta' && active.metaKeyDown) {
      target.dispatchEvent(new KeyboardEvent('keyup', active.metaKeyDown));
      return;
    }
    if (event.key !== active.key) return;
    if (!hasNativeActivation(target)) event.preventDefault();
    const isOnTarget = isInside(event, target);
    if (isOnTarget) ignoreNextClick();
    finish(isOnTarget, event);
    // The browser follows a link on Enter alone, as its keydown; another
    // key a role made a press key opens it here, through its own click,
    // which `ignoreNextClick` keeps from pressing again.
    if (isOnTarget && event.key !== 'Enter' && isAnchorLink(target)) {
      openLink(target, event);
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    const target = element();
    if (!active || event.pointerId !== active.pointerId) return;
    if (event.button !== 0) return;
    stopLongPress(event);
    if (target && active.isOver && isInside(event, target)) {
      if (shouldFocusOnRelease(active.pointerType)) focusOnPress(target);
      // Activate on the click that follows, so `press` lines up with native
      // click semantics (`awaitClick`).
      removeListeners();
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

  // Becoming disabled cancels the press; leaving the document drops it.
  ctx.watch(options.isDisabled, (isDisabled) => {
    if (isDisabled) finish(false);
  });
  ctx.effect(() => () => {
    // Stopping reports nothing.
    waiting = null;
    reset();
    stopLingering();
    forgetControlKey?.();
    isPressed.set(false);
  });
  // Registers the part as a pressable for nesting, and sets the one
  // behavioral style UniAria ships (Button spec, resolved question 4):
  // no double-tap zoom delay, and a scroll cancels the press. An inline
  // value the consumer set wins.
  partEffect(ctx, options.part, (target) => {
    const leavePressables = joinPressables(target);
    const hasOwnTouchAction = target.style.touchAction !== '';
    if (!hasOwnTouchAction) target.style.touchAction = TOUCH_ACTION;
    // With a long press, iOS shows no callout (a link's preview) instead,
    // as UI Kit and UI SDK set it.
    const hasCallout =
      !!options.onLongPress &&
      target.style.getPropertyValue(TOUCH_CALLOUT) === '';
    if (hasCallout) target.style.setProperty(TOUCH_CALLOUT, 'none');
    return () => {
      leavePressables?.();
      if (!hasOwnTouchAction && target.style.touchAction === TOUCH_ACTION) {
        target.style.removeProperty('touch-action');
      }
      if (
        hasCallout &&
        target.style.getPropertyValue(TOUCH_CALLOUT) === 'none'
      ) {
        target.style.removeProperty(TOUCH_CALLOUT);
      }
    };
  });

  const handlers: DomHandlers = {
    keydown(event) {
      const target = element();
      if (!target || !isOwnEvent(event, target)) return;
      // A link, checkbox or field inside the part takes its own keys.
      const origin = originOf(event);
      if (isNestedControl(origin, target)) {
        if (origin && (event.key === 'Enter' || event.key === ' ')) {
          leaveToControl(origin, event.key, target.ownerDocument);
        }
        return;
      }
      if (!isPressKey(event, target)) return;
      if (event.key === heldKey) {
        // The key a long press fired from, still down.
        event.preventDefault();
        return;
      }
      if (options.isDisabled()) {
        event.preventDefault();
        return;
      }
      // Control+Enter opens the context menu on a Mac: React Aria leaves
      // its default alone too.
      const isContextMenuKey =
        event.key === 'Enter' && event.ctrlKey && isMacElement(target);
      if (!isNativeActivationKey(event, target) && !isContextMenuKey) {
        event.preventDefault();
      }
      if (event.repeat || active) return;
      begin('keyboard', event, {
        key: event.key,
        ...(event.metaKey && isMacElement(target)
          ? { metaKeyDown: event }
          : {}),
      });
      listen(target.ownerDocument, 'keyup', onKeyUp, true);
    },
    keyup(event) {
      const target = element();
      if (!target || !options.isDisabled() || !isOwnEvent(event, target)) {
        return;
      }
      if (isNestedControl(originOf(event), target)) return;
      // The key of a press that just ran, which made the part disabled or
      // pending: its activation (Space's click) is still that press's.
      if (shouldIgnoreClick) return;
      if (isPressKey(event, target)) event.preventDefault();
    },
    pointerdown(event) {
      const target = element();
      if (!target || event.button !== 0) return;
      if (!isOwnEvent(event, target)) return;
      forgetControlKey?.();
      if (options.isDisabled() || active) return;
      if (!shouldFocusOnRelease(event.pointerType)) focusOnPress(target);
      // Touch pointers are captured by the element they start on; release the
      // capture so leaving the target fires pointerleave.
      const origin = event.target as Element;
      if (origin.hasPointerCapture?.(event.pointerId)) {
        origin.releasePointerCapture(event.pointerId);
      }
      // A long press would select the label and the text around it.
      if (event.pointerType === 'touch') {
        disableTextSelection(target);
        unselectable = target;
      }
      begin((event.pointerType || 'mouse') as PointerType, event, {
        pointerId: event.pointerId,
      });
      const doc = target.ownerDocument;
      listen(doc, 'pointerup', onPointerUp, false);
      listen(doc, 'pointermove', onPointerMove, false);
      listen(doc, 'pointercancel', onPointerCancel, false);
    },
    mousedown(event) {
      const target = element();
      if (!target || !isOwnEvent(event, target)) return;
      if (event.button === 0 && options.shouldPreventFocusOnPress?.()) {
        event.preventDefault();
      }
    },
    pointerenter(event) {
      if (!active || active.pointerId !== event.pointerId) return;
      if (active.isOver || active.isAwaitingClick) return;
      active.isOver = true;
      isPressed.set(true);
      options.onPressStart?.(
        pressEvent('pressstart', active.pointerType, event),
      );
      waitForLongPress(event);
    },
    pointerleave(event) {
      if (!active || active.pointerId !== event.pointerId) return;
      if (!active.isOver || active.isAwaitingClick) return;
      active.isOver = false;
      stopLongPress(event);
      isPressed.set(false);
      options.onPressEnd?.(pressEvent('pressend', active.pointerType, event));
    },
    dragstart() {
      // Safari sends no pointercancel when a drag takes over.
      finish(false);
    },
    click(event) {
      const target = element();
      if (!target || !isOwnEvent(event, target)) return;
      if (isConsumedClick(event)) {
        // A long touch that opened a context menu (`consumed-click.ts`).
        event.preventDefault();
        finish(false, event);
        return;
      }
      if (shouldPreventClick) {
        // The release of a long press: no press, and no link followed.
        shouldPreventClick = false;
        event.preventDefault();
        return;
      }
      // A control inside the part activated by its own Enter or Space, or
      // a screen reader: the click is the control's, so the part doesn't
      // press and the link still follows, even in a disabled part.
      const origin = originOf(event);
      if (
        !active &&
        isNestedControl(origin, target) &&
        (origin === controlKey || isVirtualClick(event))
      ) {
        return;
      }
      // The click a keyboard press that just ran causes (Space on a submit
      // button, a link Space opens) is that press's, even if the press made
      // the part disabled or pending (Button spec, Pending).
      if (shouldIgnoreClick) {
        shouldIgnoreClick = false;
        return;
      }
      if (options.isDisabled()) {
        event.preventDefault();
        return;
      }
      if (active) {
        // A keyboard press ignores the native click it causes (Enter on
        // links and submit buttons); a pointer press activates on its click.
        if (active.isAwaitingClick) finish(true, event);
        return;
      }
      if (isVirtualClick(event)) {
        begin('virtual', event);
        finish(true, event);
      } else if (isEarlierPress(event, target)) {
        focusOnPress(target);
        begin(pointerTypeOf(event), event);
        finish(true, event);
      }
    },
  };

  return {
    isPressed: () => isPressed.get(),
    isHolding: () => isHolding.get(),
    isHeld: () => isHeld.get(),
    handlers,
  };
}

export function createPress(
  ctx: InteractionContext,
  options: PressOptions,
): Press {
  const press = createPlainPress(ctx, options);
  if (!options.longPressDescription) {
    return { ...press, descriptionId: () => undefined };
  }
  const description = createDescription(ctx, {
    part: options.part,
    text: () =>
      options.onLongPress && !options.isDisabled()
        ? options.longPressDescription?.()
        : undefined,
    // Keys long press only where they hold: not on a link or submit button.
    isHiddenFromKeyboard: () => {
      if (!options.longPressPointerTypes?.includes('keyboard')) return true;
      const target = partElement(ctx, options.part);
      return target !== null && hasNativeActivation(target);
    },
  });
  return { ...press, descriptionId: () => description.id() };
}

export interface ItemPressOptions {
  /**
   * The item part pressed. Its elements join the nested pressables as they
   * attach, so a press on an item inside another item, or inside a part
   * `createPress` handles, presses only the innermost.
   */
  part?: string;
  /** The element of a pressable item, from its key. */
  element(key: string): HTMLElement | null;
  isDisabled(key: string): boolean;
  /**
   * Leaves focus where it is: the item takes none, and its `mousedown` is
   * prevented (a list in virtual focus, whose input keeps focus).
   */
  shouldPreventFocusOnPress?(): boolean;
  onPressStart?(key: string, event: PressEvent): void;
  onPressEnd?(key: string, event: PressEvent): void;
  onPress?(key: string, event: PressEvent): void;
}

export interface ItemPress {
  /** The item being pressed while the pointer is over it, or `null`. */
  pressedKey(): string | null;
  /**
   * The item a pointer press started on while it lasts, over its item or
   * not, or `null`. Not state: read it in a handler.
   */
  activeKey(): string | null;
  /** Handlers for one item's part. */
  handlers(key: string): DomHandlers;
}

/**
 * Press for the items of a collection (Listbox spec, Pointer and touch): one
 * press at a time across every item, for mouse, pen, touch and virtual
 * clicks, activating when it ends on the item it started on, and cancelled
 * when that item becomes disabled. The collection
 * handles keys itself, so there is no keyboard press. A pointer press
 * focuses the item, which needs a `tabindex`, unless focus is to stay where
 * it is: a mouse or pen as it goes down, a touch as it is released over the
 * item, as in `createPress`.
 */
export function createItemPress(
  ctx: ItemInteractionContext,
  options: ItemPressOptions,
): ItemPress {
  const pressedKey = ctx.state<string | null>(null);
  let active: (Active & { key: string; target: HTMLElement }) | null = null;
  const listeners: (() => void)[] = [];
  let stopAwaitingClick: (() => void) | undefined;
  let unselectable: HTMLElement | null = null;

  const reset = () => {
    for (const remove of listeners.splice(0)) remove();
    stopAwaitingClick?.();
    stopAwaitingClick = undefined;
    active = null;
    if (unselectable) restoreTextSelection(unselectable);
    unselectable = null;
  };

  /** Focuses an item as a pointer press does, unless focus is to stay. */
  const focusItem = (target: HTMLElement) => {
    if (options.shouldPreventFocusOnPress?.()) return;
    if (target.ownerDocument.activeElement !== target) focusFromPress(target);
  };

  const listen = <K extends keyof DocumentEventMap>(
    doc: Document,
    type: K,
    listener: (event: DocumentEventMap[K]) => void,
  ) => {
    const batched = (event: DocumentEventMap[K]) =>
      ctx.batch(() => listener(event));
    doc.addEventListener(type, batched);
    listeners.push(() => doc.removeEventListener(type, batched));
  };

  const pressEvent = (
    type: PressEvent['type'],
    target: HTMLElement,
    pointerType: PointerType,
    source?: Event,
  ): PressEvent => {
    const rect = target.getBoundingClientRect();
    const input = source as MouseEvent | undefined;
    const hasPosition =
      pointerType !== 'virtual' && input !== undefined && 'clientX' in input;
    return {
      type,
      pointerType,
      target,
      shiftKey: input?.shiftKey ?? false,
      ctrlKey: input?.ctrlKey ?? false,
      metaKey: input?.metaKey ?? false,
      altKey: input?.altKey ?? false,
      x: hasPosition ? input.clientX - rect.left : rect.width / 2,
      y: hasPosition ? input.clientY - rect.top : rect.height / 2,
    };
  };

  const begin = (
    key: string,
    target: HTMLElement,
    pointerType: PointerType,
    source: Event,
    pointerId?: number,
  ) => {
    active = {
      key,
      target,
      pointerType,
      ...(pointerId === undefined ? {} : { pointerId }),
      isOver: true,
      isAwaitingClick: false,
    };
    pressedKey.set(key);
    options.onPressStart?.(
      key,
      pressEvent('pressstart', target, pointerType, source),
    );
  };

  const finish = (shouldActivate: boolean, source?: Event) => {
    const current = active;
    if (!current) return;
    reset();
    const { key, target, pointerType } = current;
    if (pressedKey.get() !== null) {
      pressedKey.set(null);
      options.onPressEnd?.(
        key,
        pressEvent('pressend', target, pointerType, source),
      );
    }
    if (shouldActivate) {
      options.onPress?.(key, pressEvent('press', target, pointerType, source));
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    if (!active || event.pointerId !== active.pointerId) return;
    if (event.button !== 0) return;
    const { target } = active;
    if (active.isOver && isInside(event, target)) {
      if (shouldFocusOnRelease(active.pointerType)) focusItem(target);
      // As `createPress`: activate on the click that follows.
      for (const remove of listeners.splice(0)) remove();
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

  const onPointerMove = (event: PointerEvent) => {
    if (isChordRelease(event)) onPointerUp(event);
  };

  const onPointerCancel = (event: PointerEvent) => {
    if (active && event.pointerId === active.pointerId) finish(false, event);
  };

  // The pressed item becoming disabled cancels the press, as in
  // `createPress`.
  ctx.watch(
    () => active !== null && options.isDisabled(active.key),
    (isDisabled) => {
      if (isDisabled) finish(false);
    },
  );
  ctx.effect(() => () => {
    reset();
    pressedKey.set(null);
  });
  // Joins the nested pressables, as `createPress` registers its part.
  if (options.part) {
    ctx.itemEffect(options.part, (_key, element) =>
      joinPressables(element as Element),
    );
  }

  return {
    pressedKey: () => pressedKey.get(),
    activeKey: () => active?.key ?? null,
    handlers: (key) => ({
      pointerdown(event) {
        const target = options.element(key);
        if (!target || event.button !== 0 || !isOwnEvent(event, target)) {
          return;
        }
        if (options.isDisabled(key) || active) return;
        if (!shouldFocusOnRelease(event.pointerType)) focusItem(target);
        const origin = event.target as Element;
        if (origin.hasPointerCapture?.(event.pointerId)) {
          origin.releasePointerCapture(event.pointerId);
        }
        if (event.pointerType === 'touch') {
          disableTextSelection(target);
          unselectable = target;
        }
        begin(
          key,
          target,
          (event.pointerType || 'mouse') as PointerType,
          event,
          event.pointerId,
        );
        const doc = target.ownerDocument;
        listen(doc, 'pointerup', onPointerUp);
        listen(doc, 'pointermove', onPointerMove);
        listen(doc, 'pointercancel', onPointerCancel);
      },
      pointerenter(event) {
        if (active?.key !== key || active.pointerId !== event.pointerId) return;
        if (active.isOver || active.isAwaitingClick) return;
        active.isOver = true;
        pressedKey.set(key);
        options.onPressStart?.(
          key,
          pressEvent('pressstart', active.target, active.pointerType, event),
        );
      },
      pointerleave(event) {
        if (active?.key !== key || active.pointerId !== event.pointerId) return;
        if (!active.isOver || active.isAwaitingClick) return;
        active.isOver = false;
        pressedKey.set(null);
        options.onPressEnd?.(
          key,
          pressEvent('pressend', active.target, active.pointerType, event),
        );
      },
      mousedown(event) {
        const target = options.element(key);
        if (!target || !isOwnEvent(event, target)) return;
        if (event.button === 0 && options.shouldPreventFocusOnPress?.()) {
          event.preventDefault();
        }
      },
      dragstart() {
        if (active?.key === key) finish(false);
      },
      click(event) {
        const target = options.element(key);
        if (!target || !isOwnEvent(event, target)) return;
        if (isConsumedClick(event)) {
          event.preventDefault();
          finish(false, event);
          return;
        }
        if (options.isDisabled(key)) {
          event.preventDefault();
          return;
        }
        if (active) {
          if (active.key === key && active.isAwaitingClick) {
            finish(true, event);
          }
          return;
        }
        if (isVirtualClick(event)) {
          begin(key, target, 'virtual', event);
          finish(true, event);
        } else if (isEarlierPress(event, target)) {
          focusItem(target);
          begin(key, target, pointerTypeOf(event), event);
          finish(true, event);
        }
      },
    }),
  };
}
