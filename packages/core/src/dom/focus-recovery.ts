/**
 * Focus recovery for a composite of items (issue #113): when the item that
 * holds focus leaves the collection (a chip deleted, a tab closed) or can no
 * longer take focus, focus moves to the next item of the old order that can,
 * else the previous one, else `container()`, instead of falling to the page.
 * When disabled items can take focus, an enabled one is preferred, as in
 * Cube UI Kit.
 * It is Listbox's rule; Listbox keeps its own code for it, since it also
 * moves its virtual focus and pins virtualized rows.
 *
 * - It follows the data, not the DOM, so it works the same in every adapter:
 *   after a flush that changed `collection()`, a focused item that can't
 *   take focus anymore loses it, a microtask later, once the adapter has
 *   removed its element.
 * - Focus moves only if it is lost: on the page's body, nowhere, or still in
 *   the item's element (a disabled item keeps it). Focus that went elsewhere
 *   meanwhile, such as into a dialog the removal opened, stays there.
 *   Whether focus is in the item is read in the item's own tree, so it
 *   holds in a shadow root, where the document's active element is the
 *   host.
 * - Focus moves without scrolling, as Listbox's does.
 *
 * Spread `itemProps(key)` into each item's part props: its `focusin` and
 * `focusout` handlers note the item that holds focus, and keep it while its
 * element leaves the page, which some browsers report as a `focusout` too.
 * Its `focusin` also marks the item's element (`markRecoverable()`), so
 * focus within doesn't end for the moment focus spends on the page.
 */

import type { ListCollection } from '../collections';
import { focusedElementIn } from './focusable';
import type { DomPartProps, InteractionContext } from './types';

const RECOVERABLE = Symbol.for('@uniaria/recoverable-focus/v1');

type RecoverableWindow = Window & { [RECOVERABLE]?: WeakSet<Element> };

/** The marked elements of a window, shared by copies of UniAria. */
function recoverableIn(view: Window): WeakSet<Element> {
  return ((view as RecoverableWindow)[RECOVERABLE] ??= new WeakSet());
}

/**
 * Marks an item element whose list moves focus back inside when the
 * element leaves the page while focused: `createFocusRecovery()`'s items,
 * Listbox's options and Tabs' tabs. Chromium reports that removal as focus
 * leaving for nowhere while the element is still in the page, so focus
 * within (`createFocusWithin`) waits for focus to come back before it ends.
 */
export function markRecoverable(element: Element): void {
  const view = element.ownerDocument.defaultView;
  if (view) recoverableIn(view).add(element);
}

/** Whether `node` is inside an element `markRecoverable()` marked. */
export function isRecoverable(node: Node | null): boolean {
  const view = node?.ownerDocument?.defaultView;
  if (!view) return false;
  const marked = recoverableIn(view);
  for (let current: Node | null = node; current; current = current.parentNode) {
    if (marked.has(current as Element)) return true;
  }
  return false;
}

/** An item that held focus when it left or stopped taking focus. */
export interface LostFocus {
  readonly key: string;
  /** Its index in the order it had then (`collection().keys`). */
  readonly index: number;
  /** The element that held focus, which may have left the page. */
  readonly element: HTMLElement | null;
}

export interface FocusRecoveryOptions {
  readonly collection: () => ListCollection<unknown>;
  /** The element of an item, from its key: `ctx.itemElement('item', key)`. */
  element(key: string): HTMLElement | null;
  /** Whether an item can take focus now; enabled items by default. */
  isItemFocusable?(key: string): boolean;
  /** Where focus goes when no item can take it, such as the list itself. */
  readonly container?: () => HTMLElement | null;
  /**
   * Replaces the rule: the element to focus instead of `lost`, `null` to
   * let focus fall to the page, or `undefined` to keep the rule for this
   * item.
   */
  fallback?(lost: LostFocus): HTMLElement | null | undefined;
}

export interface FocusRecovery {
  /** The item that holds focus, kept while its element leaves the page. */
  heldKey(): string | null;
  /** An item's `focusin` and `focusout` handlers, for its part props. */
  itemProps(key: string): DomPartProps;
}

export function createFocusRecovery(
  ctx: Pick<InteractionContext, 'watch'>,
  options: FocusRecoveryOptions,
): FocusRecovery {
  // Nothing renders these, so they aren't state.
  let held: string | null = null;
  let heldElement: HTMLElement | null = null;

  const canFocus = (key: string) =>
    options.isItemFocusable?.(key) ?? options.collection().isEnabled(key);

  const target = (lost: LostFocus, keys: readonly string[]) => {
    const chosen = options.fallback?.(lost);
    if (chosen !== undefined) return chosen;
    const list = options.collection();
    const elementOf = (key: string | undefined, isEnabledOnly: boolean) => {
      if (key === undefined || key === lost.key || !canFocus(key)) return null;
      if (isEnabledOnly && !list.isEnabled(key)) return null;
      const element = options.element(key);
      return element?.isConnected ? element : null;
    };
    // An enabled item first, when disabled ones can take focus too.
    for (const isEnabledOnly of [true, false]) {
      for (let index = lost.index + 1; index < keys.length; index++) {
        const element = elementOf(keys[index], isEnabledOnly);
        if (element) return element;
      }
      for (let index = lost.index - 1; index >= 0; index--) {
        const element = elementOf(keys[index], isEnabledOnly);
        if (element) return element;
      }
    }
    return options.container?.() ?? null;
  };

  ctx.watch(options.collection, (_next, previous) => {
    const key = held;
    if (key === null || canFocus(key)) return;
    const option = previous.get(key);
    if (!option) return;
    const lost: LostFocus = { key, index: option.index, element: heldElement };
    held = null;
    heldElement = null;
    const doc = lost.element?.ownerDocument;
    queueMicrotask(() => {
      const active = doc?.activeElement ?? null;
      // Still in the item, read in its own tree: in a shadow root the
      // document's active element is the host.
      const isLost =
        !active ||
        active === doc?.body ||
        !active.isConnected ||
        (!!lost.element &&
          lost.element.contains(focusedElementIn(lost.element)));
      if (!isLost) return;
      const next = target(lost, previous.keys);
      if (next?.isConnected) next.focus({ preventScroll: true });
    });
  });

  return {
    heldKey: () => held,
    itemProps: (key) => ({
      attrs: {},
      on: {
        focusin: (event) => {
          held = key;
          heldElement =
            options.element(key) ?? (event.target as HTMLElement | null);
          if (heldElement) markRecoverable(heldElement);
        },
        focusout: () => {
          if (held !== key) return;
          const element = heldElement;
          queueMicrotask(() => {
            if (held !== key || heldElement !== element || !element) return;
            if (!element.isConnected) return;
            if (element.contains(focusedElementIn(element))) return;
            held = null;
            heldElement = null;
          });
        },
      },
    }),
  };
}
