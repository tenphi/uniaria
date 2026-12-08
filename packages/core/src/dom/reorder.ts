/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/drag-and-drop/reorder.ts):
 * Copyright 2026 Vercel, Inc.
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not
 * use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS, WITHOUT
 * WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the
 * License for the specific language governing permissions and limitations
 * under the License.
 */

/**
 * Reordering a list, a row or a grid (issue #111): an item picked up with
 * the keyboard or dragged with a pointer moves through a draft order, which
 * the definition renders as it moves, and only the drop asks for the new
 * order, once, with the reason `drag`. UI SDK's `createReorder`, on
 * `createDrag`.
 *
 * - **Keyboard.** No WAI-ARIA pattern covers it, so the keys are the ones
 *   sortable lists use: Enter or Space picks the focused item up, the
 *   arrows, Home and End move it, Enter or Space drops it, and Escape puts
 *   it back. Tab, or focus going anywhere else, puts it back too. Where
 *   Space selects, `grabKeys()` leaves it out, and Enter alone picks up, as
 *   React Aria's keyboard drag starts; Enter and Space still drop it,
 *   whichever keys picked it up.
 * - **Pointer.** A mouse or pen press on an item that moves 3 px drags it;
 *   the click after is prevented. Touch drags only from a `handle` part,
 *   since a finger on an item scrolls the list. The item under the pointer
 *   gets `--drag-x` and `--drag-y`, how far to translate it to stay under
 *   the pointer while the list reorders around it. Escape lets go. Near
 *   a scroller's edge the list scrolls (`createAutoScroll`), and the item
 *   stays under the pointer while it does. With `hasPreview()`, a copy of
 *   the item follows the pointer above the page (`bindDragPreview`) and the
 *   item itself shows where it would drop, so a list that scrolls neither
 *   clips it nor grows under it. While it drags, the arrows, Home, End,
 *   Page Up, Page Down, Enter, Space and the grab keys are prevented and
 *   kept from the item's other handlers, so roving focus and selection
 *   don't act under the pointer.
 * - **Direction.** Left and Right follow the list's reading direction, read
 *   from the items' parent, so an item with a `dir` of its own doesn't
 *   swap them. With `isReversed()`, for a list laid out in reverse
 *   (`column-reverse`, `row-reverse`), the pointer and the arrows follow
 *   the screen: Up in a `column-reverse` list moves an item to a later
 *   place, which shows higher. Home and End still go to the first and last
 *   place. Nothing reads it from the styles, since that would read them on
 *   every pointer move.
 * - **Grids.** Rows come from the items' boxes (`gridRows`), so items of
 *   different heights share a row, for the drop and for Up and Down. A
 *   reversed grid runs each row the other way; its rows still run top to
 *   bottom.
 * - **Groups.** `group(key)` names the keys that move with an item, like
 *   the selection; they gather into one block where the item is.
 * - **Focus.** A framework that moves a focused element's node to reorder
 *   it drops focus to the body; it goes back after the render, after a key,
 *   a pointer drop or `move()`, to the element in the item that had it (a
 *   handle, a "Move up" button), else to the item (UI SDK's `keepingFocus`).
 * - **Items that change** while one moves: a block that moved stays after
 *   the same item, one that hasn't follows the item, and the move ends,
 *   with a pointer drag of it, if the item goes.
 * - **Announcements.** Each step is announced (`reorderMessage`, English,
 *   or `message()`), since nothing else tells a screen reader where the
 *   item went.
 *
 * Not built: a description of the keys on each item, and virtualized lists
 * (a drag measures the rendered items). Moving items between lists is
 * `createTransfer`, and a tree is `createTreeReorder`.
 */

import {
  arrowDirection,
  dropIndex,
  gridDropIndex,
  moveKeys,
} from '../collections';
import type { ReorderRect } from '../collections';
import { gridRows } from '../collections/reorder';
import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { createAutoScroll, scrolledAround } from './auto-scroll';
import { bindDragPreview } from './drag-preview';
import type { DragPreview } from './drag-preview';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { isComposing } from './events';
import { isRtl } from './locale';
import { isTextEntry } from './shortcuts';
import type { DomHandlers, DomPartProps, InteractionContext } from './types';
import { mergeHandlers } from './types';

/** What a reorder needs of `setup()`'s context. */
export interface ReorderContext extends InteractionContext {
  itemElement(part: string, key: string): unknown;
  itemEffect(
    part: string,
    effect: (key: string, element: unknown) => void | (() => void),
  ): void;
  invalidateItems(keys?: Iterable<string>): void;
}

/** How the items run: a column, a row, or rows that wrap like a grid. */
export type ReorderAxis = 'vertical' | 'horizontal' | 'grid';

/** A step, for the message screen readers hear. */
export interface ReorderMessage {
  /** Picked up, moved, dropped, or put back where it was. */
  readonly type: 'grab' | 'move' | 'drop' | 'cancel';
  readonly key: string;
  /** The item's name: `label(key)`, else its text. */
  readonly label: string;
  /** How many items move together. */
  readonly count: number;
  /** Its position now, from 1. */
  readonly position: number;
  /** How many items there are. */
  readonly total: number;
}

export interface ReorderOptions {
  /** The item part. */
  readonly item: string;
  /**
   * A part inside each item to drag it by, rather than the whole item. A
   * handle drags with touch too, and gets `touch-action: none`.
   */
  readonly handle?: string;
  /** The order now, by key. */
  keys(): readonly string[];
  /**
   * Asks for a new order, once, when an item drops. Pass `change` on to a
   * bindable's `set()`: `(keys, change) => ctx.props.order.set(keys, change)`.
   * Cancelling it refuses the order and puts the item back: `change.cancel()`
   * here, or the bindable's owner cancelling the details it got. A
   * controlled order that arrives on the next render isn't a refusal.
   */
  onReorder(keys: readonly string[], change: ChangeDetails): void;
  /** `vertical` (default), `horizontal` or `grid`. */
  axis?(): ReorderAxis;
  /**
   * Whether the items show in the reverse of their order, as with
   * `flex-direction: column-reverse` or `row-reverse`, so the pointer and
   * the arrows follow the screen; `false`. In a grid, each row runs the
   * other way, and the rows still run top to bottom.
   */
  isReversed?(): boolean;
  /** The keys that move with `key`, like the selection; `key` alone by default. */
  group?(key: string): Iterable<string>;
  /** An item that can't be picked up. It still moves aside for others. */
  isDisabled?(key: string): boolean;
  /**
   * The keys that pick an item up: `Enter` and `' '` (Space) by default.
   * Pass `['Enter']` where Space selects. Enter and Space drop it,
   * whichever keys picked it up.
   */
  grabKeys?(): readonly string[];
  /**
   * Alt with an arrow, Home or End moves the focused item at once, without
   * picking it up, as the APG's rearrangeable listbox does; `false`. Alt
   * with Left is Back in browsers off Apple platforms, so a row may leave
   * it off.
   */
  allowsAltArrows?(): boolean;
  /** The name screen readers hear for an item; its text by default. */
  label?(key: string): string | undefined;
  /**
   * What screen readers hear for each step, in the page's language;
   * `reorderMessage` (English) by default. `''` says nothing.
   */
  message?(message: ReorderMessage): string;
  /**
   * How a pointer drag scrolls near a scroller's edge
   * (`createAutoScroll`); `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
  /**
   * Whether a pointer drags a copy of the item above the page
   * (`bindDragPreview`) while the item itself shows where it would drop;
   * `false`, so the item follows the pointer.
   */
  hasPreview?(): boolean;
}

export interface Reorder {
  /** The order to render: the draft while an item moves, else `keys()`. */
  order(): readonly string[];
  /** Whether an item is picked up, by itself or with its group. */
  isMoving(key: string): boolean;
  /** Whether a pointer drags the item, by itself or with its group. */
  isDragging(key: string): boolean;
  /**
   * An item's `data-moving` and `data-dragging`, and its handlers: its
   * `keydown`, and its `pointerdown` without a handle. Pass the item's
   * other handlers (its press, its roving focus) as `handlers`, and use
   * what this returns in their place: a key the reorder takes, like the
   * Enter that drops an item or an arrow under a pointer drag, doesn't
   * reach them, and a drag ends their press without pressing, as the
   * browser's own drag does.
   */
  itemProps(key: string, handlers?: DomHandlers): DomPartProps;
  /** A handle's `pointerdown`. */
  handleProps(key: string): DomPartProps;
  /** Picks an item up, as Enter does; returns whether it did. */
  grab(key: string): boolean;
  /** Moves the picked-up items to `index` among the others, from 0. */
  moveTo(index: number): void;
  /** Drops the picked-up items where they are. */
  drop(event?: Event): void;
  /** Puts the picked-up items back. */
  cancel(): void;
  /**
   * Moves an item to `index` among the others at once, like a "Move to
   * top" menu item. Returns `false` when nothing changes or the change is
   * cancelled. `change` is `{ reason: 'action' }` by default.
   */
  move(key: string, index: number, change?: ChangeOptions): boolean;
}

/** The English messages `createReorder` announces by default. */
export function reorderMessage({
  type,
  label,
  count,
  position,
  total,
}: ReorderMessage): string {
  const name = count > 1 ? `${count} items` : label;
  const at = `position ${position} of ${total}`;
  if (type === 'grab') return `Picked up ${name}, ${at}.`;
  if (type === 'move') return `${name}, ${at}.`;
  if (type === 'drop') return `Dropped ${name} at ${at}.`;
  return `Moved ${name} back to ${at}.`;
}

interface Draft {
  /** The item picked up. */
  readonly key: string;
  /** Every key moving, in order, the item's included. */
  readonly keys: readonly string[];
  /** Every key in the order shown now. */
  readonly order: readonly string[];
  readonly isPointer: boolean;
  /** Whether the block left where it was picked up. */
  readonly hasMoved: boolean;
}

/** How many of `order`'s other keys come before `key`: where `keys` gather. */
const gatherIndex = (
  order: readonly string[],
  key: string,
  keys: readonly string[],
) =>
  order.slice(0, order.indexOf(key)).filter((each) => !keys.includes(each))
    .length;

/**
 * The place in `rest` right after the nearest key before `from` in `shown`
 * that `rest` still holds; 0 when none does. A block that moved stays after
 * the same item as items come and go around it.
 */
export function placeAfterSame(
  shown: readonly string[],
  from: number,
  rest: readonly string[],
): number {
  for (let at = from - 1; at >= 0; at--) {
    const found = rest.indexOf(shown[at]!);
    if (found >= 0) return found + 1;
  }
  return 0;
}

/**
 * Whether the list `item` sits in runs right to left: its parent's
 * direction, so an item with a `dir` of its own doesn't swap the arrows.
 */
export function isParentRtl(item: HTMLElement | null): boolean {
  return isRtl(item?.parentElement ?? item);
}

/** The keys that move focus, select or press in a list, besides the grab keys. */
const POINTER_DRAG_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Enter',
  ' ',
]);

/**
 * Prevents a key that would move focus, select or press under a pointer
 * drag: roving focus and selection leave a prevented key alone, and
 * `itemProps()` keeps it from the item's other handlers. Escape is the
 * drag's own.
 */
export function preventPointerDragKey(
  event: KeyboardEvent,
  grabKeys: readonly string[],
): void {
  if (POINTER_DRAG_KEYS.has(event.key) || grabKeys.includes(event.key)) {
    event.preventDefault();
  }
}

/** The element focus is on in `item`, or `null` when it is elsewhere. */
export function focusIn(item: HTMLElement | null): HTMLElement | null {
  const active = item?.ownerDocument.activeElement;
  return item && active && item.contains(active)
    ? (active as HTMLElement)
    : null;
}

/** How long after a move focus a later render drops is still put back. */
const KEEP_FOCUS_MS = 10_000;

/**
 * Puts focus back in `key`'s item when a render that moved its node dropped
 * it to the body: after the flush, and after the framework's render. It
 * goes where it was in the item (`focused`: a handle, a button), on a node
 * the framework moved, or on the item's handle when it made the item anew,
 * else on the item.
 *
 * The consumer may apply a move later, once a server answers, and a keyed
 * diff that moves the focused node then drops focus too (Vue's; React puts
 * it back itself). Firefox and WebKit drop it without a `focusout`, so a
 * mutation observer hears the move: until the person acts again (a pointer
 * pressed, a key), focus goes into another element, or `KEEP_FOCUS_MS`
 * pass, focus a change in the tree dropped is put back as well.
 */
export function keepItemFocus(
  ctx: InteractionContext,
  key: string,
  item: (key: string) => HTMLElement | null,
  handle: (key: string) => HTMLElement | null,
  focused: HTMLElement | null,
): void {
  const wasOnHandle = !!focused && !!handle(key)?.contains(focused);
  const restore = () => {
    const node = item(key);
    if (!node?.isConnected) return;
    const doc = node.ownerDocument;
    const active = doc.activeElement;
    if (active !== null && active !== doc.body) return;
    const target =
      focused?.isConnected && node.contains(focused)
        ? focused
        : wasOnHandle
          ? (handle(key) ?? node)
          : node;
    target.focus({ preventScroll: true });
    node.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  ctx.afterFlush(restore);
  setTimeout(restore);

  const node = item(key);
  const view = node?.ownerDocument.defaultView;
  if (!node || !view) return;
  const observer = new view.MutationObserver(() => restore());
  observer.observe(node.getRootNode(), { childList: true, subtree: true });
  const onFocusIn = (event: FocusEvent) => {
    if (!item(key)?.contains(event.target as Node | null)) stop();
  };
  const timer = setTimeout(() => stop(), KEEP_FOCUS_MS);
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    view.removeEventListener('focusin', onFocusIn, true);
    view.removeEventListener('pointerdown', stop, true);
    view.removeEventListener('keydown', stop, true);
  };
  view.addEventListener('focusin', onFocusIn, true);
  view.addEventListener('pointerdown', stop, true);
  view.addEventListener('keydown', stop, true);
}

/**
 * How many items the first row holds, from their boxes: rows as
 * `gridDropIndex` finds them, so items of different heights count.
 */
function columnsOf(rects: readonly ReorderRect[]): number {
  const first = gridRows(rects)[0];
  return first ? first.end - first.start : 1;
}

const isSameOrder = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key, index) => key === b[index]);

export function createReorder(
  ctx: ReorderContext,
  options: ReorderOptions,
): Reorder {
  const draft = ctx.state<Draft | null>(null);
  /** The key the drag took a press on, which it moves. */
  let pressed: string | null = null;
  /**
   * The key of a press being offered to the drag, until it takes or leaves
   * it: a second finger, which it leaves, never replaces the first's.
   */
  let offered: string | null = null;
  /** Stops listening for focus leaving a keyboard draft. */
  let stopWatchingFocus: (() => void) | null = null;

  const element = (key: string) =>
    (ctx.itemElement(options.item, key) as HTMLElement | null) ?? null;
  const handleOf = (key: string) =>
    options.handle === undefined
      ? null
      : ((ctx.itemElement(options.handle, key) as HTMLElement | null) ?? null);
  const axis = () => options.axis?.() ?? 'vertical';
  const isReversed = () => options.isReversed?.() ?? false;
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  const grabKeys = () => options.grabKeys?.() ?? ['Enter', ' '];

  // Items whose moving or dragging state changed are written again.
  ctx.watch(
    () => draft.get(),
    (next, previous) => {
      if (
        next?.keys === previous?.keys &&
        next?.isPointer === previous?.isPointer
      ) {
        return;
      }
      ctx.invalidateItems([...(next?.keys ?? []), ...(previous?.keys ?? [])]);
    },
  );

  // Items added or removed while one moves: a block that moved stays after
  // the same item, one that hasn't follows the item, and the move ends,
  // with the pointer drag moving it, if the item itself went.
  ctx.watch(
    () => options.keys(),
    (now) => {
      const current = draft.get();
      if (!current) return;
      if (!now.includes(current.key)) {
        abandon();
        return;
      }
      const keys = now.filter((key) => current.keys.includes(key));
      const index = current.hasMoved
        ? placeAfterSame(
            current.order,
            current.order.indexOf(current.keys[0]!),
            now.filter((key) => !keys.includes(key)),
          )
        : gatherIndex(now, current.key, keys);
      const order = moveKeys(now, keys, index);
      if (
        isSameOrder(order, current.order) &&
        isSameOrder(keys, current.keys)
      ) {
        return;
      }
      draft.set({
        ...current,
        keys: isSameOrder(keys, current.keys) ? current.keys : keys,
        order: [...order],
      });
    },
  );

  const say = (
    type: ReorderMessage['type'],
    current: Pick<Draft, 'key' | 'keys'>,
    order: readonly string[],
  ) => {
    const node = element(current.key);
    const label =
      options.label?.(current.key) || node?.textContent?.trim() || current.key;
    const text = (options.message ?? reorderMessage)({
      type,
      key: current.key,
      label,
      count: current.keys.length,
      position: order.indexOf(current.key) + 1,
      total: order.length,
    });
    if (text === '') return;
    announce(text, node ? { document: node.ownerDocument } : {});
  };

  /** Puts focus back where it is in `key`'s item, once a render moved it. */
  const keepFocus = (key: string, focused = focusIn(element(key))) =>
    keepItemFocus(ctx, key, element, handleOf, focused);

  /** Ends the draft without a word: a stop, or the item removed. */
  const endDraft = () => {
    stopWatchingFocus?.();
    stopWatchingFocus = null;
    const current = draft.get();
    draft.set(null);
    // The watcher above doesn't run once the instance has stopped, which is
    // when a stop mid-move ends the draft.
    if (current) ctx.invalidateItems(current.keys);
  };

  // Focus landing outside the moving items puts them back, as Tab does. A
  // render that drops focus to the body fires no `focusin`.
  const watchFocus = (key: string) => {
    const doc = element(key)?.ownerDocument;
    if (!doc) return;
    const onFocusIn = (event: FocusEvent) => {
      const current = draft.get();
      const target = (event.composedPath?.()[0] ?? event.target) as Node;
      const isInside = (current?.keys ?? []).some((each) =>
        element(each)?.contains(target),
      );
      if (!isInside) ctx.batch(() => cancel(false));
    };
    doc.addEventListener('focusin', onFocusIn, true);
    stopWatchingFocus = () =>
      doc.removeEventListener('focusin', onFocusIn, true);
  };

  const grab = (key: string, isPointer: boolean): boolean => {
    const order = options.keys();
    if (draft.get() || !order.includes(key) || isDisabled(key)) return false;
    const group = new Set(options.group?.(key) ?? []);
    const keys = order.filter(
      (each) => each === key || (group.has(each) && !isDisabled(each)),
    );
    // The group gathers where the item is: after the other keys before it.
    const current: Draft = {
      key,
      keys,
      order: [...moveKeys(order, keys, gatherIndex(order, key, keys))],
      isPointer,
      hasMoved: false,
    };
    draft.set(current);
    say('grab', current, current.order);
    if (!isPointer) {
      watchFocus(key);
      keepFocus(key);
    }
    return true;
  };

  const moveTo = (index: number) => {
    const current = draft.get();
    if (!current) return;
    const order = moveKeys(current.order, current.keys, index);
    if (order === current.order) return;
    draft.set({ ...current, order, hasMoved: true });
    say('move', current, order);
    if (!current.isPointer) keepFocus(current.key);
  };

  /** Puts the moving items back and says so. */
  const cancel = (shouldRefocus = true) => {
    const current = draft.get();
    if (!current) return;
    endDraft();
    say('cancel', current, options.keys());
    if (!current.isPointer && shouldRefocus) keepFocus(current.key);
  };

  const drop = (event?: Event) => {
    const current = draft.get();
    if (!current) return;
    const committed = options.keys();
    endDraft();
    if (isSameOrder(current.order, committed)) {
      say('drop', current, committed);
    } else if (
      !requestChange(changeOf('drag', event), (change) =>
        options.onReorder([...current.order], change),
      )
    ) {
      // Refused: the items are back where `keys()` has them.
      say('cancel', current, committed);
    } else {
      say('drop', current, current.order);
    }
    if (!current.isPointer) keepFocus(current.key);
  };

  /** The place among the other items for a pointer at `x`, `y`. */
  const indexAt = (current: Draft, x: number, y: number) => {
    const moving = new Set(current.keys);
    const others = current.order
      .filter((key) => !moving.has(key))
      .map(element)
      .filter((node) => node !== null);
    const rects = others.map((node) => node.getBoundingClientRect());
    const kind = axis();
    const isVertical = kind === 'vertical';
    // Up a reversed column, or against the reading direction along a row:
    // right to left, or left to right in a reversed right-to-left row.
    const isBackward = isVertical
      ? isReversed()
      : isReversed() !== isParentRtl(element(current.key));
    if (kind === 'grid') {
      return gridDropIndex(rects, { x, y }, { isReversed: isBackward });
    }
    const middles = rects.map((rect) =>
      isVertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2,
    );
    return dropIndex(middles, isVertical ? y : x, { isReversed: isBackward });
  };

  /** Where a pointer drag started, to keep the item under the pointer. */
  let follow: {
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly left: number;
    readonly top: number;
    pointerX: number;
    pointerY: number;
    /** How far the scrollers around the item went since the drag began. */
    scrollX: number;
    scrollY: number;
    frame: number;
    readonly scroll: AutoScroll | null;
    /** The copy that follows the pointer, with `hasPreview()`. */
    readonly preview: DragPreview | null;
    /** Where focus was in the item as the drag began, to put it back. */
    readonly focused: HTMLElement | null;
  } | null = null;

  // Layout offsets ignore transforms, so the translation doesn't count
  // itself, whether or not the styles apply it.
  const place = () => {
    if (!follow) return;
    if (follow.preview) {
      follow.preview.move(follow.pointerX, follow.pointerY);
      return;
    }
    const node = element(follow.key);
    if (!node) return;
    node.style.setProperty(
      '--drag-x',
      `${follow.pointerX - follow.x - (node.offsetLeft - follow.left) + follow.scrollX}px`,
    );
    node.style.setProperty(
      '--drag-y',
      `${follow.pointerY - follow.y - (node.offsetTop - follow.top) + follow.scrollY}px`,
    );
  };
  /**
   * Places the item now, and again once the list rendered a new order: in
   * a microtask, where React and Vue render a store change, so a scroll
   * inside an animation frame paints it in place, and in the next frame,
   * for a list that renders later.
   */
  const placeAfterRender = () => {
    place();
    if (!follow) return;
    const at = follow;
    queueMicrotask(() => {
      if (follow === at) place();
    });
    const view = element(follow.key)?.ownerDocument.defaultView;
    if (view && !follow.frame) {
      follow.frame = view.requestAnimationFrame(() => {
        if (!follow) return;
        follow.frame = 0;
        place();
      });
    }
  };

  /** The copy that follows the pointer: the item in flight, not where it drops. */
  const previewOf = (node: HTMLElement, from: { x: number; y: number }) => {
    const preview = bindDragPreview(node, from);
    preview.element.removeAttribute('data-moving');
    preview.element.removeAttribute('data-dragging');
    const count = draft.get()?.keys.length ?? 1;
    if (count > 1) {
      preview.element.setAttribute('data-drag-count', String(count));
      preview.element.style.setProperty('--drag-count', String(count));
    }
    return preview;
  };

  const stopFollowing = () => {
    if (!follow) return;
    const node = element(follow.key);
    follow.scroll?.stop();
    follow.preview?.remove();
    if (follow.frame) {
      node?.ownerDocument.defaultView?.cancelAnimationFrame(follow.frame);
    }
    node?.style.removeProperty('--drag-x');
    node?.style.removeProperty('--drag-y');
    follow = null;
  };

  const drag = createDrag(ctx, {
    element: () => {
      const key = offered ?? pressed;
      return key === null ? null : element(key);
    },
    threshold: 3,
    allowsKeyboard: () => false,
    shouldCancelOnEscape: () => true,
    pointerTypes: options.handle ? ['mouse', 'pen', 'touch'] : ['mouse', 'pen'],
    // A press a control inside the item handled, or one in a text field,
    // where it places the caret, stays theirs.
    shouldStart: (event) => {
      if (
        offered === null ||
        draft.get() !== null ||
        isDisabled(offered) ||
        event.defaultPrevented ||
        isTextEntry(event.composedPath?.()[0] ?? event.target)
      ) {
        return false;
      }
      pressed = offered;
      return true;
    },
    onDragStart: (detail) => {
      const key = pressed;
      const node = key === null ? null : element(key);
      if (key === null || !node || !grab(key, true)) return false;
      // A press on the item ends without pressing, as when the browser's
      // own drag takes over.
      innerHandlers.get(key)?.dragstart?.(detail.event as unknown as DragEvent);
      const settings = options.autoScroll;
      const from = {
        x: detail.x - detail.offsetX,
        y: detail.y - detail.offsetY,
      };
      follow = {
        key,
        ...from,
        left: node.offsetLeft,
        top: node.offsetTop,
        pointerX: detail.x,
        pointerY: detail.y,
        scrollX: 0,
        scrollY: 0,
        frame: 0,
        scroll:
          settings === false
            ? null
            : createAutoScroll({
                ...settings,
                document: node.ownerDocument,
                ignore: () => (follow ? element(follow.key) : null),
                // A pointer at rest over content that scrolled points at
                // another place, and the item scrolled away from it.
                onScroll: ({ scrolled }) => {
                  const current = draft.get();
                  if (!follow || !current) return;
                  const moved = scrolledAround(element(follow.key), scrolled);
                  follow.scrollX = moved.x;
                  follow.scrollY = moved.y;
                  const { pointerX, pointerY } = follow;
                  ctx.batch(() => moveTo(indexAt(current, pointerX, pointerY)));
                  placeAfterRender();
                },
              }),
        preview: options.hasPreview?.() ? previewOf(node, from) : null,
        // The press focused the item, which the renders moving it dropped.
        focused: focusIn(node),
      };
      place();
      return true;
    },
    onDrag: (detail) => {
      const current = draft.get();
      if (!current || !follow) return;
      follow.pointerX = detail.x;
      follow.pointerY = detail.y;
      follow.scroll?.update(detail.x, detail.y);
      moveTo(indexAt(current, detail.x, detail.y));
      // The list renders the new order after this.
      placeAfterRender();
    },
    onDragEnd: (detail) => {
      const key = follow?.key;
      const focused = follow?.focused ?? null;
      stopFollowing();
      pressed = null;
      if (detail.isCanceled) cancel();
      else drop(detail.event);
      if (key !== undefined && focused) keepFocus(key, focused);
    },
  });

  /**
   * Ends the move without a word, and the pointer drag moving it: a stop,
   * or the item removed. The draft ends first, so the canceled drag's end
   * finds nothing to put back and say.
   */
  const abandon = () => {
    stopFollowing();
    endDraft();
    drag.cancel();
  };

  // Stopping mid-move puts the items back, without a word.
  ctx.effect(() => abandon);

  if (options.handle) {
    ctx.itemEffect(options.handle, (_key, node) => {
      const handle = node as HTMLElement;
      if (handle.style.touchAction !== '') return;
      handle.style.touchAction = 'none';
      return () => {
        if (handle.style.touchAction === 'none') {
          handle.style.removeProperty('touch-action');
        }
      };
    });
  }

  /** Moves `key` to `index` among the others at once, and says so. */
  const move = (key: string, index: number, change: ChangeOptions) => {
    const order = options.keys();
    if (!order.includes(key)) return false;
    const next = moveKeys(order, [key], index);
    if (next === order) return false;
    // Read first: the change can move the item. Focus on a control inside
    // it, like a "Move up" button, stays there.
    const focused = focusIn(element(key));
    if (
      !requestChange(change, (asked) => options.onReorder([...next], asked))
    ) {
      return false;
    }
    say('drop', { key, keys: [key] }, next);
    if (focused) keepFocus(key, focused);
    return true;
  };

  /** Where a key moves the picked-up block, or `undefined` for other keys. */
  const stepOf = (event: KeyboardEvent, current: Draft) => {
    const index = current.order.indexOf(current.keys[0]!);
    const last = current.order.length - current.keys.length;
    if (event.key === 'Home') return 0;
    if (event.key === 'End') return last;
    const kind = axis();
    if (
      kind === 'grid' &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown')
    ) {
      const columns = columnsOf(
        current.order
          .map(element)
          .filter((node) => node !== null)
          .map((node) => node.getBoundingClientRect()),
      );
      const to = index + (event.key === 'ArrowUp' ? -columns : columns);
      // A row up from the first row, or down from the last, stays put.
      return to < 0 || to > last ? index : to;
    }
    const direction = arrowDirection(event.key, {
      axis: kind === 'grid' ? 'horizontal' : kind,
      isRtl: isParentRtl(element(current.key)),
    });
    if (direction === null) return undefined;
    // A reversed list shows a later place up, or the other way along a row.
    const step = isReversed() ? -direction : direction;
    return Math.max(0, Math.min(last, index + step));
  };

  /** A key pressed on the item itself or its handle, not a control in it. */
  const isOwnTarget = (key: string, event: Event) => {
    const target = (event.composedPath?.()[0] ?? event.target) as Node | null;
    return (
      target === element(key) || (!!target && !!handleOf(key)?.contains(target))
    );
  };

  const onKeyDown = (key: string, event: KeyboardEvent) => {
    if (event.defaultPrevented || isComposing(event)) return;
    const current = draft.get();
    const isModified = event.altKey || event.ctrlKey || event.metaKey;
    if (!current) {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        (options.allowsAltArrows?.() ?? false) &&
        isOwnTarget(key, event) &&
        !isDisabled(key)
      ) {
        const order = options.keys();
        const to = stepOf(event, {
          key,
          keys: [key],
          order,
          isPointer: false,
          hasMoved: false,
        });
        if (to === undefined) return;
        event.preventDefault();
        move(key, to, changeOf('drag', event));
        return;
      }
      if (isModified || event.shiftKey || event.repeat) return;
      if (!grabKeys().includes(event.key) || !isOwnTarget(key, event)) return;
      if (grab(key, false)) event.preventDefault();
      return;
    }
    if (current.isPointer) {
      preventPointerDragKey(event, grabKeys());
      return;
    }
    if (event.key === 'Tab') {
      cancel(false);
      return;
    }
    // Every other key stays here while an item is up, so roving focus or a
    // typeahead behind it doesn't move focus away; shortcuts pass.
    if (isModified) return;
    event.preventDefault();
    if (event.key === 'Escape') {
      cancel();
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (!event.repeat) drop(event);
    } else {
      const to = stepOf(event, current);
      if (to !== undefined) moveTo(to);
    }
  };

  const onPointerDown = (key: string, event: PointerEvent) => {
    offered = key;
    try {
      drag.handlers.pointerdown?.(event as never);
    } finally {
      offered = null;
    }
  };

  /** Each item's other handlers, for the `dragstart` that ends a press. */
  const innerHandlers = new Map<string, DomHandlers>();
  const handleHandlers = new Map<string, DomHandlers>();

  return {
    order: () => draft.get()?.order ?? options.keys(),
    isMoving: (key) => draft.get()?.keys.includes(key) ?? false,
    isDragging: (key) => {
      const current = draft.get();
      return !!current?.isPointer && current.keys.includes(key);
    },
    itemProps(key, handlers = {}) {
      innerHandlers.set(key, handlers);
      const current = draft.get();
      const isMoving = current?.keys.includes(key) ?? false;
      const { keydown, ...rest } = handlers;
      return {
        attrs: {
          'data-moving': isMoving ? '' : undefined,
          'data-dragging': isMoving && current?.isPointer ? '' : undefined,
        },
        on: {
          ...mergeHandlers(
            options.handle
              ? {}
              : { pointerdown: (event) => onPointerDown(key, event) },
            rest,
          ),
          keydown: (event) => {
            const wasPrevented = event.defaultPrevented;
            onKeyDown(key, event);
            if (event.defaultPrevented && !wasPrevented) return;
            keydown?.(event);
          },
        },
      };
    },
    handleProps(key) {
      let on = handleHandlers.get(key);
      if (!on) {
        on = {
          pointerdown: (event) => onPointerDown(key, event),
        } satisfies DomHandlers;
        handleHandlers.set(key, on);
      }
      return { attrs: {}, on };
    },
    grab: (key) => grab(key, false),
    moveTo,
    drop,
    cancel: () => cancel(),
    move: (key, index, change = { reason: 'action' }) =>
      move(key, index, change),
  };
}
