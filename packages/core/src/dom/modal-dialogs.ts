/**
 * The open modal dialogs, and which one is on top. Everything outside the
 * topmost is inert, also what sits above it in the top layer, so a toast
 * region has to know it (ToastRegion spec, Over a modal dialog), and so
 * does a page shortcut, which it pauses.
 *
 * The browser doesn't tell the order of the top layer. Focus does: it can
 * only be in the topmost dialog. When focus is in none, the topmost dialog
 * UniAria opened counts, else the last one in the document.
 */

import { layerElements } from './layers';

const isModalDialog = (target: EventTarget): target is HTMLDialogElement =>
  (target as Element).localName === 'dialog' &&
  (target as Element).matches(':modal');

/**
 * One that UniAria has closed and that still plays its exit animation, by
 * what it writes on the root: closed for the person, though the page under
 * it stays inert until the animation ends.
 */
const isClosing = (dialog: Element) =>
  dialog.matches('[data-uni][data-exiting]');

/** The element focus is on, inside shadow roots too. */
export function deepActiveElement(doc: Document): Element | null {
  let active = doc.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

/** The `<dialog>`s around `element`, innermost first, across shadow roots. */
export function dialogsAround(element: Element): Element[] {
  const found: Element[] = [];
  let current: Element | null = element;
  while (current) {
    const dialog: Element | null = current.closest('dialog');
    if (dialog) found.push(dialog);
    const from: Element = dialog ?? current;
    current =
      dialog?.parentElement ??
      (from.getRootNode() as Partial<ShadowRoot>).host ??
      null;
  }
  return found;
}

/**
 * The topmost open modal dialog, or `null`. For a key press, `path` is its
 * event's path: a dialog the key was pressed in is the topmost one.
 *
 * A dialog in a shadow root is found when UniAria opened it, or when focus
 * or the key is in it. `shouldSkipClosing` leaves out the ones that only
 * play their exit animation.
 */
export function topModalDialog(
  doc: Document,
  path: readonly EventTarget[] | null = null,
  shouldSkipClosing = false,
): HTMLDialogElement | null {
  const isTop = (target: EventTarget): target is HTMLDialogElement =>
    isModalDialog(target) && !(shouldSkipClosing && isClosing(target));
  const onPath = path?.find(isTop);
  if (onPath) return onPath;
  const active = deepActiveElement(doc);
  const focused = active && dialogsAround(active).find(isTop);
  if (focused) return focused as HTMLDialogElement;
  const layered = layerElements(doc.defaultView).filter(isTop);
  return (
    layered[layered.length - 1] ??
    [...doc.querySelectorAll('dialog[open]')].filter(isTop).pop() ??
    null
  );
}

/**
 * Calls `listener` after a dialog in the documents of `elements`, or in
 * their shadow roots, may have opened or closed, until the returned
 * function stops it. Removing an open modal dialog from the page closes it
 * too, so while one is open, removals are watched as well.
 */
export function watchModalDialogs(
  elements: readonly Element[],
  listener: () => void,
): () => void {
  const docs = new Set(elements.map((element) => element.ownerDocument));
  const trees = new Set<Node>(docs);
  for (const element of elements) trees.add(element.getRootNode());
  let modals: readonly Element[] = [];
  let isSeeingRemovals: boolean | undefined;
  const observe = () => {
    modals = Array.from(docs, (doc) => topModalDialog(doc)).filter(
      (modal) => modal !== null,
    );
    const isOpen = modals.length > 0;
    if (isSeeingRemovals === isOpen) return;
    isSeeingRemovals = isOpen;
    observer.disconnect();
    for (const tree of trees) {
      observer.observe(tree, {
        subtree: true,
        attributeFilter: ['open'],
        childList: isOpen,
      });
    }
  };
  const observer = new MutationObserver((records) => {
    const isOnlyNodes = records.every(({ type }) => type === 'childList');
    if (isOnlyNodes && modals.every((modal) => modal.isConnected)) return;
    observe();
    listener();
  });
  observe();
  return () => observer.disconnect();
}
