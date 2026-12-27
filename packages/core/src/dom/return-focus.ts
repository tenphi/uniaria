/**
 * Where focus goes once an overlay has closed, when the place it came from
 * has closed as well: a menu item, or a command in a dialog, whose action
 * opens another dialog. The element that had focus is hidden or gone by
 * then, so focus would be lost to the body (#523).
 *
 * - **A note.** An overlay that closes notes on its root where it returns
 *   focus, also when something else has the focus by then, and forgets it as
 *   it opens again. `returnFocus()` follows the note of a closed overlay
 *   around a target, and the next one's from there: also while that overlay
 *   still plays its exit animation, since focus in it would be lost at its
 *   end.
 * - **A return on its way.** Menu returns focus a task after it closes. A
 *   dialog that opens in between, as a framework renders it, finds focus on
 *   the body: `focusOrigin()` gives it the menu instead.
 *
 * Both are kept under a `Symbol.for()` key, on the root and on the window,
 * so every copy of UniAria on a page sees them.
 */

import { focusedElementIn, isFocusable } from './focusable';
import { isShutOut } from './focus-scope';
import { restoreFocus } from './restore-focus';
import { deepActiveElement, parentAcross } from './shadow';

const RETURN = Symbol.for('@uniaria/return-focus/v1');

type Target = Element | null | undefined;

/** Notes where the overlay of `root` returns focus, the first place first. */
export function noteReturn(root: Element, targets: readonly Target[]): void {
  Reflect.set(root, RETURN, targets);
}

/** The overlay of `root` opens: where it returned focus before is over. */
export function forgetReturn(root: Element): void {
  Reflect.deleteProperty(root, RETURN);
}

const notedAt = (root: Node) =>
  Reflect.get(root, RETURN) as readonly Target[] | undefined;

/**
 * Marks the overlay of `root` as about to return focus. Returns the function
 * that ends it.
 */
export function awaitReturn(root: Element): () => void {
  const view = root.ownerDocument.defaultView;
  if (!view) return () => undefined;
  Reflect.set(view, RETURN, root);
  return () => {
    if (Reflect.get(view, RETURN) === root) Reflect.set(view, RETURN, null);
  };
}

/**
 * Where focus is as an overlay opens: the focused element, or with none the
 * overlay that is about to return focus.
 */
export function focusOrigin(doc: Document): HTMLElement | null {
  const active = deepActiveElement(doc) as HTMLElement | null;
  if (active && active !== doc.body) return active;
  const view = doc.defaultView;
  const closing = view && (Reflect.get(view, RETURN) as HTMLElement | null);
  return closing ?? active;
}

/** The closest closed overlay around `element` that left a note. */
function closedAround(element: Element): Element | null {
  let root: Node | null = element;
  while (root && !notedAt(root)) root = parentAcross(root);
  const overlay = root as Element | null;
  return overlay &&
    (overlay.hasAttribute('data-exiting') || !overlay.checkVisibility())
    ? overlay
    : null;
}

/**
 * Returns focus to the first of `targets` that takes it, or to where the
 * closed overlay around it returns focus. Whether one did.
 */
export function returnFocus(
  targets: readonly Target[],
  followed = new Set<Element>(),
): boolean {
  for (const target of targets) {
    if (!target) continue;
    const root = closedAround(target);
    if (!root && isShutOut(target)) continue;
    if (!root && target.isConnected && isFocusable(target)) {
      restoreFocus(target as HTMLElement);
      if (focusedElementIn(target) === target) return true;
    }
    if (!root || followed.has(root)) continue;
    followed.add(root);
    if (returnFocus(notedAt(root)!, followed)) return true;
  }
  return false;
}
