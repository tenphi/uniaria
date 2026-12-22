/**
 * Context menus (issue #150), after React Aria's `useContextMenu`
 * (Apache 2.0, Copyright 2020 Adobe): one callback for every way a person
 * asks for an element's context menu.
 *
 * - The `contextmenu` event: a right click, Control+click on a Mac,
 *   Shift+F10 or the Menu key, a long press on Android, and VoiceOver's
 *   Control+Option+Shift+M. Its default is prevented, so the browser's own
 *   menu doesn't open too. A `contextmenu` another handler prevented first
 *   (a nested element's) is left alone.
 * - Control+Enter on a Mac, which some Safari and Chrome versions don't turn
 *   into `contextmenu` (WebKit bug 302049, Chromium issue 369897039): when
 *   no event follows within 10 ms, and no handler prevented the key (a
 *   field inside that sends a message on Control+Enter).
 * - A touch held for 500 ms within 10 px on iOS, which never fires
 *   `contextmenu` (WebKit bug 213953). As in Cube UI Kit, the menu then owns
 *   the gesture: a bubbling `pointercancel` ends every press in and around
 *   the element, and the click its release causes is consumed
 *   (`consumed-click.ts`), so `createPress` and `createItemPress` don't
 *   activate the element too. No hold starts in a text field, which keeps
 *   its own long press, or on a `pointerdown` another handler prevented (a
 *   resize handle that took the press).
 *
 * `x` and `y` are where it was asked, from the element's top left corner;
 * from a key, the center of what has focus in the element (a row of a tree
 * whose context menu it is), else its own, as Chromium reports a key's
 * `contextmenu` (probed in Chromium 158). `event` is the DOM event that
 * asked, so a consumer can tell which descendant it came from. While
 * disabled, nothing is prevented, so the browser's menu opens.
 * `createItemContextMenu` does the same for the items of a collection, one
 * gesture at a time across them.
 */

import { consumeNextClick } from './consumed-click';
import { isIOS, isMac } from './platform';
import { isTextEntry } from './shortcuts';
import type {
  DomHandlers,
  DomItemHandlers,
  InteractionContext,
  ItemInteractionContext,
} from './types';
import { partElement, partHandlers } from './types';

export interface ContextMenuEvent {
  /** The element whose context menu was asked for. */
  readonly target: HTMLElement;
  /** How it was asked: a key or VoiceOver is `keyboard`. */
  readonly pointerType: 'mouse' | 'pen' | 'touch' | 'keyboard';
  /** From the target's left edge: where the pointer was, or its center. */
  readonly x: number;
  /** From the target's top edge. */
  readonly y: number;
  /**
   * The DOM event that asked: the `contextmenu`, the Control+Enter
   * `keydown`, or the `pointerdown` of an iOS hold.
   */
  readonly event: Event;
}

export interface ContextMenuOptions {
  /** The part whose context menu it is. */
  readonly part: string;
  /** While disabled, the browser's own menu opens. */
  isDisabled?(): boolean;
  onContextMenu(event: ContextMenuEvent): void;
}

export interface ContextMenu {
  /** Handlers for the part. */
  readonly handlers: DomHandlers;
}

export interface ItemContextMenuOptions {
  /** The item part whose context menu it is. */
  readonly part: string;
  /** The element of an item, from its key; the part's, unless you say so. */
  element?(key: string): HTMLElement | null;
  isDisabled?(key: string): boolean;
  onContextMenu(key: string, event: ContextMenuEvent): void;
}

export interface ItemContextMenu {
  /** Handlers for the item part, the same for every item. */
  readonly handlers: DomItemHandlers;
}

/** React Aria's long press delay and drag tolerance, as `createPress`'s. */
const HOLD_DELAY = 500;
const HOLD_TOLERANCE = 10;
/** How long Control+Enter waits for the browser's own `contextmenu`. */
const KEY_EVENT_WAIT = 10;
/** A `contextmenu` this soon after a menu key came from that key. */
const KEY_WINDOW = 1000;

/** The handlers for every target, each found by its key. */
function contextMenuHandlers(
  ctx: InteractionContext,
  target: (key: string) => HTMLElement | null,
  isDisabled: (key: string) => boolean,
  onContextMenu: (key: string, event: ContextMenuEvent) => void,
): DomItemHandlers {
  // A `contextmenu` arrived since the gesture began, so the fallbacks for
  // browsers that send none stay quiet.
  let hasEvent = false;
  // When a key that asks for a context menu went down, in event time.
  let keyAt = -Infinity;
  let stopWaiting: (() => void) | undefined;

  const stop = () => {
    stopWaiting?.();
    stopWaiting = undefined;
  };
  ctx.effect(() => stop);

  const eventAt = (
    element: HTMLElement,
    event: Event,
    pointerType: ContextMenuEvent['pointerType'],
    clientX?: number,
    clientY?: number,
  ): ContextMenuEvent => {
    const rect = element.getBoundingClientRect();
    if (clientX === undefined || clientY === undefined) {
      // From a key: the center of the focused element the event came from.
      const origin = (event.composedPath?.()[0] ?? event.target) as Node | null;
      // By node type: an element from another frame isn't this one's Element.
      const focused =
        origin?.nodeType === 1 && element.contains(origin)
          ? (origin as Element)
          : element;
      const box = focused.getBoundingClientRect();
      clientX = box.left + box.width / 2;
      clientY = box.top + box.height / 2;
    }
    return {
      target: element,
      pointerType,
      x: clientX - rect.left,
      y: clientY - rect.top,
      event,
    };
  };

  return {
    contextmenu(event, key) {
      const element = target(key);
      if (!element || event.defaultPrevented || isDisabled(key)) return;
      if (!element.contains(event.target as Node)) return;
      event.preventDefault();
      hasEvent = true;
      stop();
      if (event.timeStamp - keyAt < KEY_WINDOW) {
        keyAt = -Infinity;
        onContextMenu(key, eventAt(element, event, 'keyboard'));
        return;
      }
      const type = (event as Partial<PointerEvent>).pointerType;
      onContextMenu(
        key,
        eventAt(
          element,
          event,
          type === 'touch' || type === 'pen' ? type : 'mouse',
          event.clientX,
          event.clientY,
        ),
      );
    },
    keydown(event, key) {
      const element = target(key);
      if (!element || isDisabled(key)) return;
      if (
        event.key === 'ContextMenu' ||
        (event.key === 'F10' && event.shiftKey)
      ) {
        keyAt = event.timeStamp;
        return;
      }
      const view = element.ownerDocument.defaultView;
      const isControlEnter =
        event.key === 'Enter' &&
        event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey &&
        !event.repeat;
      if (!isControlEnter || event.defaultPrevented) return;
      if (!view || !isMac(view)) return;
      // Not prevented: macOS's own shortcut, as `createPress` leaves it.
      keyAt = event.timeStamp;
      hasEvent = false;
      stop();
      const timer = setTimeout(
        () =>
          ctx.batch(() => {
            stopWaiting = undefined;
            // A handler after this one took the key, such as a text field's
            // Control+Enter that sends a message.
            if (event.defaultPrevented) keyAt = -Infinity;
            if (
              hasEvent ||
              event.defaultPrevented ||
              target(key) !== element ||
              isDisabled(key)
            ) {
              return;
            }
            keyAt = -Infinity;
            onContextMenu(key, eventAt(element, event, 'keyboard'));
          }),
        KEY_EVENT_WAIT,
      );
      stopWaiting = () => clearTimeout(timer);
    },
    pointerdown(event, key) {
      if (event.pointerType !== 'touch' || event.button !== 0) return;
      if (event.defaultPrevented) return;
      if (isTextEntry(event.composedPath?.()[0] ?? event.target)) return;
      const element = target(key);
      if (!element || isDisabled(key)) return;
      const view = element.ownerDocument.defaultView;
      if (!view || !isIOS(view)) return;
      stop();
      hasEvent = false;
      const doc = element.ownerDocument;
      const { pointerId, clientX, clientY } = event;
      const onMove = (move: PointerEvent) => {
        if (move.pointerId !== pointerId) return;
        const distance = Math.hypot(
          move.clientX - clientX,
          move.clientY - clientY,
        );
        if (distance > HOLD_TOLERANCE) stop();
      };
      const onEnd = (end: PointerEvent) => {
        if (end.pointerId === pointerId) stop();
      };
      const timer = setTimeout(
        () =>
          ctx.batch(() => {
            stop();
            if (hasEvent || target(key) !== element || isDisabled(key)) {
              return;
            }
            consumeNextClick(doc);
            // Presses on the way end now, not when the finger lifts.
            element.dispatchEvent(
              new PointerEvent('pointercancel', {
                pointerId,
                pointerType: 'touch',
                isPrimary: event.isPrimary,
                bubbles: true,
                composed: true,
              }),
            );
            onContextMenu(
              key,
              eventAt(element, event, 'touch', clientX, clientY),
            );
          }),
        HOLD_DELAY,
      );
      doc.addEventListener('pointermove', onMove);
      doc.addEventListener('pointerup', onEnd);
      doc.addEventListener('pointercancel', onEnd);
      stopWaiting = () => {
        clearTimeout(timer);
        doc.removeEventListener('pointermove', onMove);
        doc.removeEventListener('pointerup', onEnd);
        doc.removeEventListener('pointercancel', onEnd);
      };
    },
  };
}

/** Asks for a part's context menu in every way a person can (see above). */
export function createContextMenu(
  ctx: InteractionContext,
  options: ContextMenuOptions,
): ContextMenu {
  return {
    handlers: partHandlers(
      contextMenuHandlers(
        ctx,
        () => partElement(ctx, options.part),
        () => options.isDisabled?.() ?? false,
        (_key, event) => options.onContextMenu(event),
      ),
    ),
  };
}

/** The same for the items of a collection, by key. */
export function createItemContextMenu(
  ctx: ItemInteractionContext,
  options: ItemContextMenuOptions,
): ItemContextMenu {
  return {
    handlers: contextMenuHandlers(
      ctx,
      (key) =>
        options.element
          ? options.element(key)
          : (ctx.itemElement(options.part, key) as HTMLElement | null),
      (key) => options.isDisabled?.(key) ?? false,
      (key, event) => options.onContextMenu(key, event),
    ),
  };
}
