/**
 * Roving focus for a composite of items (public behaviors spec, issue #92):
 * a toolbar, a tab list, a row of chips. One item is in the Tab order, and
 * the arrow keys, Home and End move DOM focus between the items, as the
 * WAI-ARIA Authoring Practices' roving tabindex describes.
 *
 * - The tab stop is the item focused last, else `initialKey()` (a tab list's
 *   selected tab), else the first enabled item. `setTabStop()` sets the
 *   item focused last without focusing it, so focus on the root goes there
 *   next (a menu opening on its first or last item).
 * - The arrows follow `axis()` (horizontal by default) and the reading
 *   direction of `root()`, else of the focused item: right to left, Left
 *   and Right swap.
 * - With `isWrapping()`, moving past an end wraps to the other.
 * - `onMove()` runs after a key moved focus: a tab list selects the tab
 *   there (selection follows focus).
 * - Shift and Ctrl (Alt on Apple devices) with an arrow, Home or End move
 *   focus as the plain key does, as in React Aria's collections, and
 *   `onMove()` gets what they ask (`navigationIntentOf`): a list that
 *   selects extends its selection on Shift and leaves it alone on Ctrl.
 *   Combinations the page keeps, such as Alt with Left (back) off Apple
 *   devices and Command with an arrow on a Mac, move nothing.
 * - Disabled items are skipped, unless `isFocusableWhenDisabled()` keeps
 *   them in the arrow order, as the APG suggests for a toolbar or a menu
 *   (issue #113). An enabled item still takes the tab stop first.
 * - `move()` replaces the arrows, Home and End with another layout, such as
 *   a grid's rows: it names the item a key moves focus to.
 * - When the focused item leaves the collection (a chip deleted) or can't
 *   take focus anymore, focus moves to the next item, else the previous one,
 *   instead of falling to the page (`createFocusRecovery`). When the item
 *   focused last leaves while focus is elsewhere, the tab stop moves to its
 *   neighbour the same way, as React Aria's lists do, rather than back to
 *   the first item. `fallback()` replaces the rule for both.
 * - An item `focus()` or a move names that isn't rendered yet (next month's
 *   day, a virtualized row) is remembered: it takes the tab stop once it is
 *   an item, and focus once its element attaches, unless focus went
 *   somewhere else meanwhile (UI SDK's pending move). So is one `focus()`
 *   names that can't take focus yet, such as a disabled item, until it can.
 *   A move to a key the collection lacks still reaches `onMove()`, so the
 *   definition can render it. The wait ends after `PENDING_MS`. In a shadow
 *   root, focus is read in the composite's own tree, since the document's
 *   active element is the host.
 * - Focus moves without the browser's scroll, which centers the item in
 *   Chromium, then scrolls it just into view, as React Aria's collections
 *   do.
 * - A key an IME composition owns moves nothing, as in React Aria, and
 *   neither does a key typed in a text field, in an item or as one: it
 *   moves the field's caret, selects its text or types (the APG toolbar).
 * - With `allowsPageKeys()`, Page Up and Page Down move focus by the root's
 *   visible height, as React Aria's lists do, and to the first or last item
 *   when it doesn't scroll. On the horizontal axis right to left, items are
 *   measured from the root's right edge, where React Aria measures from its
 *   left and so jumps to the end.
 * - With `layout()`, a virtualized list says where its items sit, rendered
 *   or not: the page keys measure by it, and an item focus moves to scrolls
 *   into view by its position, before it renders. A move to an item that
 *   isn't rendered makes it the tab stop, which the list keeps rendered, and
 *   it takes focus once its element attaches (see above).
 * - With `allowsTypeahead()`, typing moves focus to the first item, from the
 *   focused one on, whose text starts with what was typed
 *   (`createTypeahead`, as Listbox has), in the root's language. A toolbar has none, as the APG's doesn't.
 * - `rootProps()` gives the root `tabindex="-1"`, so Firefox doesn't make a
 *   list that scrolls a Tab stop of its own, and `"0"` while no item can
 *   take focus, so an empty list can still be reached, as React Aria's
 *   collections do. Focus landing on the root itself moves to the tab stop,
 *   and recovery falls back to the root when no item is left.
 * - With `hasItemControls()`, items hold controls of their own (a row's
 *   buttons, a cell's links), as in React Aria's grid list with its
 *   `'arrow'` keyboard navigation and its grid cells. Left and Right move
 *   focus through the focusable elements inside the item before moving on,
 *   and around inside it where nothing lies that way. Tab and Shift+Tab
 *   leave the composite instead of visiting them, as React Aria's
 *   collections do: focus jumps to its last or first tabbable element
 *   first, so the browser goes on from there. Focus coming in from outside
 *   onto one of them, other than a pointer's (Shift+Tab onto the last
 *   row's button), moves to the tab stop, unless it is inside the tab
 *   stop's own item, such as a menu giving focus back to its button. A
 *   control that takes a key itself keeps it: one that prevents it, and
 *   native range and radio inputs, whose arrows change their value.
 *
 * The items are data (`collection()`), and a definition renders them as item
 * parts: spread `itemProps(key)` into its `connectItem()`. The short form
 * names the item part and reads the items: `{ part: 'item', items }` builds
 * the collection with the default accessors (`DefaultItem`), memoized on the
 * array, and finds each item's element in the part and the root in `root`.
 */

import type {
  ArrowAxis,
  DefaultItem,
  ListCollection,
  NavigationIntent,
} from '../collections';
import {
  arrowDirection,
  createListCollection,
  createTypeahead,
  findByText,
  searchCollator,
} from '../collections';
import { isComposing, navigationIntentOf } from './events';
import { createFocusRecovery } from './focus-recovery';
import {
  firstFocusable,
  focusableWalker,
  focusedElementIn,
  isTabbable,
  lastFocusable,
} from './focusable';
import { followFocusedItem } from './item-focus';
import { isRtl, localeOf } from './locale';
import { modalityTrackerFor } from './modality';
import type { LostFocus } from './focus-recovery';
import type {
  DomItemHandlers,
  DomKeyedPartProps,
  DomPartProps,
  InteractionContext,
} from './types';
import { elementEffect, followItems, mergeHandlers } from './types';
import { isTextEntry } from './shortcuts';

/** Whether `element` scrolls along the axis, as React Aria's `isScrollable`. */
function isScrolling(element: HTMLElement, isHorizontal: boolean): boolean {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  const overflow = isHorizontal ? style?.overflowX : style?.overflowY;
  if (!overflow || !/auto|scroll/.test(overflow)) return false;
  return isHorizontal
    ? element.scrollWidth > element.clientWidth
    : element.scrollHeight > element.clientHeight;
}

/** A native input whose arrow keys change its value: it keeps them. */
function takesArrows(target: EventTarget | null): boolean {
  const element = target as HTMLInputElement | null;
  return element?.tagName === 'INPUT' && /^(range|radio)$/.test(element.type);
}

/**
 * Where focus is: the document's active element, and the one in a node's
 * own tree, which differ in a shadow root, where the document's is the
 * host.
 */
interface FocusPlace {
  readonly page: Element | null;
  readonly tree: Element | null;
}

function focusPlaceOf(node: Node | null | undefined): FocusPlace {
  return {
    page: node?.ownerDocument?.activeElement ?? null,
    tree: node ? focusedElementIn(node) : null,
  };
}

/** Typing extends nothing, even with Shift for a capital letter. */
const TYPED: NavigationIntent = { isExtending: false, isFocusOnly: false };

/** An item's place along the axis, from the start of the items, in px. */
export interface RovingSpan {
  readonly start: number;
  readonly size: number;
}

/**
 * Where a virtualized list's items sit, rendered or not (`layout()`): the
 * page keys measure by it, and focus scrolls to an item by it.
 */
export interface RovingLayout {
  /** An item's place, or `undefined` for one the list doesn't lay out. */
  span(key: string): RovingSpan | undefined;
  /** The view's length along the axis; 0 before it has a size. */
  readonly view: number;
  /** Every item's length together. */
  readonly content: number;
  /** Scrolls an item into view by its position, to the nearest edge. */
  scrollTo(key: string): void;
}

/** Where the items come from: `items`, or a `collection` of your own. */
export type RovingFocusItems =
  | {
      /**
       * The items, read with the default accessors (`DefaultItem`: `key`,
       * `textValue`, `isDisabled`), into a collection built again only when
       * the array changes: `ctx.props.items`.
       */
      readonly items: () => readonly DefaultItem[];
      readonly collection?: never;
    }
  | {
      /** The items as a collection, for accessors of your own. */
      readonly collection: () => ListCollection<unknown>;
      readonly items?: never;
    };

/** How an item's element is found: by its `part`, or by `element`. */
export type RovingFocusElements =
  | {
      /**
       * The item part: each item's element is that part's for its key, and
       * `root()` defaults to the `root` part's element.
       */
      readonly part: string;
      readonly element?: never;
    }
  | {
      readonly part?: never;
      /** The element of an item, from its key, for a lookup of your own. */
      readonly element: (key: string) => HTMLElement | null;
    };

/**
 * One of `items` or `collection`, and one of `part` or `element`, with the
 * rest of `RovingFocusSettings`.
 */
export type RovingFocusOptions = RovingFocusSettings &
  RovingFocusItems &
  RovingFocusElements;

/** The options other than where the items and their elements come from. */
export interface RovingFocusSettings {
  /**
   * The composite's element: the arrows follow its reading direction
   * (without it, the focused item's), typeahead its language, and recovery
   * sends focus to it when no item is left. With `part`, the `root` part's
   * element.
   */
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
   * leaves the key alone. A key whose modifiers `navigationIntentOf` leaves
   * to the page never reaches it, and an item that can't take focus is
   * ignored.
   */
  move?(key: string, event: KeyboardEvent): string | null | undefined;
  /**
   * Typing moves focus to the next item whose text starts with what was
   * typed, as in a list, a tree or a menu.
   */
  readonly allowsTypeahead?: () => boolean;
  /**
   * Page Up and Page Down move focus by the visible height of `root()` (its
   * width on the horizontal axis), as in React Aria's lists; to the first
   * or last item when the root doesn't scroll. A `move` that leaves them
   * alone, such as `treeKeyAction`, gets them too.
   */
  readonly allowsPageKeys?: () => boolean;
  /**
   * Where the items sit, for a virtualized list that knows it before they
   * render: the page keys measure by it, and focus moving to an item
   * scrolls it into view by its position rather than its element's
   * `scrollIntoView()`. `undefined` measures the elements in the root's
   * scroll box.
   */
  readonly layout?: () => RovingLayout | undefined;
  /**
   * Items hold controls of their own, such as a row's buttons or a cell's
   * links: Left and Right move focus through them before moving on, Tab
   * leaves the composite instead of visiting them, and focus the keyboard
   * brings in onto one lands on the tab stop (React Aria's grid list).
   */
  readonly hasItemControls?: () => boolean;
  /**
   * An item takes focus: before `focusedKey()` says so, and also where the
   * item heard no `focusin`, because it had focus before the list started
   * (`autofocus`). What the composite does as an item gets focus belongs here
   * and not in a `focusin` handler.
   */
  onEnter?(key: string): void;
  /**
   * Whether focus on `active`, inside an item, is another component's, such
   * as a submenu's in its item: then the item doesn't have it.
   */
  isNested?(active: Element, key: string): boolean;
  /**
   * After a key, typeahead included, moved focus to `key`. `intent` says
   * what the modifiers ask: Shift extends a selection, and Ctrl (Alt on
   * Apple devices) moves focus alone. Typing asks neither.
   */
  onMove?(key: string, event: KeyboardEvent, intent: NavigationIntent): void;
  /**
   * Where focus goes when the focused item leaves, instead of the next item
   * or the previous one; `null` lets it fall to the page, and `undefined`
   * keeps the rule (a tree focuses the branch that closed around the item,
   * else the rule). When the item focused last leaves while focus is
   * elsewhere, the item whose element it names takes the tab stop, and
   * `null` leaves the tab stop to `initialKey()` or the first item.
   */
  fallback?(lost: LostFocus): HTMLElement | null | undefined;
}

export interface RovingFocus {
  /** The item in the Tab order, or `null` when none can take focus. */
  tabStop(): string | null;
  /** The item with DOM focus, or `null`. */
  focusedKey(): string | null;
  /** Handlers for the item part, the same for every item. */
  readonly handlers: DomItemHandlers;
  /** An item's `tabindex` and handlers, for its part props. */
  itemProps(key: string): DomKeyedPartProps;
  /**
   * The root's `tabindex` and its `focusin` handler, for its part props:
   * `"0"` while no item can take focus, else `"-1"`.
   */
  rootProps(): DomPartProps;
  /**
   * Whether a typeahead query is in progress at `timeStamp`, so Space types
   * a space: an item's press handler that sees Space first leaves it alone.
   */
  isSearching(timeStamp: number): boolean;
  /**
   * Moves focus to an item, which becomes the tab stop. An item that isn't
   * rendered or can't take focus yet takes it once it can.
   */
  focus(key: string): void;
  /**
   * Makes an item the tab stop without focusing it, as the item focused
   * last is: focus on the root goes there next, as when a menu opens on
   * its first or last item. `null` forgets the item focused last.
   */
  setTabStop(key: string | null): void;
}

/**
 * How long an item that isn't rendered yet is waited for. A framework
 * renders a key press's update before the next task, but a virtualizer
 * renders a row it scrolled to a frame or two later.
 */
export const PENDING_MS = 1000;

/** The setup context roving focus takes: any `SetupContext` satisfies it. */
export type RovingFocusContext = InteractionContext & {
  itemElement(part: string, key: string): unknown;
  invalidateItems(keys?: Iterable<string>): void;
  watchItems<T>(
    read: () => T,
    keys?: (value: T, previous: T) => Iterable<string>,
  ): void;
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
};

/** The options with `items` and `part` turned into what they stand for. */
type ResolvedOptions = RovingFocusSettings & {
  readonly collection: () => ListCollection<unknown>;
  element(key: string): HTMLElement | null;
};

function resolveOptions(
  ctx: RovingFocusContext,
  options: RovingFocusOptions,
): ResolvedOptions {
  const { items, part } = options;
  let read: readonly DefaultItem[] | undefined;
  let built: ListCollection<unknown> | undefined;
  const collection =
    options.collection ??
    (() => {
      const now = items!();
      if (!built || now !== read) {
        read = now;
        built = createListCollection(now);
      }
      return built;
    });
  const element =
    options.element ??
    ((key: string) =>
      (ctx.itemElement(part!, key) as HTMLElement | null) ?? null);
  const root =
    options.root ??
    (part === undefined
      ? undefined
      : () => (ctx.element('root') as Element | null) ?? null);
  return { ...options, collection, element, root };
}

export function createRovingFocus(
  ctx: RovingFocusContext,
  given: RovingFocusOptions,
): RovingFocus {
  const options = resolveOptions(ctx, given);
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
  followItems(ctx, tabStop);
  // Focus the root holds while no item could take it (an empty list
  // tabbed into) goes on to the first one that can, as focus landing on
  // the root does (`rootProps()`), once it renders.
  ctx.watch(tabStop, (next, previous) => {
    if (previous !== null || next === null) return;
    ctx.afterFlush(() => {
      if (tabStop() === next && rootElement()?.matches(':focus')) focus(next);
    });
  });

  const rootElement = () => (options.root?.() as HTMLElement | null) ?? null;

  const hasItemControls = () => options.hasItemControls?.() ?? false;

  // Started before any input, so it knows a pointer from a key once focus
  // comes in onto a control inside an item.
  elementEffect(
    ctx,
    () => {
      const stop = tabStop();
      return rootElement() ?? (stop === null ? null : options.element(stop));
    },
    (element) => {
      modalityTrackerFor(element);
    },
  );

  /** The nearest key around `index` in `keys` that `isOk`, after it first. */
  const nearest = (
    keys: readonly string[],
    index: number,
    isOk: (key: string) => boolean,
  ) => {
    for (let at = index + 1; at < keys.length; at++) {
      if (isOk(keys[at]!)) return keys[at]!;
    }
    for (let at = index - 1; at >= 0; at--) {
      if (isOk(keys[at]!)) return keys[at]!;
    }
    return null;
  };

  // The item focused last left, or can't take focus anymore, while focus is
  // elsewhere: the tab stop moves to its neighbour in the old order,
  // preferring an enabled one. Recovery moves focus itself off a focused one.
  // Watched before recovery's own watch, which forgets the item it holds.
  ctx.watch(options.collection, (list, previous) => {
    const remembered = last.get();
    if (remembered === null || focused.get() === remembered) return;
    if (canFocus(remembered)) return;
    const option = previous.get(remembered);
    if (!option) return;
    // `fallback` picks it as it picks where focus goes: a tree's branch
    // that closed around the item. Recovery asks it for an item that held
    // focus, unless focus has gone elsewhere since.
    const element = options.element(remembered);
    const { page, tree } = focusPlaceOf(rootElement() ?? element);
    const isElsewhere =
      !!page &&
      page.isConnected &&
      page !== page.ownerDocument.body &&
      !(element && tree && element.contains(tree));
    const chosen =
      recovery.heldKey() === remembered && !isElsewhere
        ? undefined
        : options.fallback?.({ key: remembered, index: option.index, element });
    if (chosen === null) {
      last.set(null);
      return;
    }
    const replacement =
      chosen && list.keys.find((key) => options.element(key) === chosen);
    if (replacement && canFocus(replacement)) {
      last.set(replacement);
      return;
    }
    last.set(
      nearest(previous.keys, option.index, (key) => list.isEnabled(key)) ??
        nearest(previous.keys, option.index, canFocus),
    );
  });

  const recovery = createFocusRecovery(ctx, {
    collection: options.collection,
    element: (key) => options.element(key),
    isItemFocusable: canFocus,
    // A virtualized list's row scrolled out of view: the next row of the
    // old order still takes focus, scrolled into view.
    focusUnrendered: (key) => {
      if (!options.layout?.()?.span(key)) return false;
      focus(key);
      return true;
    },
    container: rootElement,
    ...(options.fallback ? { fallback: options.fallback } : {}),
  });

  /**
   * Focuses an element, and says whether it took focus. An item's scrolls
   * by its position where the list lays its items out (`layout()`).
   */
  const focusOn = (element: HTMLElement, key?: string) => {
    element.focus({ preventScroll: true });
    // `:focus` holds inside a shadow root too, where the document's
    // `activeElement` is the host.
    if (!element.matches(':focus')) return false;
    const layout = key === undefined ? undefined : options.layout?.();
    if (layout?.span(key!)) layout.scrollTo(key!);
    else element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return true;
  };

  /** Whether `node` is inside the composite: its root, or else an item. */
  const holds = (node: Node | null) => {
    if (!node) return false;
    const root = rootElement();
    if (root) return root.contains(node);
    return options
      .collection()
      .keys.some((key) => options.element(key)?.contains(node) ?? false);
  };

  /**
   * The last (or first) element inside the composite that Tab reaches: Tab
   * leaves from there, past the controls inside items.
   */
  const edgeTabbable = (isLast: boolean): HTMLElement | null => {
    const root = rootElement();
    if (root) {
      return isLast
        ? lastFocusable(root, { isTabbable: true })
        : firstFocusable(root, { isTabbable: true });
    }
    const { keys } = options.collection();
    for (const key of isLast ? [...keys].reverse() : keys) {
      const element = options.element(key);
      if (!element) continue;
      const inner = isLast
        ? lastFocusable(element, { isTabbable: true })
        : isTabbable(element)
          ? element
          : firstFocusable(element, { isTabbable: true });
      if (inner) return inner;
      if (isLast && isTabbable(element)) return element;
    }
    return null;
  };

  // Set while focus passes over an edge on its way out, so the item there
  // doesn't become the tab stop.
  let isLeaving = false;

  /**
   * Tab and Shift+Tab leave the composite, as React Aria's collections do:
   * focus jumps to its last or first tabbable element, and the browser's
   * own Tab goes on from there, so whatever handles Tab next (a focus scope)
   * still sees it.
   */
  const leave = (event: KeyboardEvent) => {
    const active = event.target as Element | null;
    const edge = edgeTabbable(!event.shiftKey);
    if (!edge || edge === active) return;
    // Forward, from inside the last stop (a control with `tabindex="-1"`),
    // the browser leaves on its own.
    if (!event.shiftKey && active && edge.contains(active)) return;
    isLeaving = true;
    try {
      edge.focus({ preventScroll: true });
    } finally {
      isLeaving = false;
    }
  };

  /**
   * Focus from outside onto a control inside an item, by a key or assistive
   * technology, goes to the tab stop instead, as React Aria's collections
   * refocus their focused item. Says whether it did.
   */
  const enterAtTabStop = (target: Element) => {
    if (modalityTrackerFor(target)?.get() === 'pointer') return false;
    const stop = tabStop();
    const element = stop === null ? null : options.element(stop);
    // Inside the tab stop's item: a menu gave focus back to its button.
    if (!element || element.contains(target)) return false;
    return focusOn(element);
  };

  /**
   * Left or Right through the controls inside an item (React Aria's grid
   * list and grid cells): the focusable element after `from` in it, or the
   * one before, the item itself before its first. `null` past the end.
   */
  const controlStep = (
    element: HTMLElement,
    from: Element,
    isForward: boolean,
  ): HTMLElement | null => {
    if (from === element) return isForward ? firstFocusable(element) : null;
    const walker = focusableWalker(element, { from });
    if (isForward) return walker.nextNode() as HTMLElement | null;
    return (walker.previousNode() as HTMLElement | null) ?? element;
  };

  /** The item focus moves to once it renders, and where focus was then. */
  let pending: {
    key: string;
    from: FocusPlace;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  const stopWaiting = () => {
    if (pending) clearTimeout(pending.timer);
    pending = null;
  };
  ctx.effect(() => stopWaiting);

  /** Where focus is, seen from the root or an item. */
  const focusPlace = (): FocusPlace => {
    const stop = tabStop();
    return focusPlaceOf(
      options.root?.() ?? (stop === null ? null : options.element(stop)),
    );
  };

  const wait = (key: string, from: FocusPlace) => {
    stopWaiting();
    const before = last.get();
    const waiting = {
      key,
      from,
      timer: setTimeout(() => {
        if (pending !== waiting) return;
        pending = null;
        // Never rendered, or never able to take focus: the tab stop goes
        // back, so Tab still finds one.
        if (last.get() === key && (!options.element(key) || !canFocus(key))) {
          last.set(before);
        }
      }, PENDING_MS),
    };
    pending = waiting;
    last.set(key);
  };

  // An item attaching, or being enabled, flushes the store, so this hears
  // the one waited for. It focuses after the flush, once the binder wrote
  // its `tabindex`.
  ctx.watch(
    () =>
      pending === null || !canFocus(pending.key)
        ? null
        : options.element(pending.key),
    (element) => {
      if (element) ctx.afterFlush(focusPending);
    },
  );

  function focusPending() {
    const waiting = pending;
    if (!waiting) return;
    const element = options.element(waiting.key);
    if (!element?.isConnected || !canFocus(waiting.key)) return;
    const doc = element.ownerDocument;
    const now = focusPlaceOf(element);
    // The element focus left is often gone, like last month's day, which
    // drops focus to the body.
    const isUntouched =
      now.page === null ||
      now.page === doc.body ||
      (now.page === waiting.from.page && now.tree === waiting.from.tree);
    if (!isUntouched || focusOn(element, waiting.key)) stopWaiting();
  }

  const focus = (key: string) => {
    stopWaiting();
    const element = options.element(key);
    if (element && canFocus(key) && focusOn(element, key)) return;
    // One that left the page has no place: another one attaches in a moment.
    wait(key, element?.isConnected ? focusPlaceOf(element) : focusPlace());
    // A virtualized list scrolls to an item before it renders, so the
    // rows around it render with it.
    const layout = element ? undefined : options.layout?.();
    if (layout?.span(key)) layout.scrollTo(key);
  };

  /** The item the arrows, Home and End move to, or `undefined` for another key. */
  const arrowTarget = (key: string, event: KeyboardEvent) => {
    const list = options.collection();
    const isWrapping = options.isWrapping?.() ?? false;
    // Without a root, the item's own direction, as for its controls.
    const direction = arrowDirection(event.key, {
      axis: options.axis?.() ?? 'horizontal',
      isRtl: isRtl(options.root?.() ?? options.element(key)),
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

  /**
   * The item Page Up or Page Down moves to (React Aria's
   * `getKeyPageBelow`): the first one whose start lies a visible height
   * past the focused item's, measured in the root's scroll box.
   */
  const pageTarget = (key: string, event: KeyboardEvent) => {
    if (!(options.allowsPageKeys?.() ?? false)) return undefined;
    if (event.key !== 'PageDown' && event.key !== 'PageUp') return undefined;
    const isForward = event.key === 'PageDown';
    const list = options.collection();
    const { keys } = list;
    const step = (from: string): string | null => {
      if (isFocusableWhenDisabled()) {
        return keys[keys.indexOf(from) + (isForward ? 1 : -1)] ?? null;
      }
      return isForward ? list.next(from, false) : list.previous(from, false);
    };
    const edge = (): string | null => {
      if (isFocusableWhenDisabled()) {
        return (isForward ? keys[keys.length - 1] : keys[0]) ?? null;
      }
      return isForward ? list.last() : list.first();
    };
    const layout = options.layout?.();
    if (layout) {
      const { view, content } = layout;
      return pageBy(layout.span, { view, content, isForward }, key, step, edge);
    }
    const root = options.root?.();
    const isHorizontal = (options.axis?.() ?? 'horizontal') === 'horizontal';
    if (!(root instanceof HTMLElement) || !isScrolling(root, isHorizontal)) {
      return edge();
    }
    const box = root.getBoundingClientRect();
    // Right to left, the items start at the right edge, and `scrollLeft`
    // runs from 0 there to negative values.
    const isMirrored = isHorizontal && isRtl(root);
    /** Where an item starts and how long it is, in the root's content. */
    const span = (each: string) => {
      const rect = options.element(each)?.getBoundingClientRect();
      if (!rect) return null;
      if (!isHorizontal) {
        return {
          start: rect.top - box.top - root.clientTop + root.scrollTop,
          size: rect.height,
        };
      }
      return {
        start: isMirrored
          ? box.left +
            root.clientLeft +
            root.clientWidth -
            rect.right -
            root.scrollLeft
          : rect.left - box.left - root.clientLeft + root.scrollLeft,
        size: rect.width,
      };
    };
    const visible = isHorizontal ? root.clientWidth : root.clientHeight;
    const content = isHorizontal ? root.scrollWidth : root.scrollHeight;
    return pageBy(span, { view: visible, content, isForward }, key, step, edge);
  };

  /**
   * From `key`, the first item whose start lies a page past its own, in
   * items measured by `span`: by their elements, or by a layout.
   */
  const pageBy = (
    span: (key: string) => RovingSpan | null | undefined,
    box: { view: number; content: number; isForward: boolean },
    key: string,
    step: (from: string) => string | null,
    edge: () => string | null,
  ): string | null => {
    const { view: visible, content, isForward } = box;
    let item = span(key);
    if (!item || visible <= 0 || content <= visible) return edge();
    const page = isForward
      ? Math.min(content, item.start - item.size + visible)
      : Math.max(0, item.start + item.size - visible);
    let target: string | null = key;
    while (
      item &&
      target !== null &&
      (isForward ? item.start < page : item.start > page)
    ) {
      target = step(target);
      item = target === null ? null : span(target);
    }
    return target ?? edge();
  };

  const typeahead = createTypeahead();
  /** The item typing moves focus to, from `key`, or `undefined`. */
  const typeaheadTarget = (key: string, event: KeyboardEvent) => {
    if (!(options.allowsTypeahead?.() ?? false)) return undefined;
    const list = options.collection();
    const root = options.root?.();
    const result = typeahead.handleKey(event, (query) =>
      findByText(query, {
        keys: list.keys,
        getTextValue: (each) => list.get(each)?.textValue ?? '',
        isDisabled: (each) => !canFocus(each),
        fromKey: key,
        collator: searchCollator(root ? localeOf(root) : undefined),
      }),
    );
    if (!result.isHandled) return undefined;
    // A typo keeps focus where it is, and the key is still taken.
    return result.key ?? key;
  };

  const onKeyDown = (key: string, event: KeyboardEvent) => {
    if (event.defaultPrevented || isComposing(event)) return;
    const hasControls = hasItemControls();
    if (
      hasControls &&
      event.key === 'Tab' &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey
    ) {
      leave(event);
      return;
    }
    const origin = event.composedPath?.()[0] ?? event.target;
    // A text field, in an item or as one, keeps its keys: the arrows move
    // its caret, Shift with them selects its text, and letters type.
    if (isTextEntry(origin)) return;
    if (hasControls && takesArrows(origin)) return;
    const asked = navigationIntentOf(event);
    if (!asked) return;
    let intent = asked;
    // Left or Right with no modifiers, through the controls in the item.
    const element = options.element(key);
    const from = event.target as Element | null;
    const inline =
      hasControls &&
      element &&
      from &&
      element.contains(from) &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey
        ? arrowDirection(event.key, {
            axis: 'horizontal',
            isRtl: isRtl(options.root?.() ?? element),
          })
        : null;
    if (inline !== null && element && from) {
      const next = controlStep(element, from, inline > 0);
      if (next && focusOn(next)) {
        event.preventDefault();
        return;
      }
    }
    /** Nothing lies that way past the item: around inside it. */
    const turn = () => {
      if (inline === null || !element) return;
      const around =
        inline > 0
          ? from === element
            ? null
            : element
          : lastFocusable(element);
      if (around && focusOn(around)) event.preventDefault();
    };
    let target = options.move
      ? options.move(key, event)
      : arrowTarget(key, event);
    if (target === undefined || (options.move && target === null)) {
      target = pageTarget(key, event);
    }
    if (target === undefined) {
      target = typeaheadTarget(key, event);
      intent = TYPED;
    }
    if (target === undefined) {
      turn();
      return;
    }
    event.preventDefault();
    if (target === null || target === key) {
      turn();
      return;
    }
    if (options.collection().get(target) === undefined) {
      // No item yet, like next month's day: the definition renders it.
      wait(target, focusPlaceOf(event.target as Node | null));
      options.onMove?.(target, event, intent);
      return;
    }
    if (!canFocus(target)) return;
    focus(target);
    options.onMove?.(target, event, intent);
  };

  /** The one way an item takes focus, heard or found. */
  const enter = (key: string) =>
    ctx.batch(() => {
      options.onEnter?.(key);
      focused.set(key);
      last.set(key);
    });

  // An item may show that it has focus.
  const noteLeft = followFocusedItem(ctx, focused, {
    part: given.part,
    keys: () => options.collection().keys,
    element: options.element,
    canFocus,
    root: rootElement,
    enter(active, key) {
      recovery.enter(active, key);
      enter(key);
    },
    isPassing: () => isLeaving,
    ...(options.isNested ? { isNested: options.isNested } : {}),
  });

  const handlers = mergeHandlers(recovery.handlers, {
    focusin(event, key) {
      if (isLeaving) return;
      const target = event.target as Element;
      if (
        hasItemControls() &&
        target !== options.element(key) &&
        !holds((event as FocusEvent).relatedTarget as Node | null) &&
        enterAtTabStop(target)
      ) {
        return;
      }
      enter(key);
    },
    focusout(_event, key) {
      noteLeft(key);
      if (focused.get() === key) focused.set(null);
    },
    keydown: (event, key) => onKeyDown(key, event),
  });

  return {
    tabStop,
    focusedKey: () => focused.get(),
    focus,
    setTabStop: (key) => {
      stopWaiting();
      last.set(key);
    },
    isSearching: (timeStamp) => typeahead.isSearching(timeStamp),
    rootProps: () => ({
      attrs: { tabindex: tabStop() === null ? '0' : '-1' },
      on: {
        // Focus on the root itself, from a click or a script, goes on to
        // the tab stop; focus entering an item bubbles here too.
        focusin: (event) => {
          if (event.target !== rootElement()) return;
          const stop = tabStop();
          if (stop !== null) focus(stop);
        },
      },
    }),
    handlers,
    itemProps: (key) => ({
      key,
      attrs: { tabindex: key === tabStop() ? '0' : '-1' },
      on: handlers,
    }),
  };
}
