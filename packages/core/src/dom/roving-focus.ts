/**
 * Roving focus for a composite of items (public behaviors spec, issue #92):
 * a toolbar, a tab list, a row of chips. One item is in the Tab order, and
 * the arrow keys, Home and End move DOM focus between the items, as the
 * WAI-ARIA Authoring Practices' roving tabindex describes.
 *
 * - The tab stop is the item focused last, else `initialKey()` (a tab list's
 *   selected tab), else the first enabled item.
 * - The arrows follow `axis()` (horizontal by default) and the reading
 *   direction of `root()`: right to left, Left and Right swap.
 * - With `isWrapping()`, moving past an end wraps to the other.
 * - `onMove()` runs after a key moved focus: a tab list selects the tab
 *   there (selection follows focus).
 * - Disabled items are skipped, unless `isFocusableWhenDisabled()` keeps
 *   them in the arrow order, as the APG suggests for a toolbar or a menu
 *   (issue #113). An enabled item still takes the tab stop first.
 * - `move()` replaces the arrows, Home and End with another layout, such as
 *   a grid's rows: it names the item a key moves focus to.
 * - When the focused item leaves the collection (a chip deleted) or can't
 *   take focus anymore, focus moves to the next item, else the previous one,
 *   instead of falling to the page (`createFocusRecovery`).
 * - Focus moves without the browser's scroll, which centers the item in
 *   Chromium, then scrolls it just into view, as React Aria's collections
 *   do.
 * - A key an IME composition owns moves nothing, as in React Aria.
 *
 * The items are data (`collection()`), and a definition renders them as item
 * parts: spread `itemProps(key)` into its `connectItem()`.
 */

import type { ArrowAxis, ListCollection } from '../collections';
import { arrowDirection } from '../collections';
import { isComposing } from './events';
import { createFocusRecovery } from './focus-recovery';
import { isRtl } from './locale';
import type { LostFocus } from './focus-recovery';
import type { DomPartProps, InteractionContext } from './types';
import { mergeHandlers } from './types';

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
  /** Disabled items stay in the arrow order and can take focus. */
  readonly isFocusableWhenDisabled?: () => boolean;
  /**
   * The item a key moves focus to from `key`, replacing the arrows, Home
   * and End: a grid's rows, items placed on screen. `null` or `undefined`
   * leaves the key alone. A key with Alt never reaches it, and an item that
   * can't take focus is ignored.
   */
  move?(key: string, event: KeyboardEvent): string | null | undefined;
  /** After a key moved focus to `key`. */
  onMove?(key: string, event: KeyboardEvent): void;
  /**
   * Where focus goes when the focused item leaves, instead of the next item
   * or the previous one; `null` lets it fall to the page, and `undefined`
   * keeps the rule (a tree focuses the branch that closed around the item,
   * else the rule).
   */
  fallback?(lost: LostFocus): HTMLElement | null | undefined;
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

  const isFocusableWhenDisabled = () =>
    options.isFocusableWhenDisabled?.() ?? false;
  /** Whether an item can take focus now. */
  const canFocus = (key: string) => {
    const list = options.collection();
    return isFocusableWhenDisabled()
      ? list.get(key) !== undefined
      : list.isEnabled(key);
  };

  const tabStop = (): string | null => {
    const list = options.collection();
    const remembered = last.get();
    if (remembered !== null && canFocus(remembered)) return remembered;
    const initial = options.initialKey?.() ?? null;
    if (initial !== null && list.isEnabled(initial)) return initial;
    return (
      list.first() ?? (isFocusableWhenDisabled() ? list.keys[0] : null) ?? null
    );
  };

  // A new tab stop rewrites the items that gain and lose `tabindex="0"`.
  ctx.watch(tabStop, (next, previous) => {
    ctx.invalidateItems([next, previous].filter((key) => key !== null));
  });

  const recovery = createFocusRecovery(ctx, {
    collection: options.collection,
    element: (key) => options.element(key),
    isItemFocusable: canFocus,
    ...(options.fallback ? { fallback: options.fallback } : {}),
  });

  const focus = (key: string) => {
    const element = options.element(key);
    if (!element) return;
    element.focus({ preventScroll: true });
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  /** The item the arrows, Home and End move to, or `undefined` for another key. */
  const arrowTarget = (key: string, event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return undefined;
    const list = options.collection();
    const isWrapping = options.isWrapping?.() ?? false;
    const direction = arrowDirection(event.key, {
      axis: options.axis?.() ?? 'horizontal',
      isRtl: isRtl(options.root?.()),
    });
    if (!isFocusableWhenDisabled()) {
      if (direction !== null) {
        return direction > 0
          ? list.next(key, isWrapping)
          : list.previous(key, isWrapping);
      }
      if (event.key === 'Home') return list.first();
      if (event.key === 'End') return list.last();
      return undefined;
    }
    // Every item, disabled ones included.
    const { keys } = list;
    if (direction !== null) {
      const index = keys.indexOf(key);
      if (index < 0) return keys[0] ?? null;
      const next = index + direction;
      if (next >= 0 && next < keys.length) return keys[next]!;
      if (!isWrapping) return null;
      return keys[next < 0 ? keys.length - 1 : 0] ?? null;
    }
    if (event.key === 'Home') return keys[0] ?? null;
    if (event.key === 'End') return keys[keys.length - 1] ?? null;
    return undefined;
  };

  const onKeyDown = (key: string, event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || isComposing(event)) return;
    const target = options.move
      ? options.move(key, event)
      : arrowTarget(key, event);
    if (target === undefined || (options.move && target === null)) return;
    event.preventDefault();
    if (target === null || target === key || !canFocus(target)) return;
    focus(target);
    options.onMove?.(target, event);
  };

  return {
    tabStop,
    focusedKey: () => focused.get(),
    focus,
    itemProps: (key) => ({
      attrs: { tabindex: key === tabStop() ? '0' : '-1' },
      on: mergeHandlers(recovery.itemProps(key).on ?? {}, {
        focusin: () =>
          ctx.batch(() => {
            focused.set(key);
            last.set(key);
          }),
        focusout: () => {
          if (focused.get() === key) focused.set(null);
        },
        keydown: (event) => onKeyDown(key, event),
      }),
    }),
  };
}
