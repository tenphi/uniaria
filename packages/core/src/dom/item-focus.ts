/**
 * The item with DOM focus, which a list knows from its items' `focusin` and
 * `focusout`.
 *
 * Four things a list doesn't hear:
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
 *
 * So a list asks the page where focus is as it starts, as its root attaches,
 * as focus comes in onto nothing it knows, and as the focused item's element
 * changes. It looks for the item only while the list holds focus, and once
 * each time: a list may have thousands of items.
 */
import { focusedElementIn, holdsFocus } from './focusable';
import type { InteractionContext, ItemInteractionContext } from './types';
import { elementEffect, followItems } from './types';

export interface FocusedItemOptions {
  readonly keys: () => readonly string[];
  element(key: string): Element | null | undefined;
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
 * unheard.
 */
export function followFocusedItem(
  ctx: Pick<ItemInteractionContext, 'watchItems'> & InteractionContext,
  focused: { get(): string | null; set(key: null): void },
  { keys, element, root, enter, isPassing, isNested }: FocusedItemOptions,
): void {
  followItems(ctx, focused.get);
  /**
   * Whether the list has an item that holds focus. One that lost it unheard
   * doesn't count: React tells nothing as it replaces the focused item.
   */
  const isKnown = () => {
    const key = focused.get();
    return key !== null && holdsFocus(element(key));
  };
  const look = () => {
    if (isKnown()) return;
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
      if (isLive) ctx.batch(look);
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
    (_now, before) => {
      const previous = last;
      last = focused.get();
      // Focus moved on, or left: the item keeps the element it had.
      if (!before || previous === null || element(previous) === before) return;
      // Once every item has its element.
      ctx.afterFlush(() => {
        if (!isLive) return;
        ctx.batch(() => {
          look();
          // An item without an element is one that left: recovery's.
          if (focused.get() === previous && element(previous) && !isKnown()) {
            focused.set(null);
          }
        });
      });
    },
  );
  /**
   * Looks once the render that moved focus is over: a microtask later, and
   * one more, since React hands over an item's element in one of its own when
   * the list's component doesn't render.
   */
  const lookLater = () =>
    queueMicrotask(() =>
      queueMicrotask(() => {
        if (isLive) ctx.batch(look);
      }),
    );
  elementEffect(
    ctx,
    () => root() ?? null,
    (around) => {
      let top: EventTarget | null = null;
      const onFocusIn = () => {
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
      around.addEventListener('focusin', onFocusIn);
      // It can have come with this element, before anybody listened.
      lookLater();
      return () => {
        around.removeEventListener('focusin', onFocusIn);
        top?.removeEventListener('focusin', lookLater);
      };
    },
  );
}
