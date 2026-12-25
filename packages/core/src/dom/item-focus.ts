/**
 * The item with DOM focus, which a list knows from its items' `focusin` and
 * `focusout`.
 *
 * Two things a list doesn't hear:
 *
 * - **Focus that left while it was stopped.** Vue's `<KeepAlive>` takes the
 *   whole list out of the page, and WebKit and Firefox report no `focusout`
 *   then.
 * - **Focus that came before the list knew the item** (#635): React's
 *   `autoFocus`, or a person who was faster than the page's script. The item
 *   may also join a list that runs already: then only the root hears of it.
 *
 * So a list asks the page where focus is as it starts, and as focus comes in
 * onto nothing it knows. It looks for the item only while the list holds
 * focus, and once each time: a list may have thousands of items.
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
   * Takes the item found, as its `focusin` would: `active` is the item, or a
   * control in it.
   */
  enter(active: HTMLElement, key: string): void;
  /** Whether focus comes in now that the list moves for a moment only. */
  isPassing?(): boolean;
}

/**
 * Has the item with focus written again as focus moves, forgets one that no
 * longer holds it once the list starts again, and finds one that got focus
 * unheard.
 */
export function followFocusedItem(
  ctx: Pick<ItemInteractionContext, 'watchItems'> & InteractionContext,
  focused: { get(): string | null; set(key: null): void },
  { keys, element, root, enter, isPassing }: FocusedItemOptions,
): void {
  followItems(ctx, focused.get);
  const look = () => {
    if (focused.get() !== null) return;
    const rendered = () => {
      for (const key of keys()) if (element(key)) return element(key);
      return null;
    };
    const around = root() ?? rendered();
    const active = around && focusedElementIn(around);
    if (!active || (root() && !root()!.contains(active))) return;
    const key = keys().find((each) => element(each)?.contains(active));
    if (key !== undefined) enter(active as HTMLElement, key);
  };
  ctx.effect(() => {
    const key = focused.get();
    if (key !== null && !holdsFocus(element(key))) focused.set(null);
    look();
  });
  elementEffect(
    ctx,
    () => root() ?? null,
    (around) => {
      const view = around.ownerDocument.defaultView;
      // The items' own handlers come first, and may sit above the list, as
      // React's do. The browser runs microtasks between two listeners, so
      // the event ends at the window; and a render that focused the item
      // ends before the microtask.
      const onEnd = () =>
        queueMicrotask(() => {
          if (focused.get() === null) ctx.batch(look);
        });
      const onFocusIn = () => {
        if (focused.get() !== null || isPassing?.()) return;
        view?.addEventListener('focusin', onEnd, { once: true });
      };
      around.addEventListener('focusin', onFocusIn);
      return () => {
        around.removeEventListener('focusin', onFocusIn);
        view?.removeEventListener('focusin', onEnd);
      };
    },
  );
}
