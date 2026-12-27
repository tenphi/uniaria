/**
 * An overlay that is moved in the page while it is shown (#622): code that
 * sorts rows, a framework that puts a keyed row elsewhere. The browser takes
 * whatever leaves the page out of the top layer, also for a moment, and fires
 * no event for it. So the overlay is shown again, by two rules:
 *
 * - **A move takes focus from nowhere.** Focus goes back only to what had it
 *   inside the overlay as that left the page, and only if nothing else has it
 *   now: a person may be typing in the search field whose results move. Where
 *   an open dialog blocks the page, nobody is.
 * - **What was opened over it stays over it.** Showing it again would put it on
 *   top of a dialog opened from it, which a modal one makes inert. So it waits
 *   until nothing is open over it, and is shown before the last of those gives
 *   focus back to it (`showWaiting()`).
 *
 * An overlay that stops and starts again while it is open follows the same rules:
 * a custom element whose host is moved, React's `Activity`, Vue's
 * `<KeepAlive>`. A modal one then takes focus from the page, which it hides.
 * The outer of two custom elements starts again before the inner one stops, so
 * it leaves focus to that.
 *
 * `moveBefore()` keeps an overlay open, and then nothing is done. One moved
 * into another shadow root is seen when that happens in one task.
 */

import { isFocusable, settleFocus } from './focusable';
import { layerElements, watchLayers } from './layers';
import { isInPersistentLayer } from './persistent-layer';
import {
  containsDeep,
  deepActiveElement,
  hiddenRootOf,
  parentAcross,
  parentElementAcross,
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
  /** It has another place now, and nothing is open over it. */
  onMoved?(): void;
  /** The browser blocks the page outside it, so no one is busy there. */
  readonly isBlocking?: boolean;
  /** One that has stopped takes focus from the page as it comes back. */
  isModal?(): boolean;
  /**
   * It is open and not shown, since another one is over it: it must not block
   * the page meanwhile. Called with `false` as it is shown.
   */
  onWaiting?(isWaiting: boolean): void;
  /**
   * Gives focus its first place inside, when what had it can't take it any
   * more. Without it, the overlay never takes focus.
   */
  focus?(): void;
}

export interface KeptOverlay {
  /** Shows one that stopped while open. `focused` is what `stop()` returned. */
  resume(focused: HTMLElement | null): void;
  /** Whether it was moved, and isn't shown while another is open over it. */
  isWaiting(): boolean;
  /** It is shown another way, as when it closed and opened anew meanwhile. */
  endWaiting(): void;
  /**
   * Returns what has focus inside, or had it as it left the page. `isAway`
   * says that it comes back with `resume()`.
   */
  stop(isAway?: boolean): HTMLElement | null;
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

/** The overlays that were shown, also while they have stopped. */
const overlays = new WeakMap<Element, ShownOverlay>();

/** Whether `element` is an open overlay that comes back in a moment. */
const isAway = (element: Element) => {
  const overlay = overlays.get(element);
  return overlay !== undefined && overlay.isOpen() && !overlay.isOnTop();
};

/**
 * Whether `element` was moved and is shown again in a moment, not only once
 * what is open over it has closed.
 */
export const isComingBack = (element: Element): boolean =>
  isAway(element) &&
  ![...(waiting.get(element.ownerDocument.defaultView!) ?? [])].some(
    ({ root }) => root === element,
  );

/** Whether `target` is in an overlay inside `root` that comes back next. */
function isInHidden(root: Element, target: Element): boolean {
  const popup = target.closest('[popover], dialog');
  return (
    popup !== null && popup !== root && root.contains(popup) && isAway(popup)
  );
}

/**
 * Whether an overlay around `root` comes back after it: a framework starts a
 * child before its parent. Shown first, the inner one would be under it.
 */
function isBeforeOuter(root: Element): boolean {
  let around = parentElementAcross(root);
  while (around && !isAway(around)) around = parentElementAcross(around);
  return around !== null;
}

/** The layers opened after `root`, and not inside it, that are still open. */
function layersOver(root: Element): Element[] {
  const layers = layerElements(root.ownerDocument.defaultView);
  const index = layers.indexOf(root);
  return index === -1
    ? []
    : layers
        .slice(index + 1)
        .filter((layer) => isInTopLayer(layer) && !containsDeep(root, layer));
}

const isCovered = (root: Element) =>
  layersOver(root).length > 0 || isBeforeOuter(root);

/** What a modal one took as it came back without having had focus before. */
const taken = new WeakMap<Document, Element | null>();

/**
 * Shows the moved overlays that nothing is open over any more. Call it as an
 * overlay has left the top layer, before it returns focus.
 */
export function showWaiting(view: Window | null): void {
  for (const each of [...((view && waiting.get(view)) ?? [])]) {
    if (!isCovered(each.root)) each.show();
  }
}

/**
 * One built with `createLayer()` closed, which doesn't call `showWaiting()`:
 * done here once it has left the top layer.
 */
function onLayerClosed(view: Window, element: Element): void {
  if (!waiting.get(view)?.size || overlays.has(element)) return;
  const check = () => {
    if (!waiting.get(view)?.size) return;
    if (element.isConnected && isInTopLayer(element)) {
      view.requestAnimationFrame(check);
    } else showWaiting(view);
  };
  queueMicrotask(check);
}

/**
 * Keeps `root` shown as it is moved. Call it before it is shown first. One that
 * stops while it is open, as a custom element does when its host is moved,
 * comes back by the same rules with `resume()`.
 */
export function keepShown(
  root: HTMLElement,
  overlay: ShownOverlay,
): KeptOverlay {
  const doc = root.ownerDocument;
  const view = doc.defaultView;
  /** In a closed root too, whose host is all the document tells. */
  const focusedNow = () =>
    hiddenRootOf(root)?.activeElement ?? deepActiveElement(doc);
  /** What had focus inside last, while nothing outside has had it since. */
  let last: HTMLElement | null = null;
  /** It stopped and comes back, and isn't shown yet. */
  let isResuming = false;

  const onFocusIn = (event: FocusEvent) => {
    last = event.composedPath()[0] as HTMLElement;
  };
  const onFocusOut = (event: FocusEvent) => {
    // It has left, and another one that is shown again first takes focus. Or
    // what it is in is hidden, as a dialog around it that stops.
    if (!overlay.isOnTop() || !root.checkVisibility()) return;
    if (event.relatedTarget) {
      last = null;
      return;
    }
    // To nowhere: Chromium says so as the overlay leaves the page too, while
    // it is still in it. A move is heard of a microtask later, so after that.
    queueMicrotask(() =>
      queueMicrotask(() => {
        // One that isn't on top has left, and is shown again in a moment.
        if (
          root.isConnected &&
          overlay.isOnTop() &&
          !containsDeep(root, focusedNow())
        ) {
          last = null;
        }
      }),
    );
  };

  const endWaiting = () => {
    if (view && waiting.get(view)?.delete(self)) overlay.onWaiting?.(false);
  };
  const show = () => {
    endWaiting();
    const isBack = isResuming;
    isResuming = false;
    if (!overlay.isOpen() || !root.isConnected) return;
    if (overlay.isOnTop() && !isBack) return;
    const before = focusedNow() as HTMLElement | null;
    const isTaking = isBack && overlay.isModal?.() === true;
    // What has focus keeps it, unless nobody can be busy there.
    const isKept =
      before !== null &&
      before !== doc.body &&
      (containsDeep(root, before) ||
        !(
          // A toast region isn't hidden with the page.
          (isTaking && !isInPersistentLayer(before)) ||
          overlay.isBlocking ||
          // One below took it a moment ago, and only because nothing had it.
          (isBack && last !== null && taken.get(doc) === before)
        ));
    const target = isKept ? before : last;
    settleFocus(doc, () => overlay.show());
    const now = focusedNow();
    if (!overlay.focus || (target && now === target)) return;
    if (isBack && target === root) {
      // Not its first place: an overlay inside that has stopped, and starts
      // again next, isn't hidden now, and neither is what it marks.
      if (!root.hasAttribute('tabindex')) root.tabIndex = -1;
      root.focus({ preventScroll: true });
    } else if (target?.isConnected && isFocusable(target)) {
      target.focus({ preventScroll: true });
    } else if (target && isInHidden(root, target)) {
      // An overlay inside was moved along, and gives it back next.
      if (!isKept || containsDeep(root, now)) {
        (now as HTMLElement | null)?.blur();
      }
    } else if (target || isTaking || containsDeep(root, now)) {
      overlay.focus();
      if (!target && isBack) {
        taken.set(doc, focusedNow());
        queueMicrotask(() => taken.delete(doc));
      }
    }
  };
  const self: Waiting = {
    root,
    show() {
      show();
      // What is inside it, and came back first.
      showWaiting(view);
    },
  };
  overlays.set(root, overlay);
  /** Shows it now, or once nothing is open over it. */
  const place = () => {
    if (!view || !isCovered(root)) return self.show();
    let all = waiting.get(view);
    if (!all) {
      waiting.set(view, (all = new Set()));
      watchLayers(view, (element) => onLayerClosed(view, element));
    }
    all.add(self);
    overlay.onWaiting?.(true);
  };

  const stopWatching = watchMoved(root, () => {
    if (!isCovered(root)) overlay.onMoved?.();
    if (overlay.isOnTop()) return;
    if (!overlay.isOpen()) return overlay.hide?.();
    place();
  });
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  return {
    resume(focused) {
      last = focused;
      isResuming = true;
      place();
    },
    isWaiting: () => (view && waiting.get(view)?.has(self)) ?? false,
    endWaiting,
    stop(isAway = false) {
      stopWatching();
      if (!isAway) overlays.delete(root);
      endWaiting();
      root.removeEventListener('focusin', onFocusIn);
      root.removeEventListener('focusout', onFocusOut);
      return last;
    },
  };
}
