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
 */

import { focusedElementIn, isFocusable } from './focusable';

function markedIn(root: Element): HTMLElement | undefined {
  return [
    ...root.querySelectorAll<HTMLElement>('[autofocus], [data-autofocus]'),
  ].find(isFocusable);
}

/** Gives focus its first place in `root`, which was just shown. */
export function focusInitial(root: HTMLElement): void {
  const marked = markedIn(root);
  if (marked) return marked.focus();
  if (!root.hasAttribute('tabindex')) root.tabIndex = -1;
  root.focus();

  const view = root.ownerDocument.defaultView;
  if (!view) return;
  const stop = () => {
    observer.disconnect();
    view.cancelAnimationFrame(frame);
    view.removeEventListener('keydown', stop, true);
    view.removeEventListener('pointerdown', stop, true);
  };
  const observer = new view.MutationObserver(() => {
    const isHere = focusedElementIn(root) === root;
    const late = isHere && markedIn(root);
    if (isHere && !late) return;
    stop();
    if (late) late.focus();
  });
  observer.observe(root, { childList: true, subtree: true });
  let frame = view.requestAnimationFrame(() => {
    frame = view.requestAnimationFrame(stop);
  });
  view.addEventListener('keydown', stop, true);
  view.addEventListener('pointerdown', stop, true);
}
