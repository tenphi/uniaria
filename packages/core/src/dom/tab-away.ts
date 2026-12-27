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
 *   the trigger.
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
  options: {
    isOpen(): boolean;
    /** What Tab goes on from. */
    from(): HTMLElement | null;
  },
): TabAway {
  let asked: {
    readonly popup: Element;
    /** What had focus: in a submenu, that may be outside `popup`. */
    readonly focused: Element | null;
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
  const move = (isLate: boolean) => {
    const tab = asked;
    forget();
    const element = tab && options.from();
    if (!element) return;
    const { popup, focused, isBackward } = tab;
    if (isLate) {
      const active = focusedNow(popup);
      // An app that renders the popup only while it is open has removed it, and
      // focus with it.
      const isLost = !active || active === popup.ownerDocument.body;
      if (!isLost && active !== focused && !containsDeep(popup, active)) return;
    }
    // Inside an open dialog or a modal popover, Tab wraps within it, as it would
    // from the closed trigger.
    (tabFrom(element, popup, isBackward) ?? element).focus();
  };
  ctx.effect(() => forget);

  return {
    leave(event, popup, close) {
      forget();
      asked = {
        popup,
        focused: focusedNow(popup),
        isBackward: event.shiftKey,
      };
      close();
      if (!options.isOpen()) return move(false);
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
    moveOn: () => move(true),
    forget,
  };
}
