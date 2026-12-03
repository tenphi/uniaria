/**
 * Roving focus for a composite of items (public behaviors spec, issue #92):
 * a toolbar, a tab list, a row of chips. One item is in the Tab order, and
 * the arrow keys, Home and End move DOM focus between the enabled items, as
 * the WAI-ARIA Authoring Practices' roving tabindex describes.
 *
 * - The tab stop is the item focused last, else `initialKey()` (a tab list's
 *   selected tab), else the first enabled item.
 * - The arrows follow `axis()` (horizontal by default) and the reading
 *   direction of `root()`: right to left, Left and Right swap.
 * - With `isWrapping()`, moving past an end wraps to the other.
 * - `onMove()` runs after a key moved focus: a tab list selects the tab
 *   there (selection follows focus).
 *
 * The items are data (`collection()`), so disabled items are skipped and a
 * definition renders them as item parts: spread `itemProps(key)` into its
 * `connectItem()`.
 */

import type { ArrowAxis, ListCollection } from '../collections';
import { arrowDirection } from '../collections';
import type { DomPartProps, InteractionContext } from './types';

export interface RovingFocusOptions {
  readonly collection: () => ListCollection<unknown>;
  /** The element of an item, from its key: `ctx.itemElement('item', key)`. */
  element(key: string): HTMLElement | null;
  /** The element whose reading direction the arrows follow. */
  readonly root?: () => Element | null;
  /** Which arrows move; horizontal by default. */
  readonly axis?: () => ArrowAxis;
  readonly isWrapping?: () => boolean;
  /** Where Tab enters before any item had focus. */
  readonly initialKey?: () => string | null;
  /** After a key moved focus to `key`. */
  onMove?(key: string, event: KeyboardEvent): void;
}

export interface RovingFocus {
  /** The item in the Tab order, or `null` when none can take focus. */
  tabStop(): string | null;
  /** The item with DOM focus, or `null`. */
  focusedKey(): string | null;
  /** An item's `tabindex` and handlers, for its part props. */
  itemProps(key: string): DomPartProps;
  /** Moves focus to an item, which becomes the tab stop. */
  focus(key: string): void;
}

export function createRovingFocus(
  ctx: InteractionContext & {
    invalidateItems(keys?: Iterable<string>): void;
  },
  options: RovingFocusOptions,
): RovingFocus {
  const focused = ctx.state<string | null>(null);
  const last = ctx.state<string | null>(null);

  const tabStop = (): string | null => {
    const list = options.collection();
    const remembered = last.get();
    if (remembered !== null && list.isEnabled(remembered)) return remembered;
    const initial = options.initialKey?.() ?? null;
    if (initial !== null && list.isEnabled(initial)) return initial;
    return list.first();
  };

  // A new tab stop rewrites the items that gain and lose `tabindex="0"`.
  ctx.watch(tabStop, (next, previous) => {
    ctx.invalidateItems([next, previous].filter((key) => key !== null));
  });

  const focus = (key: string) => {
    options.element(key)?.focus();
  };

  const isRtl = () => {
    const root = options.root?.();
    const view = root?.ownerDocument.defaultView;
    return !!root && view?.getComputedStyle(root).direction === 'rtl';
  };

  const onKeyDown = (key: string, event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey) return;
    if (event.metaKey || event.shiftKey) return;
    const list = options.collection();
    const isWrapping = options.isWrapping?.() ?? false;
    const direction = arrowDirection(event.key, {
      axis: options.axis?.() ?? 'horizontal',
      isRtl: isRtl(),
    });
    let target: string | null;
    if (direction !== null) {
      target =
        direction > 0
          ? list.next(key, isWrapping)
          : list.previous(key, isWrapping);
    } else if (event.key === 'Home') {
      target = list.first();
    } else if (event.key === 'End') {
      target = list.last();
    } else {
      return;
    }
    event.preventDefault();
    if (target === null || target === key) return;
    focus(target);
    options.onMove?.(target, event);
  };

  return {
    tabStop,
    focusedKey: () => focused.get(),
    focus,
    itemProps: (key) => ({
      attrs: { tabindex: key === tabStop() ? '0' : '-1' },
      on: {
        focusin: () =>
          ctx.batch(() => {
            focused.set(key);
            last.set(key);
          }),
        focusout: () => {
          if (focused.get() === key) focused.set(null);
        },
        keydown: (event) => onKeyDown(key, event),
      },
    }),
  };
}
