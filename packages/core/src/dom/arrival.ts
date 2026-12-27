/**
 * An overlay that opens while its element isn't in the page (#701): an app
 * renders into an element first and puts that in the page later, or a row is out
 * of the page for a moment. The browser shows nothing there, and `showModal()`
 * throws. So it opens where it arrives: it is shown then, on top of what is open,
 * and takes focus as one that opens does. Until then it blocks, locks and
 * catches nothing.
 *
 * One that was shown already, and leaves the page and comes back, is
 * `./moved.ts`'s.
 */

import { partEffect } from './types';
import type { InteractionContext } from './types';

export interface Arrival {
  /** Shown, and in the page since it opened. For all that needs the page. */
  isHere(): boolean;
  /** Whether it opened before its element was in the page. */
  isLate(): boolean;
}

/**
 * Call it before the effects that ask `isHere()`: effects run in the order they
 * were made, and each asks as its turn comes.
 */
export function createArrival(
  ctx: InteractionContext,
  { part, isShown }: { readonly part: string; readonly isShown: () => boolean },
): Arrival {
  const isAway = ctx.state(false);
  let isLate = false;
  partEffect(
    ctx,
    part,
    (element) => {
      isLate = !element.isConnected;
      isAway.set(isLate);
      return isLate
        ? whenConnected(element, () => isAway.set(false))
        : undefined;
    },
    isShown,
  );
  return {
    isHere: () => isShown() && !isAway.get(),
    isLate: () => isLate,
  };
}

/**
 * Calls `onConnected` once `element` is in the page, before that is drawn. One
 * put into a shadow root that is in the page already isn't heard of until
 * something changes outside that. Returns a function that stops.
 */
function whenConnected(
  element: Element,
  onConnected: () => void,
): (() => void) | undefined {
  const document = element.ownerDocument;
  const view = document.defaultView;
  if (!view) return undefined;
  const observer = new view.MutationObserver(() => {
    if (!element.isConnected) return;
    observer.disconnect();
    onConnected();
  });
  observer.observe(document, { childList: true, subtree: true });
  return () => observer.disconnect();
}
