/**
 * The item with DOM focus, which a list knows from its items' `focusin` and
 * `focusout`.
 *
 * Seven things a list doesn't hear:
 *
 * - **Focus that left while it was stopped.** Vue's `<KeepAlive>` takes the
 *   whole list out of the page, and WebKit and Firefox report no `focusout`
 *   then.
 * - **Focus that came before the list knew the item** (#635): React's
 *   `autoFocus`, or a person who was faster than the page's script. The item
 *   may also join a list that runs already: then only the root hears of it.
 * - **The focused element goes to another item** (#607), as in another order
 *   under index keys. The browser, whose focus stays on it, says nothing.
 * - **The focused item gets a new element** (#607), and focus is lost with the
 *   old one. React runs no handler for the `focusout` in its own commit, and
 *   Firefox and WebKit fire none.
 * - **The element of the item with focus comes later than the list** (#676), as
 *   a row that hydrates after it.
 * - **The focused item moves** (#692), and focus is lost. React gives it back,
 *   but not in a shadow root, and Vue never does.
 * - **The focused item comes back** (#692) after its element was gone. Focus
 *   is elsewhere by then, or nowhere on purpose, and stays there.
 *
 * An item that a render moved, or gave a new element, takes focus again,
 * unless the app gave it to something else, or took it away. Where that can't
 * be told, the item takes nothing: Vue reports the focus of an element it
 * replaces just as it does a `blur()`, and so it is for an element that the
 * page moves by hand in a custom element.
 *
 * So a list asks the page where focus is as it starts, as its root attaches,
 * as focus comes in onto nothing it knows, as items get their elements, and as
 * the focused item's element or the items' order changes. It looks for the item
 * only while the list holds focus, and once each time, for all the items of a
 * render: a list may have thousands of items.
 */
import { focusedElementIn, holdsFocus } from './focusable';
import { isFocusLost } from './focus-recovery';
import { modalityTrackerFor } from './modality';
import type { InteractionContext, ItemInteractionContext } from './types';
import { elementEffect, followItems } from './types';

export interface FocusedItemOptions {
  /** The item part `element()` reads. Without it, late elements go unseen. */
  readonly part?: string | undefined;
  readonly keys: () => readonly string[];
  element(key: string): Element | null | undefined;
  /** Whether the item may take focus back: not one that is disabled by now. */
  canFocus(key: string): boolean;
  /** The element around the items, where the list has one. */
  root(): HTMLElement | null | undefined;
  /**
   * Takes the item found. It has to do all that the item's `focusin` does:
   * `active` is the item, or a control in it.
   */
  enter(active: HTMLElement, key: string): void;
  /** Whether focus comes in now that the list moves for a moment only. */
  isPassing?(): boolean;
  /**
   * Whether focus on `active`, in the item, is another component's: that of
   * a submenu inside its item.
   */
  isNested?(active: Element, key: string): boolean;
}

/**
 * Has the item with focus written again as focus moves, forgets one that no
 * longer holds it once the list starts again, and finds one that got focus
 * unheard. Returns what to call as an item's `focusout` runs.
 */
export function followFocusedItem(
  ctx: Pick<ItemInteractionContext, 'watchItems' | 'itemEffect'> &
    InteractionContext,
  focused: { get(): string | null; set(key: null): void },
  {
    part,
    keys,
    element,
    canFocus,
    root,
    enter,
    isPassing,
    isNested,
  }: FocusedItemOptions,
): (key: string) => void {
  followItems(ctx, focused.get);
  /**
   * Whether the list has an item that holds focus. One that lost it unheard
   * doesn't count: React tells nothing as it replaces the focused item.
   */
  const isKnown = () => {
    const key = focused.get();
    return key !== null && holdsFocus(element(key));
  };
  /**
   * A render gave the focused item another element, or moved the one it has:
   * focus falls to the page then, and React gives it back only outside of a
   * shadow root (#692). The item takes it, unless something else has it.
   */
  const regain = (key: string) => {
    const now = element(key) as HTMLElement | null | undefined;
    // An item whose element has left the page is recovery's, also while the
    // list still has its key.
    if (!now?.isConnected || isKnown()) return;
    if (key !== gone && canFocus(key) && isFocusLost(now.ownerDocument, null)) {
      now.focus({
        preventScroll: true,
        // Without the browser's ring where the focus lost showed none, as
        // `focusFromPress()` does.
        ...(!modalityTrackerFor(now)?.isFocusVisible() && {
          focusVisible: false,
        }),
      });
    }
    if (!isKnown()) focused.set(null);
  };
  /**
   * Once the render is over, since it can give focus to something else, and
   * before the next frame, in which a modal takes back focus it finds lost.
   */
  const regainLater = (key: string) =>
    queueMicrotask(() => {
      if (isLive) ctx.batch(() => regain(key));
    });
  /** The keys as of the last flush. */
  let shown: readonly string[] = [];
  /** The item that a render under way took focus from, until it is over. */
  let taken: string | null = null;
  /** The item that focus left before any render: it doesn't get it back. */
  let gone: string | null = null;
  /**
   * Focus leaves in a callback of the list's own, such as `onAction`: what the
   * app set there isn't flushed yet, so new keys tell nothing.
   */
  let isBatched = false;
  ctx.watch(focused.get, (now) => {
    if (now !== null) gone = null;
  });
  const look = (isNewElement = false) => {
    if (!isNewElement && isKnown()) return;
    const rendered = () => {
      for (const key of keys()) if (element(key)) return element(key);
      return null;
    };
    const around = root() ?? rendered();
    const active = around && focusedElementIn(around);
    if (!active || (root() && !root()!.contains(active))) return;
    // Up from there, so the innermost: an item can be inside another one.
    const path = new Map<Node, number>();
    for (let at: Node | null = active; at; at = at.parentNode) {
      path.set(at, path.size);
    }
    let found: string | undefined;
    let nearest = Infinity;
    for (const key of keys()) {
      const place = path.get(element(key) as Node) ?? Infinity;
      if (place < nearest) [found, nearest] = [key, place];
    }
    if (found === undefined || isNested?.(active, found)) return;
    enter(active as HTMLElement, found);
  };
  let isLive = false;
  ctx.effect(() => {
    isLive = true;
    if (focused.get() !== null && !isKnown()) focused.set(null);
    // Once all has started: what the items are can still change with it, such
    // as a calendar's week in the page's language.
    ctx.afterFlush(() => {
      if (isLive) ctx.batch(() => look());
    });
    return () => {
      isLive = false;
    };
  });
  let last: string | null = null;
  ctx.watch(
    () => {
      const key = focused.get();
      return key === null ? null : (element(key) ?? null);
    },
    (now, before) => {
      const previous = last;
      last = focused.get();
      // One that was gone comes back: it has no focus any more.
      if (now && !before && previous !== null && previous === last) {
        if (!isKnown()) focused.set(null);
        return;
      }
      // Focus moved on, or left: the item keeps the element it had.
      if (!before || previous === null || element(previous) === before) return;
      // Once every item has its element.
      ctx.afterFlush(() => {
        if (!isLive) return;
        ctx.batch(() => {
          // Also where it has focus: the list has to know the new element.
          look(focused.get() === previous);
          if (focused.get() === previous) regainLater(previous);
        });
      });
    },
  );
  // The items in another order: the element is the same, so nobody tells.
  ctx.watch(keys, (now) => {
    shown = now;
    const key = focused.get() ?? taken;
    if (key !== null) regainLater(key);
  });
  /**
   * Looks once the render that moved focus is over: a microtask later, and
   * one more, since React hands over an item's element in one of its own when
   * the list's component doesn't render.
   */
  const lookLater = () =>
    queueMicrotask(() =>
      queueMicrotask(() => {
        if (isLive) ctx.batch(() => look());
      }),
    );
  if (part) {
    let isQueued = false;
    ctx.itemEffect(part, () => {
      // Once for all the items of a render.
      if (isQueued) return;
      isQueued = true;
      ctx.afterFlush(() => {
        isQueued = false;
        lookLater();
      });
    });
  }
  elementEffect(
    ctx,
    () => root() ?? null,
    (around) => {
      let top: EventTarget | null = null;
      const onFocusIn = () => {
        gone = null;
        if (isKnown() || isPassing?.()) return;
        // The items' own handlers come first, and may sit above the list, as
        // React's do. The browser runs microtasks between two listeners, so
        // the event ends at the window.
        // Focus that moves inside a shadow root is heard nowhere above it.
        // Asked now: the list can have moved into one since it attached.
        const tree = around.getRootNode();
        top?.removeEventListener('focusin', lookLater);
        top = 'host' in tree ? tree : around.ownerDocument.defaultView;
        top?.addEventListener('focusin', lookLater, { once: true });
      };
      // A person moves focus on: between two listeners of the events that tell
      // of it the browser runs microtasks, and focus is nowhere then, so a
      // render that the app starts there finds it lost. This listener comes
      // first. After a render that took focus, the keys or the element are
      // others by the time of its microtask.
      const above = around.getRootNode();
      const onLeave = () => {
        const key = focused.get();
        const left = key === null ? null : element(key);
        if (!left) return;
        const before = shown;
        isBatched = true;
        ctx.afterFlush(() => (isBatched = false));
        queueMicrotask(() => {
          if (!left.isConnected || holdsFocus(left)) return;
          if (shown === before && element(key!) === left) gone = key;
        });
      };
      above.addEventListener('blur', onLeave, true);
      above.addEventListener('change', onLeave, true);
      around.addEventListener('focusin', onFocusIn);
      // It can have come with this element, before anybody listened.
      lookLater();
      return () => {
        above.removeEventListener('blur', onLeave, true);
        above.removeEventListener('change', onLeave, true);
        around.removeEventListener('focusin', onFocusIn);
        top?.removeEventListener('focusin', lookLater);
      };
    },
  );
  ctx.effect(() => {
    shown = keys();
  });
  // Looks at the keys as focus leaves, since nothing else tells an app that
  // takes focus with `blur()` from a render that does, as Vue's: an event of
  // each is the same, and both can come in one task. In Vue's render the keys
  // are new by then. React reports none of what it takes. Without this, an item
  // takes back focus that the app has just taken from it.
  // Not told apart: a `blur()` in an effect or a `ref` of the render itself,
  // where the item may have lost its focus already.
  return (key) => {
    if (isBatched || keys() === shown || keys().join() === shown.join()) {
      gone = key;
      return;
    }
    taken = key;
    queueMicrotask(() => queueMicrotask(() => (taken = null)));
  };
}
