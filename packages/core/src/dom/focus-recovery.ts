/**
 * Focus recovery for a composite of items (issue #113): when the item that
 * holds focus leaves the collection (a chip deleted, a tab closed) or can no
 * longer take focus, focus moves to the next item of the old order that can,
 * else the previous one, else `container()`, instead of falling to the page.
 * When disabled items can take focus, an enabled one is preferred, as in
 * Cube UI Kit.
 * It is Listbox's rule; Listbox keeps its own code for it, since it also
 * moves its virtual focus and pins virtualized rows, and shares
 * `isFocusLost()`.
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
 * - A person who leaves goes where they want to (#726). An app may remove the
 *   item as it hears that focus leaves, when focus is nowhere yet: whoever
 *   moves focus on asks `wasLeft()`, or `isFocusLost()` with the item's element.
 * - Focus moves without scrolling, as Listbox's does. An item that isn't
 *   rendered, like a row a virtualized list scrolled away, is skipped,
 *   unless `focusUnrendered()` takes it: roving focus scrolls such a row
 *   into view and focuses it once it renders, as virtualized Listbox does.
 *
 * Spread `itemProps(key)` into each item's part props: its `focusin` and
 * `focusout` handlers note the item that holds focus, and keep it while its
 * element leaves the page, which some browsers report as a `focusout` too.
 * Its `focusin` also marks the item's element (`markRecoverable()`), so
 * focus within doesn't end for the moment focus spends on the page.
 */

import type { ListCollection } from '../collections';
import { focusedElementIn, holdsFocus } from './focusable';
import type {
  DomItemHandlers,
  DomKeyedPartProps,
  InteractionContext,
} from './types';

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
  left.delete(element);
  const tree = element.getRootNode();
  if (followed.has(tree)) return;
  followed.add(tree);
  // Stays for the tree's life, as the modality tracker's listeners do.
  tree.addEventListener('blur', noteLeaving, true);
  tree.addEventListener('change', noteLeaving, true);
}

/** The marked elements that a person has left since they had focus last. */
const left = new WeakSet<Node>();
/** The documents and shadow roots with `noteLeaving()`. */
const followed = new WeakSet<Node>();

/**
 * Notes a person who leaves a marked element, before the app hears of it: one
 * that removes the item then would have focus moved on to the next item, and
 * the person couldn't leave (#726).
 *
 * Between two listeners of an event of its own, the browser runs microtasks:
 * the event is still under way in this one. After an event that a script
 * causes, such as by removing the focused element, they run once the script is
 * done, and the event is over. A `focus()` of a script, as a modal's for Tab,
 * says itself where focus goes.
 */
function noteLeaving(event: Event): void {
  const items = (event.composedPath() as Element[]).filter(isMarked);
  const next = (event as FocusEvent).relatedTarget as Node | null | undefined;
  for (const item of items) {
    if (next && !item.contains(next)) left.add(item);
  }
  queueMicrotask(() => {
    if (event.eventPhase === Event.NONE) return;
    for (const item of items) {
      // A window that loses focus leaves it with its element.
      if (!holdsFocus(item)) left.add(item);
    }
  });
}

/** Whether a person has left the item's element since it had focus last. */
export const wasLeft = (element: Element | null): boolean =>
  element !== null && left.has(element);

const isMarked = (node: Node): boolean => {
  const view = node.ownerDocument?.defaultView;
  return !!view && recoverableIn(view).has(node as Element);
};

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
  /**
   * Moves focus to an item that isn't rendered, such as a row a
   * virtualized list scrolled away, and says whether it will. Without it,
   * or when it returns `false`, recovery skips the item.
   */
  focusUnrendered?(key: string): boolean;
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
  /** An item took focus unheard: `active` is the item, or a control in it. */
  enter(active: HTMLElement | null, key: string): void;
  /** `focusin` and `focusout` for the item part, the same for every item. */
  readonly handlers: DomItemHandlers;
  /** An item's part props: the handlers. */
  itemProps(key: string): DomKeyedPartProps;
}

/**
 * Whether focus is lost as an item can't hold it any more: on the page's body,
 * nowhere, or still in `element`, the item's. Focus that went elsewhere
 * meanwhile stays there, and so does focus that a person has just taken from
 * the item: it isn't where they sent it yet. Ask once the adapter has removed
 * the element.
 */
export function isFocusLost(
  doc: Document | undefined,
  element: Element | null,
): boolean {
  if (wasLeft(element)) return false;
  const active = doc?.activeElement;
  // Still in the item, read in its own tree: in a shadow root the document's
  // active element is the host.
  return (
    !active || active === doc.body || !active.isConnected || holdsFocus(element)
  );
}

export function createFocusRecovery(
  ctx: Pick<InteractionContext, 'watch' | 'effect'>,
  options: FocusRecoveryOptions,
): FocusRecovery {
  // Nothing renders these, so they aren't state.
  let held: string | null = null;
  let heldElement: HTMLElement | null = null;

  const canFocus = (key: string) =>
    options.isItemFocusable?.(key) ?? options.collection().isEnabled(key);

  /**
   * Moves focus on from `lost`: to the element `fallback()` chose, else
   * the next item of the old order that can take focus, else the previous,
   * else the container.
   */
  const recover = (lost: LostFocus, keys: readonly string[]) => {
    const focusOn = (element: HTMLElement | null) => {
      if (element?.isConnected) element.focus({ preventScroll: true });
    };
    const chosen = options.fallback?.(lost);
    if (chosen !== undefined) {
      focusOn(chosen);
      return;
    }
    const list = options.collection();
    /** Whether focus moved to the item, or will once it renders. */
    const tryItem = (key: string | undefined, isEnabledOnly: boolean) => {
      if (key === undefined || key === lost.key || !canFocus(key)) return false;
      if (isEnabledOnly && !list.isEnabled(key)) return false;
      const element = options.element(key);
      if (element?.isConnected) {
        focusOn(element);
        return true;
      }
      return options.focusUnrendered?.(key) ?? false;
    };
    // An enabled item first, when disabled ones can take focus too.
    for (const isEnabledOnly of [true, false]) {
      for (let index = lost.index + 1; index < keys.length; index++) {
        if (tryItem(keys[index], isEnabledOnly)) return;
      }
      for (let index = lost.index - 1; index >= 0; index--) {
        if (tryItem(keys[index], isEnabledOnly)) return;
      }
    }
    focusOn(options.container?.() ?? null);
  };

  // A list that starts again may have lost focus without hearing of it
  // (`followFocusedItem()`), and then has none to give back.
  ctx.effect(() => {
    if (holdsFocus(heldElement)) return;
    held = null;
    heldElement = null;
  });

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
      if (isFocusLost(doc, lost.element)) recover(lost, previous.keys);
    });
  });

  const enter = (active: HTMLElement | null, key: string) => {
    held = key;
    heldElement = options.element(key) ?? active;
    if (heldElement) markRecoverable(heldElement);
  };
  const handlers: DomItemHandlers = {
    focusin: (event, key) => enter(event.target as HTMLElement | null, key),
    focusout(_event, key) {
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
  };
  return {
    heldKey: () => held,
    enter,
    handlers,
    itemProps: (key) => ({ key, attrs: {}, on: handlers }),
  };
}
