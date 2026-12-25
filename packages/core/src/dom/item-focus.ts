/**
 * The item with DOM focus, which a list knows from its items' `focusin` and
 * `focusout`. Some changes come without either, so the list asks the page:
 *
 * - **It starts again.** Vue's `<KeepAlive>` takes the whole list out of the
 *   page, and WebKit and Firefox report no `focusout` then.
 * - **The focused element goes to another item** (#607), as in another order
 *   under index keys. The browser, whose focus stays on it, says nothing.
 * - **The focused item gets a new element** (#607), and focus is lost with the
 *   old one. React runs no handler for the `focusout` in its own commit, and
 *   Firefox and WebKit fire none.
 */
import { holdsFocus } from './focusable';
import type { ItemInteractionContext } from './types';
import { followItems } from './types';

export interface FocusedItemOptions {
  element(key: string): HTMLElement | null;
  keys(): readonly string[];
  /** `key` has focus now, on the element that had it for another item. */
  onMove?(key: string, element: HTMLElement): void;
}

/**
 * Has the item with focus written again as focus moves, and keeps it the one
 * whose element has focus.
 */
export function followFocusedItem(
  ctx: Pick<
    ItemInteractionContext,
    'watchItems' | 'effect' | 'watch' | 'batch' | 'afterFlush'
  >,
  focused: { get(): string | null; set(key: string | null): void },
  options: FocusedItemOptions,
): void {
  const { element } = options;
  followItems(ctx, focused.get);
  ctx.effect(() => {
    const key = focused.get();
    if (key !== null && !holdsFocus(element(key))) focused.set(null);
  });

  let last: string | null = null;
  ctx.watch(
    () => {
      const key = focused.get();
      return key === null ? null : element(key);
    },
    (_now, before) => {
      const previous = last;
      last = focused.get();
      // Focus moved on, or left: the item keeps the element it had.
      if (!before || previous === null || element(previous) === before) return;
      ctx.afterFlush(() => {
        const held = focused.get();
        let key: string | null | undefined;
        if (holdsFocus(before)) {
          key = options.keys().find((each) => element(each) === before);
        } else if (held === previous && element(previous)) {
          // An item without an element is one that left: recovery's.
          key = holdsFocus(element(previous)) ? previous : null;
        }
        if (key === undefined || key === held) return;
        ctx.batch(() => {
          focused.set(key);
          if (key !== null) options.onMove?.(key, before);
        });
      });
    },
  );
}
