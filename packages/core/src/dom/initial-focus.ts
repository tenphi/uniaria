/**
 * The first focus of an overlay that opens: the element inside marked
 * `autofocus` or `data-autofocus`, else the overlay itself, so a screen
 * reader reads its name first (Dialog spec, Focus).
 *
 * A component that renders its content only while the overlay is open renders
 * it after that, from the same state change (#645). So with nothing marked
 * yet, a marked element that comes within two frames still takes focus, once,
 * unless the person or the page did something first: a key, a press, or focus
 * that moved on. React and Vue render in a microtask, before anything is
 * drawn. What loads later takes nothing.
 *
 * A Menu or a Select has no `tabindex` on its root, so the binder's write takes
 * the focus off again. Until its list is there, the page has it.
 */

import { afterFrame } from './after-frame';
import { isFocusable } from './focusable';
import { deepActiveElement, hiddenRootOf } from './shadow';

function markedIn(root: Element): HTMLElement | undefined {
  return [
    ...root.querySelectorAll<HTMLElement>('[autofocus], [data-autofocus]'),
  ].find(isFocusable);
}

/**
 * Gives focus its first place in `root`, which was just shown. Returns a
 * function that stops waiting for a marked element, for one that closes.
 */
export function focusInitial(root: HTMLElement): () => void {
  const marked = markedIn(root);
  if (marked) {
    marked.focus();
    return () => undefined;
  }
  if (!root.hasAttribute('tabindex')) root.tabIndex = -1;
  root.focus();

  const doc = root.ownerDocument;
  const view = doc.defaultView;
  if (!view) return () => undefined;
  const stop = () => {
    observer.disconnect();
    view.removeEventListener('keydown', stop, true);
    view.removeEventListener('pointerdown', stop, true);
  };
  const observer = new view.MutationObserver(() => {
    const active = hiddenRootOf(root)?.activeElement ?? deepActiveElement(doc);
    const isHere =
      active === root ||
      ((!active || active === doc.body) && !root.hasAttribute('tabindex'));
    const late = isHere && markedIn(root);
    if (isHere && !late) return;
    stop();
    if (late) late.focus();
  });
  // The marks too: a list that comes late marks its option a moment later.
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributeFilter: ['autofocus', 'data-autofocus'],
  });
  // A tab in the background gets no frames, and must not wait for ever.
  afterFrame(view, () => afterFrame(view, stop));
  view.addEventListener('keydown', stop, true);
  view.addEventListener('pointerdown', stop, true);
  return stop;
}
