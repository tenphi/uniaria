/**
 * An overlay that is moved in the page while it is shown (#622): code that
 * sorts rows, a framework that puts a keyed row elsewhere. The browser takes
 * whatever leaves the page out of the top layer, also for a moment, and fires
 * no event for it. So the overlay is shown again, by two rules:
 *
 * - **A move takes focus from nowhere.** Focus goes back only to what had it
 *   inside the overlay as that left the page, and only if nothing else has it
 *   now: a person may be typing in the search field whose results move.
 * - **What was opened over it stays over it.** Showing it again would put it on
 *   top of a dialog opened from it, which a modal one makes inert. So it waits
 *   until nothing is open over it, and is shown before the last of those gives
 *   focus back to it (`showWaiting()`).
 *
 * `moveBefore()` keeps an overlay open, and then nothing is done. One moved
 * into another shadow root is seen when that happens in one task.
 */

import { isFocusable, settleFocus } from './focusable';
import { layerElements } from './layers';
import {
  containsDeep,
  deepActiveElement,
  hiddenRootOf,
  parentAcross,
  rootsAround,
} from './shadow';

/**
 * Calls `onMoved` once `element`, or something around it, was put back in the
 * page or elsewhere in it, before the page is drawn again. Returns a function
 * that stops. Call it only while the overlay is shown.
 */
export function watchMoved(element: Element, onMoved: () => void): () => void {
  const view = element.ownerDocument.defaultView;
  if (!view) return () => undefined;
  let roots: Node[] = [];
  const observe = () => {
    roots = rootsAround(element);
    for (const root of roots) {
      observer.observe(root, { childList: true, subtree: true });
    }
  };
  const observer = new view.MutationObserver((records) => {
    if (!element.isConnected) return;
    // Once for all the nodes: a page may add thousands of rows in one go.
    const around = new Set<Node>();
    for (let node: Node | null = element; node; node = parentAcross(node)) {
      around.add(node);
    }
    const isElsewhere = element.getRootNode() !== roots[0];
    if (isElsewhere) {
      observer.disconnect();
      observe();
    }
    if (
      isElsewhere ||
      records.some(({ addedNodes }) =>
        Array.from(addedNodes).some((node) => around.has(node)),
      )
    ) {
      onMoved();
    }
  });
  observe();
  return () => observer.disconnect();
}

export interface ShownOverlay {
  /** Open, and not only shown until its exit ends. */
  isOpen(): boolean;
  /** Whether it is in the top layer. */
  isOnTop(): boolean;
  /** Puts it in the top layer. */
  show(): void;
  /** It left the top layer while it closes: ends that at once. */
  hide?(): void;
  /** It has another place now, shown or not. */
  onMoved?(): void;
  /**
   * Gives focus its first place inside, when what had it can't take it any
   * more. Without it, the overlay never takes focus.
   */
  focus?(): void;
}

interface Waiting {
  readonly root: Element;
  show(): void;
}

/** The moved overlays with something open over them, by window. */
const waiting = new WeakMap<Window, Set<Waiting>>();

const isInTopLayer = (element: Element) => {
  try {
    return element.matches(':modal, :popover-open');
  } catch {
    // No Popover API.
    return element.matches(':modal');
  }
};

/** Whether `target` is in an overlay inside `root` that isn't shown yet. */
function isInHidden(root: Element, target: Element): boolean {
  const popup = target.closest('[popover], dialog');
  return (
    popup !== null &&
    popup !== root &&
    root.contains(popup) &&
    !isInTopLayer(popup)
  );
}

/** Whether a layer opened after `root`, and not inside it, is still open. */
function isCovered(root: Element, view: Window): boolean {
  const layers = layerElements(view);
  const index = layers.indexOf(root);
  return (
    index !== -1 &&
    layers
      .slice(index + 1)
      .some((layer) => isInTopLayer(layer) && !containsDeep(root, layer))
  );
}

/**
 * Shows the moved overlays that nothing is open over any more. Call it as an
 * overlay has left the top layer, before it returns focus.
 */
export function showWaiting(view: Window | null): void {
  for (const each of [...((view && waiting.get(view)) ?? [])]) {
    if (!isCovered(each.root, view!)) each.show();
  }
}

/**
 * Keeps `root` shown as it is moved. Call it before it is shown first.
 * `stop()` returns what has focus inside then, or had it as it left the page.
 */
export function keepShown(
  root: HTMLElement,
  overlay: ShownOverlay,
): { stop(): HTMLElement | null } {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  /** In a closed root too, whose host is all the document tells. */
  const focusedNow = () =>
    hiddenRootOf(root)?.activeElement ?? deepActiveElement(doc);
  /** What had focus inside last, while nothing outside has had it since. */
  let last: HTMLElement | null = null;

  const onFocusIn = (event: FocusEvent) => {
    last = event.composedPath()[0] as HTMLElement;
  };
  const onFocusOut = (event: FocusEvent) => {
    if (event.relatedTarget) {
      last = null;
      return;
    }
    // To nowhere: Chromium says so as the overlay leaves the page too, while
    // it is still in it. A move is heard of a microtask later, so after that.
    queueMicrotask(() =>
      queueMicrotask(() => {
        if (root.isConnected && !containsDeep(root, focusedNow())) {
          last = null;
        }
      }),
    );
  };

  const show = () => {
    if (view) waiting.get(view)?.delete(self);
    if (!overlay.isOpen() || overlay.isOnTop() || !root.isConnected) return;
    const before = focusedNow() as HTMLElement | null;
    const isNowhere = !before || before === doc.body;
    const target = isNowhere ? last : before;
    settleFocus(doc, () => overlay.show());
    const now = focusedNow();
    if (!overlay.focus || (target && now === target)) return;
    if (target?.isConnected && isFocusable(target)) {
      target.focus({ preventScroll: true });
    } else if (target && isInHidden(root, target)) {
      // An overlay inside was moved along, and gives it back next.
      if (containsDeep(root, now)) (now as HTMLElement).blur();
    } else if (target || containsDeep(root, now)) overlay.focus();
  };
  const self: Waiting = { root, show };

  const stopWatching = watchMoved(root, () => {
    overlay.onMoved?.();
    if (overlay.isOnTop()) return;
    if (!overlay.isOpen()) return overlay.hide?.();
    if (!view || !isCovered(root, view)) return show();
    let all = waiting.get(view);
    if (!all) waiting.set(view, (all = new Set()));
    all.add(self);
  });
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  return {
    stop() {
      stopWatching();
      if (view) waiting.get(view)?.delete(self);
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      return last;
    },
  };
}
