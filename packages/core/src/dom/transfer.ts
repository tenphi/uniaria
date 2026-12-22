/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/drag-and-drop/transfer.ts):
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
 * Moving items between lists (issue #111): cards across a board's columns,
 * files between folders, people between teams. UI SDK's `createTransfer`:
 * reordering across lists, with `createReorder`'s rules. The moving items
 * and every list's order live in a draft the definition renders as it
 * changes, only the drop asks for the new lists, once, and screen readers
 * hear each step.
 *
 * - **Keyboard.** Enter or Space picks the focused item up (`grabKeys()`).
 *   The arrows along its list move it there, Home and End to the list's
 *   ends, the arrows across move it to the next list that takes it at
 *   about the same place, Enter or Space drops it, whichever keys picked
 *   it up, and Escape puts it back. Tab, or focus going anywhere else, puts
 *   it back too. While an item is up, every other key stays with it;
 *   shortcuts with Ctrl, Command or Alt pass.
 * - **Pointer.** A mouse or pen press on an item that moves 3 px drags it,
 *   and the click after is prevented. Touch drags only from a `handle`. A
 *   copy follows the pointer above the page (`bindDragPreview`), since the
 *   item moves into another list's element, while the item itself shows
 *   where it would drop. The list under the pointer, or the nearest one,
 *   takes it. Near a scroller's edge it scrolls (`createAutoScroll`).
 *   Escape lets go. While it drags, the keys that would move focus, select
 *   or press are prevented and kept from the item's other handlers, as in
 *   `createReorder`.
 * - **Direction.** Left and Right follow the reading direction of the list
 *   the item is in, so an item with a `dir` of its own doesn't swap them.
 *   With `isReversed()`, for lists laid out in reverse (`column-reverse`,
 *   `row-reverse`), the pointer and the arrows along a list follow the
 *   screen, as in `createReorder`.
 * - **Lists that refuse.** `accepts(key, list)` skips a list, like a column
 *   at its limit, and one that doesn't take every item of a group.
 * - **Focus.** An item that had focus keeps it in its new list, once the
 *   framework rendered it there, on its handle or the control in it that
 *   had it, else on the item (`keepFocus`).
 * - **Items that change** while one moves: a block that moved stays after
 *   the same item. If the item itself goes, or its new list goes, the move
 *   ends, with a pointer drag of it.
 *
 * Where it differs from UI SDK: `axis` also takes lists of items that run
 * left to right, stacked; the reason is `drag` as in `createReorder`, with
 * the source saying how; `listProps()` marks the list the item is over;
 * and keys, presses and text fields are handled as in `createReorder`.
 */

import { arrowDirection, dropIndex } from '../collections';
import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { createAutoScroll } from './auto-scroll';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { bindDragPreview } from './drag-preview';
import type { DragPreview } from './drag-preview';
import { isComposing } from './events';
import { isRtl } from './locale';
import {
  focusIn,
  isParentRtl,
  keepItemFocus,
  placeAfterSame,
  preventPointerDragKey,
} from './reorder';
import type { ReorderContext } from './reorder';
import { isTextEntry } from './shortcuts';
import type {
  DomHandlers,
  DomItemHandlers,
  DomKeyedPartProps,
  DomPartProps,
} from './types';
import { mergeHandlers } from './types';

/** What a transfer needs of `setup()`'s context. */
export type TransferContext = ReorderContext;

/** Every list's item keys, in order, by the list's key. */
export type TransferLists = Readonly<Record<string, readonly string[]>>;

/** A step, for the message screen readers hear. */
export interface TransferMessage {
  /** Picked up, moved, dropped, or put back where it was. */
  readonly type: 'grab' | 'move' | 'drop' | 'cancel';
  readonly key: string;
  /** The item's name: `label(key)`, else its text. */
  readonly label: string;
  /** How many items move together. */
  readonly count: number;
  /** The name of the list it's in: `listLabel(list)`, else its key. */
  readonly list: string;
  /** Its position in that list, from 1. */
  readonly position: number;
  /** How many items that list has. */
  readonly total: number;
}

/** Where the picked-up item went, passed to `onTransfer()`. */
export interface TransferMove {
  readonly key: string;
  /** The list it started in. */
  readonly from: string;
  /** The list it went to. */
  readonly to: string;
  /** Its place there, from 0. */
  readonly index: number;
  /** Every item that moved, the picked-up one included, with its list. */
  readonly moved: readonly { readonly key: string; readonly from: string }[];
}

export interface TransferOptions {
  /** The item part. */
  readonly item: string;
  /** The list part, an item part keyed by the list's key. */
  readonly list: string;
  /**
   * A part inside each item to drag it by, rather than the whole item. A
   * handle drags with touch too.
   */
  readonly handle?: string;
  /** Every list now. */
  lists(): TransferLists;
  /**
   * Items dropped somewhere new: set these lists. Pass `change` on to the
   * bindable's `set()`. Cancelling it refuses the lists and puts the items
   * back: `change.cancel()` here, or the bindable's owner cancelling the
   * details it got.
   */
  onTransfer(
    lists: TransferLists,
    change: ChangeDetails,
    move: TransferMove,
  ): void;
  /** The lists in the order the arrows across go through them; `lists()`'s. */
  order?(): readonly string[];
  /**
   * How the items run in a list: `vertical` (default), with the lists side
   * by side like a board's columns, or `horizontal`, with the lists stacked.
   */
  axis?(): 'vertical' | 'horizontal';
  /**
   * Whether the items show in the reverse of their order in each list, as
   * with `flex-direction: column-reverse` or `row-reverse`, so the pointer
   * and the arrows along a list follow the screen; `false`.
   */
  isReversed?(): boolean;
  /** Whether `list` takes `key`, like a column at its limit; every list does. */
  accepts?(key: string, list: string): boolean;
  /** The keys that move with `key`, like the selection; `key` alone. */
  group?(key: string): Iterable<string>;
  /** Whether an item can't be picked up. */
  isDisabled?(key: string): boolean;
  /**
   * The keys that pick an item up: `['Enter', ' ']`. Enter and Space drop
   * it, whichever keys picked it up.
   */
  grabKeys?(): readonly string[];
  /** The name screen readers hear for an item; its text by default. */
  label?(key: string): string | undefined;
  /** The name screen readers hear for a list; its key by default. */
  listLabel?(list: string): string | undefined;
  /**
   * What screen readers hear for each step, in the page's language;
   * `transferMessage` (English) by default. `''` says nothing.
   */
  message?(message: TransferMessage): string;
  /**
   * How a pointer drag scrolls near a scroller's edge
   * (`createAutoScroll`); `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
}

export interface Transfer {
  /** The lists to render: the draft while an item moves, else `lists()`. */
  lists(): TransferLists;
  /** Whether an item is picked up, by itself or with its group. */
  isMoving(key: string): boolean;
  /** Whether a pointer drags the item, by itself or with its group. */
  isDragging(key: string): boolean;
  /** The list the picked-up item is in now, or `null`. */
  targetList(): string | null;
  /**
   * An item's `data-moving` and `data-dragging`, and its handlers. Pass the
   * item's other handlers (its press, its roving focus) as `handlers`, and
   * use what this returns in their place, as with `createReorder`.
   */
  itemProps(key: string, handlers?: DomItemHandlers): DomKeyedPartProps;
  /** A handle's `pointerdown`. */
  handleProps(key: string): DomPartProps;
  /** A list's `data-drop-target`, while the picked-up item is in it. */
  listProps(list: string): DomPartProps;
  /** Picks an item up, as Enter does; returns whether it did. */
  grab(key: string): boolean;
  /** Moves the picked-up items to `index` in `list`; returns whether they moved. */
  moveTo(list: string, index: number): boolean;
  /** Drops the picked-up items where they are. */
  drop(event?: Event): void;
  /** Puts the picked-up items back. */
  cancel(): void;
  /**
   * Moves an item to `index` in `list` at once, like a "Move to Done" menu
   * item. Returns `false` when nothing changes or the change is cancelled.
   * `change` is `{ reason: 'action' }` by default.
   */
  move(
    key: string,
    list: string,
    index: number,
    change?: ChangeOptions,
  ): boolean;
}

/** The English messages `createTransfer` announces by default. */
export function transferMessage({
  type,
  label,
  count,
  list,
  position,
  total,
}: TransferMessage): string {
  const name = count > 1 ? `${count} items` : label;
  const at = `${list}, position ${position} of ${total}`;
  if (type === 'grab') return `Picked up ${name}, ${at}.`;
  if (type === 'move') return `${name}, ${at}.`;
  if (type === 'drop') return `Dropped ${name} in ${at}.`;
  return `Moved ${name} back to ${at}.`;
}

interface Draft {
  /** The item picked up. */
  readonly key: string;
  /** Every key moving, in the order they show, the item's included. */
  readonly keys: readonly string[];
  /** The list the item started in. */
  readonly from: string;
  /** Every list as it shows now. */
  readonly lists: TransferLists;
  readonly isPointer: boolean;
  /** Whether it moved since it was picked up. */
  readonly hasMoved: boolean;
}

/** The lists with `keys` taken out and put in `list` at `index`, as one block. */
function transferred(
  lists: TransferLists,
  keys: readonly string[],
  list: string,
  index: number,
): TransferLists {
  const moving = new Set(keys);
  const next: Record<string, readonly string[]> = {};
  for (const [name, items] of Object.entries(lists)) {
    next[name] = items.filter((key) => !moving.has(key));
  }
  const target = [...(next[list] ?? [])];
  target.splice(Math.max(0, Math.min(target.length, index)), 0, ...keys);
  next[list] = target;
  return next;
}

const listOf = (lists: TransferLists, key: string) =>
  Object.keys(lists).find((list) => lists[list]!.includes(key));

const isSameLists = (a: TransferLists, b: TransferLists) => {
  const names = Object.keys(a);
  return (
    names.length === Object.keys(b).length &&
    names.every((list) => {
      const left = a[list]!;
      const right = b[list];
      return (
        right !== undefined &&
        left.length === right.length &&
        left.every((key, index) => right[index] === key)
      );
    })
  );
};

/** The lists with `keys` gathered into one block where `key` is in `list`. */
function gathered(
  lists: TransferLists,
  list: string,
  key: string,
  keys: readonly string[],
): TransferLists {
  if (keys.length < 2) return lists;
  const items = lists[list] ?? [];
  const before = items
    .slice(0, items.indexOf(key))
    .filter((each) => !keys.includes(each)).length;
  return transferred(lists, keys, list, before);
}

export function createTransfer(
  ctx: TransferContext,
  options: TransferOptions,
): Transfer {
  const draft = ctx.state<Draft | null>(null);
  /** The key the drag took a press on, which it moves. */
  let pressed: string | null = null;
  /**
   * The key of a press being offered to the drag, until it takes or leaves
   * it: a second finger, which it leaves, never replaces the first's.
   */
  let offered: string | null = null;
  let stopWatchingFocus: (() => void) | null = null;

  const element = (key: string) =>
    (ctx.itemElement(options.item, key) as HTMLElement | null) ?? null;
  const listElement = (list: string) =>
    (ctx.itemElement(options.list, list) as HTMLElement | null) ?? null;
  const handleOf = (key: string) =>
    options.handle === undefined
      ? null
      : ((ctx.itemElement(options.handle, key) as HTMLElement | null) ?? null);
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  const grabKeys = () => options.grabKeys?.() ?? ['Enter', ' '];
  const isVertical = () => (options.axis?.() ?? 'vertical') === 'vertical';
  const isReversed = () => options.isReversed?.() ?? false;
  /**
   * Whether `list` runs right to left: the list's own direction, else, with
   * no element for it, the direction `key` sits in.
   */
  const isListRtl = (list: string, key: string) => {
    const node = listElement(list);
    return node ? isRtl(node) : isParentRtl(element(key));
  };
  const order = () => options.order?.() ?? Object.keys(options.lists());
  const takes = (lists: TransferLists, list: string, keys: readonly string[]) =>
    list in lists &&
    (!options.accepts ||
      keys.every(
        (key) => lists[list]!.includes(key) || options.accepts!(key, list),
      ));
  const targetList = () => {
    const current = draft.get();
    return current ? (listOf(current.lists, current.key) ?? null) : null;
  };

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
  // A list the item enters or leaves is written again.
  ctx.watch(targetList, (next, previous) => {
    ctx.invalidateItems(
      [next, previous].filter((list) => list !== null) as string[],
    );
  });

  // Lists that change while an item moves: a block that moved stays after
  // the same item, and the move ends, with the pointer drag moving it, if
  // the item, or its new list, went.
  ctx.watch(
    () => options.lists(),
    (now) => {
      const current = draft.get();
      if (!current) return;
      const from = listOf(now, current.key);
      if (from === undefined) {
        abandon();
        return;
      }
      const keys = Object.values(now)
        .flat()
        .filter((key) => current.keys.includes(key));
      let lists: TransferLists;
      if (!current.hasMoved) {
        lists = gathered(now, from, current.key, keys);
      } else {
        const list = listOf(current.lists, current.key)!;
        if (!takes(now, list, keys)) {
          abandon();
          return;
        }
        const shown = current.lists[list]!;
        const index = placeAfterSame(
          shown,
          shown.indexOf(current.keys[0]!),
          now[list]!.filter((key) => !keys.includes(key)),
        );
        lists = transferred(now, keys, list, index);
      }
      if (
        isSameLists(lists, current.lists) &&
        keys.length === current.keys.length &&
        from === current.from
      ) {
        return;
      }
      draft.set({ ...current, keys, from, lists });
    },
  );

  const say = (
    type: TransferMessage['type'],
    current: Pick<Draft, 'key' | 'keys'>,
    lists: TransferLists,
  ) => {
    const node = element(current.key);
    const list = listOf(lists, current.key) ?? '';
    const items = lists[list] ?? [];
    const text = (options.message ?? transferMessage)({
      type,
      key: current.key,
      label:
        options.label?.(current.key) ||
        node?.textContent?.trim() ||
        current.key,
      count: current.keys.length,
      list: options.listLabel?.(list) || list,
      position: items.indexOf(current.key) + 1,
      total: items.length,
    });
    if (text === '') return;
    announce(text, node ? { document: node.ownerDocument } : {});
  };

  /**
   * Puts focus back where it is in `key`'s item when a render that moved it
   * dropped focus to the body, or rendered it as a new element in another
   * list.
   */
  const keepFocusIn = (key: string, focused = focusIn(element(key))) =>
    keepItemFocus(key, element, handleOf, focused);

  /** Ends the draft without a word: a stop, or the item removed. */
  const endDraft = () => {
    stopWatchingFocus?.();
    stopWatchingFocus = null;
    const current = draft.get();
    draft.set(null);
    // Watchers don't run once the instance has stopped, which is when a
    // stop mid-move ends the draft.
    if (current) {
      const list = listOf(current.lists, current.key);
      ctx.invalidateItems(list ? [...current.keys, list] : current.keys);
    }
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

  /**
   * Picks up an item and its group, gathered into one block where the item
   * is. Keys that are disabled, or that its list doesn't take, stay.
   */
  const grab = (key: string, isPointer: boolean): boolean => {
    const now = options.lists();
    const from = listOf(now, key);
    if (draft.get() || from === undefined || isDisabled(key)) return false;
    const group = new Set(options.group?.(key) ?? []);
    const keys = Object.values(now)
      .flat()
      .filter(
        (each) =>
          each === key ||
          (group.has(each) && !isDisabled(each) && takes(now, from, [each])),
      );
    const current: Draft = {
      key,
      keys,
      from,
      lists: gathered(now, from, key, keys),
      isPointer,
      hasMoved: false,
    };
    draft.set(current);
    say('grab', current, current.lists);
    if (!isPointer) {
      watchFocus(key);
      keepFocusIn(key);
    }
    return true;
  };

  const moveTo = (list: string, index: number): boolean => {
    const current = draft.get();
    if (!current || !takes(current.lists, list, current.keys)) return false;
    const lists = transferred(current.lists, current.keys, list, index);
    if (isSameLists(lists, current.lists)) return false;
    draft.set({ ...current, lists, hasMoved: true });
    say('move', current, lists);
    if (!current.isPointer) keepFocusIn(current.key);
    return true;
  };

  /** Puts the moving items back and says so. */
  const cancel = (shouldRefocus = true) => {
    const current = draft.get();
    if (!current) return;
    endDraft();
    say('cancel', current, options.lists());
    if (!current.isPointer && shouldRefocus) keepFocusIn(current.key);
  };

  const moveOf = (
    current: Pick<Draft, 'key' | 'keys' | 'from' | 'lists'>,
    before: TransferLists,
  ): TransferMove => {
    const to = listOf(current.lists, current.key) ?? current.from;
    return {
      key: current.key,
      from: current.from,
      to,
      index: current.lists[to]?.indexOf(current.key) ?? 0,
      moved: Object.entries(before).flatMap(([from, keys]) =>
        keys
          .filter((key) => current.keys.includes(key))
          .map((key) => ({ key, from })),
      ),
    };
  };

  const drop = (event?: Event) => {
    const current = draft.get();
    if (!current) return;
    const committed = options.lists();
    endDraft();
    if (isSameLists(current.lists, committed)) {
      say('drop', current, committed);
    } else if (
      !requestChange(changeOf('drag', event), (change) =>
        options.onTransfer(current.lists, change, moveOf(current, committed)),
      )
    ) {
      // Refused: the items are back where `lists()` has them.
      say('cancel', current, committed);
    } else {
      say('drop', current, current.lists);
    }
    if (!current.isPointer) keepFocusIn(current.key);
  };

  /** The list under a point: the one holding it, else the nearest. */
  const listAt = (x: number, y: number) => {
    let best: { list: string; distance: number } | undefined;
    for (const list of order()) {
      const node = listElement(list);
      if (!node?.isConnected) continue;
      const rect = node.getBoundingClientRect();
      const dx =
        x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
      const dy =
        y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
      const distance = Math.hypot(dx, dy);
      if (!best || distance < best.distance) best = { list, distance };
    }
    return best?.list;
  };

  /** Where the pointer at `x`, `y` puts the moving items. */
  const track = (x: number, y: number) => {
    const current = draft.get();
    const list = listAt(x, y);
    if (!current || list === undefined) return;
    const moving = new Set(current.keys);
    const others = (current.lists[list] ?? [])
      .filter((key) => !moving.has(key))
      .map(element)
      .filter((node) => node !== null);
    const vertical = isVertical();
    const middles = others.map((node) => {
      const rect = node.getBoundingClientRect();
      return vertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
    });
    // Up a reversed column, or against the reading direction along a row.
    const isBackward = vertical
      ? isReversed()
      : isReversed() !== isListRtl(list, current.key);
    moveTo(
      list,
      dropIndex(middles, vertical ? y : x, { isReversed: isBackward }),
    );
  };

  let follow: {
    readonly key: string;
    readonly preview: DragPreview;
    readonly scroll: AutoScroll | null;
    /** Where focus was in the item as the drag began, to put it back. */
    readonly focused: HTMLElement | null;
    x: number;
    y: number;
  } | null = null;

  const stopFollowing = () => {
    follow?.scroll?.stop();
    follow?.preview.remove();
    follow = null;
  };

  /** Each item's other handlers, for the `dragstart` that ends a press. */
  const innerHandlers = new Map<string, DomItemHandlers>();
  const handleHandlers = new Map<string, DomHandlers>();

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
      innerHandlers
        .get(key)
        ?.dragstart?.(detail.event as unknown as DragEvent, key);
      const preview = bindDragPreview(node, {
        x: detail.x - detail.offsetX,
        y: detail.y - detail.offsetY,
      });
      // The copy is the item in flight, not where it would drop.
      preview.element.removeAttribute('data-moving');
      preview.element.removeAttribute('data-dragging');
      const count = draft.get()?.keys.length ?? 1;
      if (count > 1) {
        preview.element.setAttribute('data-drag-count', String(count));
        preview.element.style.setProperty('--drag-count', String(count));
      }
      preview.move(detail.x, detail.y);
      const settings = options.autoScroll;
      follow = {
        key,
        preview,
        focused: focusIn(node),
        x: detail.x,
        y: detail.y,
        scroll:
          settings === false
            ? null
            : createAutoScroll({
                ...settings,
                document: node.ownerDocument,
                ignore: () => (follow ? element(follow.key) : null),
                // Content scrolled under a pointer at rest: it points at
                // another place.
                onScroll: () => {
                  const at = follow;
                  if (at) ctx.batch(() => track(at.x, at.y));
                },
              }),
      };
      return true;
    },
    onDrag: (detail) => {
      if (!follow) return;
      follow.x = detail.x;
      follow.y = detail.y;
      follow.preview.move(detail.x, detail.y);
      follow.scroll?.update(detail.x, detail.y);
      track(detail.x, detail.y);
    },
    onDragEnd: (detail) => {
      const key = follow?.key;
      const focused = follow?.focused ?? null;
      stopFollowing();
      pressed = null;
      if (detail.isCanceled) cancel();
      else drop(detail.event);
      // The item renders as a new element in its new list; focus follows.
      if (focused && key !== undefined) keepFocusIn(key, focused);
    },
  });

  /**
   * Ends the move without a word, and the pointer drag moving it: a stop,
   * or the item or its new list removed. The draft ends first, so the
   * canceled drag's end finds nothing to put back and say.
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

  /** Moves `key` to `index` in `list` at once, and says so. */
  const move = (
    key: string,
    list: string,
    index: number,
    change: ChangeOptions,
  ) => {
    const now = options.lists();
    const from = listOf(now, key);
    if (from === undefined || !takes(now, list, [key])) return false;
    const next = transferred(now, [key], list, index);
    if (isSameLists(next, now)) return false;
    // Read first: the change can move the item. Focus on a control inside
    // it, like a "Move to Done" button, stays there.
    const focused = focusIn(element(key));
    const moved = moveOf({ key, keys: [key], from, lists: next }, now);
    if (
      !requestChange(change, (asked) => options.onTransfer(next, asked, moved))
    ) {
      return false;
    }
    say('drop', { key, keys: [key] }, next);
    if (focused) keepFocusIn(key, focused);
    return true;
  };

  /** A key pressed on the item itself or its handle, not a control in it. */
  const isOwnTarget = (key: string, event: Event) => {
    const target = (event.composedPath?.()[0] ?? event.target) as Node | null;
    return (
      target === element(key) || (!!target && !!handleOf(key)?.contains(target))
    );
  };

  /** Moves the picked-up block one step for an arrow, Home or End. */
  const step = (event: KeyboardEvent, current: Draft) => {
    const list = listOf(current.lists, current.key) ?? current.from;
    const items = current.lists[list]!;
    const index = items.indexOf(current.keys[0]!);
    const vertical = isVertical();
    const isRtlHere = isListRtl(list, current.key);
    const along = arrowDirection(event.key, {
      axis: vertical ? 'vertical' : 'horizontal',
      isRtl: isRtlHere,
    });
    if (along !== null) {
      // A reversed list shows a later place up, or the other way along a row.
      moveTo(list, index + (isReversed() ? -along : along));
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      moveTo(list, event.key === 'Home' ? 0 : items.length);
      return;
    }
    const across = arrowDirection(event.key, {
      axis: vertical ? 'horizontal' : 'vertical',
      isRtl: isRtlHere,
    });
    if (across === null) return;
    const names = order();
    // The next list that takes it, at about the same place.
    for (
      let at = names.indexOf(list) + across;
      at >= 0 && at < names.length;
      at += across
    ) {
      if (moveTo(names[at]!, index)) break;
    }
  };

  const onKeyDown = (key: string, event: KeyboardEvent) => {
    if (event.defaultPrevented || isComposing(event)) return;
    const current = draft.get();
    const isModified = event.altKey || event.ctrlKey || event.metaKey;
    if (!current) {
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
      step(event, current);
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

  return {
    lists: () => draft.get()?.lists ?? options.lists(),
    isMoving: (key) => draft.get()?.keys.includes(key) ?? false,
    isDragging: (key) => {
      const current = draft.get();
      return !!current?.isPointer && current.keys.includes(key);
    },
    targetList,
    itemProps(key, handlers = {}) {
      innerHandlers.set(key, handlers);
      const current = draft.get();
      const isMoving = current?.keys.includes(key) ?? false;
      const { keydown, ...rest } = handlers;
      return {
        key,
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
            keydown?.(event, key);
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
    listProps(list) {
      return {
        attrs: {
          'data-drop-target': targetList() === list ? '' : undefined,
        },
      };
    },
    grab: (key) => grab(key, false),
    moveTo,
    drop,
    cancel: () => cancel(),
    move: (key, list, index, change = { reason: 'action' }) =>
      move(key, list, index, change),
  };
}
