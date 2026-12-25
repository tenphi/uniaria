/**
 * The item with DOM focus, which a list knows from its items' `focusin` and
 * `focusout`.
 *
 * A list can lose focus without hearing of it: Vue's `<KeepAlive>` takes the
 * whole list out of the page, and WebKit and Firefox report no `focusout`
 * then. So a list that starts again asks the page where focus is.
 */
import { holdsFocus } from './focusable';
import type { ItemInteractionContext } from './types';
import { followItems } from './types';

/**
 * Has the item with focus written again as focus moves, and forgets one that
 * no longer holds it once the list starts again.
 */
export function followFocusedItem(
  ctx: Pick<ItemInteractionContext, 'watch' | 'invalidateItems' | 'effect'>,
  focused: { get(): string | null; set(key: null): void },
  element: (key: string) => Element | null | undefined,
): void {
  followItems(ctx, focused.get);
  ctx.effect(() => {
    const key = focused.get();
    if (key !== null && !holdsFocus(element(key))) focused.set(null);
  });
}
