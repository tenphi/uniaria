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

import { deepActiveElement } from './shadow';
import { partEffect, partElement } from './types';
import type { InteractionContext } from './types';

export interface Arrival {
  /** Shown, and in the page since it opened. For all that needs the page. */
  isHere(): boolean;
  /** Whether it opened before its element was in the page. */
  isLate(): boolean;
  /**
   * Whether it is late, and focus went elsewhere since it opened. Not to an
   * overlay that arrived with it.
   */
  hasGoneOn(): boolean;
}

/** What had focus from an overlay that arrived in this moment, by document. */
const taken = new WeakMap<Document, Element | null>();

/**
 * Call it before the effects that ask `isHere()`: effects run in the order they
 * were made, and each asks as its turn comes.
 */
export function createArrival(
  ctx: InteractionContext,
  {
    part,
    isOpen,
    isShown,
  }: {
    readonly part: string;
    readonly isOpen: () => boolean;
    readonly isShown: () => boolean;
  },
): Arrival {
  const isAway = ctx.state(false);
  let isLate = false;
  let focusedAtOpen: Element | null = null;
  // One that closed before stays away while it exits, unless it opens again.
  const arrive = () => {
    const element = partElement(ctx, part);
    if (!isAway.get() || !isOpen() || !element?.isConnected) return;
    const document = element.ownerDocument;
    const before = deepActiveElement(document);
    isAway.set(false);
    const now = deepActiveElement(document);
    if (now === before) return;
    // The observers of those that arrive together run before this.
    taken.set(document, now);
    queueMicrotask(() => taken.delete(document));
  };
  partEffect(
    ctx,
    part,
    (element) => {
      isLate = !element.isConnected;
      isAway.set(isLate);
      focusedAtOpen = deepActiveElement(element.ownerDocument);
      return isLate ? whenConnected(element, arrive) : undefined;
    },
    isShown,
  );
  ctx.watch(isOpen, arrive);
  return {
    isHere: () => isShown() && !isAway.get(),
    isLate: () => isLate,
    hasGoneOn() {
      const document = partElement(ctx, part)?.ownerDocument;
      const active = document ? deepActiveElement(document) : null;
      return (
        isLate &&
        active !== null &&
        active !== document?.body &&
        active !== focusedAtOpen &&
        active !== taken.get(document!)
      );
    },
  };
}

/**
 * Calls `onConnected` once `element` is in the page, before that is drawn. One
 * put into a shadow root that is in the page already, or into another document
 * (an iframe, a window of its own), isn't heard of until something changes in
 * this one, outside that root. Returns a function that stops.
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
