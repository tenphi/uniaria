/**
 * Tab in a popup that closes with it and moves on from its trigger, as in Menu
 * and Select. The popup's `isOpen` may be the app's, which hears that Tab wants
 * to close it, and then closes it at once, later or never (#763). While it is
 * open, its focus scope keeps focus in it. So focus moves once it has closed:
 *
 * - at once if it closed at once;
 * - later if the app answers later, unless focus has left the popup by then, or
 *   another key or a press came in between: that is what the person wants now;
 * - never if the app refuses, which looks like an answer that is still to come.
 *   The next key or press ends the wait, so closing by Escape gives focus back to
 *   the trigger. So does a scroll that takes the trigger out of view: focus goes
 *   nowhere then, or the page would jump back (Popover spec, Resolved questions 10).
 *
 * Where Tab goes is looked up as focus moves: the page may have changed.
 */

import { tabFrom } from './focus-scope';
import { containsDeep, deepActiveElement, hiddenRootOf } from './shadow';
import type { InteractionContext } from './types';

export interface TabAway {
  /** Tab was pressed in `popup`: asks to `close()`, and moves on then. */
  leave(event: KeyboardEvent, popup: Element, close: () => void): void;
  /**
   * The popup has closed: moves on if Tab asked for it. Call it before focus
   * goes back to the trigger.
   */
  moveOn(): void;
  /** The popup closed for another reason. */
  forget(): void;
}

export function createTabAway(
  ctx: Pick<InteractionContext, 'effect'>,
  /** What Tab goes on from. */
  from: () => HTMLElement | null,
): TabAway {
  let asked: {
    readonly popup: Element;
    readonly isBackward: boolean;
  } | null = null;
  let stopWaiting: (() => void) | undefined;

  const focusedNow = (popup: Element) =>
    hiddenRootOf(popup)?.activeElement ??
    deepActiveElement(popup.ownerDocument);
  const forget = () => {
    asked = null;
    stopWaiting?.();
    stopWaiting = undefined;
  };
  const isLost = (popup: Element) => {
    const active = focusedNow(popup);
    return !active || active === popup.ownerDocument.body;
  };
  const moveOn = () => {
    const tab = asked;
    forget();
    if (!tab) return;
    const { popup, isBackward } = tab;
    const move = () => {
      const element = from();
      // Inside an open dialog or a modal popover, Tab wraps within it, as it
      // would from the closed trigger.
      if (element) (tabFrom(element, popup, isBackward) ?? element).focus();
    };
    if (!isLost(popup)) {
      // Elsewhere, it is where the app has put it.
      if (containsDeep(popup, focusedNow(popup))) move();
      return;
    }
    // The popup heard that it closed as focus left it, or as the app removed it.
    // Focus is on its way to where the app puts it, or lost: known once the script
    // ends.
    queueMicrotask(() => {
      if (isLost(popup)) move();
    });
  };
  ctx.effect(() => forget);

  return {
    leave(event, popup, close) {
      forget();
      asked = { popup, isBackward: event.shiftKey };
      close();
      const view = popup.ownerDocument.defaultView;
      if (!asked || !view) return forget();
      // In the capture phase, which the Tab that asked has passed already.
      view.addEventListener('keydown', forget, true);
      view.addEventListener('pointerdown', forget, true);
      stopWaiting = () => {
        view.removeEventListener('keydown', forget, true);
        view.removeEventListener('pointerdown', forget, true);
      };
    },
    moveOn,
    forget,
  };
}
