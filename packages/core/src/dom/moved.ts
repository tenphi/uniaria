/**
 * An overlay that is moved in the page while it is shown (#622): code that
 * sorts rows, a framework that puts a keyed row elsewhere. The browser takes
 * whatever leaves the page out of the top layer, also for a moment, and fires
 * no event for it.
 */

import { containsDeep, rootsAround } from './shadow';

/**
 * Calls `onMoved` once `element`, or something around it, was put back in the
 * page or elsewhere in it, before the page is drawn again. Returns a function
 * that stops. Call it only while the overlay is shown.
 */
export function watchMoved(element: Element, onMoved: () => void): () => void {
  const view = element.ownerDocument.defaultView;
  if (!view) return () => undefined;
  const observer = new view.MutationObserver((records) => {
    const isMoved = records.some(({ addedNodes }) =>
      Array.from(addedNodes).some((node) => containsDeep(node, element)),
    );
    if (isMoved && element.isConnected) onMoved();
  });
  for (const root of rootsAround(element)) {
    observer.observe(root, { childList: true, subtree: true });
  }
  return () => observer.disconnect();
}
