/*
 * Portions adapted from UI SDK
 * (packages/core/src/foundation/drag-and-drop/tree-reorder.ts):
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
 * Reordering and nesting a tree (issue #111): an outline, a sidebar of
 * pages, folders of files. The tree is a flat list of rows in reading order,
 * each with its level (`TreeRow`), so an item and the rows under it are one
 * block that moves whole. UI SDK's `createTreeReorder`, on `createDrag`,
 * shaped like `createReorder`: the block moves through a draft the
 * definition renders, and only the drop asks for the new rows, once.
 *
 * - **Keyboard.** Enter or Space picks the focused row up with everything
 *   under it (`grabKeys()`). Up and Down move it between the rows on
 *   screen, skipping a place where it can't go; Left and Right take it out
 *   a level and in one (swapped right to left); Home and End move it to the
 *   first and last place it fits; Enter or Space drops it, whichever keys
 *   picked it up, and Escape, Tab or focus going elsewhere puts it back. Up
 *   and Down aim for the level it started at, or where Left and Right last
 *   put it, so passing a deeper branch doesn't keep it there.
 * - **Pointer.** A mouse or pen press that moves 3 px drags the row (touch
 *   only from a `handle`). Up and down it goes between the rows on screen;
 *   each `indent()` sideways is a level. The row gets `--drag-x` and
 *   `--drag-y` as `createReorder`'s item does, or with `hasPreview()` a
 *   copy follows the pointer (`bindDragPreview`). Near a scroller's edge
 *   the tree scrolls (`createAutoScroll`). While it drags, the keys that
 *   would move focus, select or press are prevented and kept from the
 *   row's other handlers, as in `createReorder`.
 * - **Direction.** Left and Right, and a drag sideways, follow the tree's
 *   reading direction, read from the rows' parent, so a row with a `dir`
 *   of its own doesn't swap them. A tree runs top to bottom, so there is
 *   no `isReversed()`.
 * - **No adoption.** A block never takes another item's children: where
 *   the row below is deeper, it goes in as deep (`treeLevelRange`), and
 *   `maxLevel()` keeps its deepest row within the limit. `accepts()` keeps
 *   it out of an item that holds nothing, like a file (Cube UI Kit's tree
 *   table drops only on rows that take them).
 * - **Only rows on screen take part.** Rows inside a collapsed item have no
 *   element, or a `hidden` one, so the block moves past them with their
 *   parent. The keys never
 *   move it into a collapsed item (one whose rows are all off screen), where
 *   it would leave the screen and take focus with it; a pointer can.
 * - **Focus** goes back after a render moved the row, as `createReorder`'s
 *   does: to its handle or the control in it that had it, else to the row.
 * - **Rows that change** while one moves keep it under the same parent,
 *   after the same sibling; the move ends, with a pointer drag of it, if
 *   the row goes.
 * - **Announcements.** Each step says the level, the parent and the place
 *   among siblings (`treeReorderMessage`, English, or `message()`).
 */

import { arrowDirection, dropIndex } from '../collections';
import type { TreeRow } from '../collections';
import {
  blockMaxLevel,
  isSameTreeRows,
  moveTreeRows,
  placeTreeRows,
  subtreeEnd,
  treeLevelRange,
  treeRowAnchor,
  treeRowPlace,
} from '../collections/tree-reorder';
import type { ChangeDetails, ChangeOptions } from '../runtime';
import { announce } from './announcer';
import { createAutoScroll, scrolledAround } from './auto-scroll';
import type { AutoScroll, AutoScrollSettings } from './auto-scroll';
import { changeOf, requestChange } from './change';
import { createDrag } from './drag';
import { bindDragPreview } from './drag-preview';
import type { DragPreview } from './drag-preview';
import { isComposing } from './events';
import {
  focusIn,
  isParentRtl,
  keepItemFocus,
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

/** What a tree reorder needs of `setup()`'s context: a reorder's. */
export type TreeReorderContext = ReorderContext;

/** A step, for the message screen readers hear. */
export interface TreeReorderMessage {
  /** Picked up, moved, dropped, or put back where it was. */
  readonly type: 'grab' | 'move' | 'drop' | 'cancel';
  readonly key: string;
  /** The item's name: `label(key)`, else its text. */
  readonly label: string;
  /** Its parent's name, or `undefined` at the top level. */
  readonly parent: string | undefined;
  /** Its level, from 1. */
  readonly level: number;
  /** Its place among its siblings, from 1. */
  readonly position: number;
  /** How many siblings it has, itself included. */
  readonly total: number;
}

/** Where the picked-up item went, passed to `onTreeReorder()`. */
export interface TreeReorderMove {
  readonly key: string;
  /** Its new parent's key, or `null` at the top level. */
  readonly parent: string | null;
  /** Its place among the parent's children, from 0. */
  readonly index: number;
}

export interface TreeReorderOptions {
  /** The row part. */
  readonly item: string;
  /**
   * A part inside each row to drag it by, rather than the whole row. A
   * handle drags with touch too, and gets `touch-action: none`.
   */
  readonly handle?: string;
  /** The rows now, in reading order, each with its level from 1. */
  rows(): readonly TreeRow[];
  /**
   * Asks for new rows, once, when an item drops. Pass `change` on to a
   * bindable's `set()`. Cancelling it refuses the rows and puts the item
   * back: `change.cancel()` here, or the bindable's owner cancelling the
   * details it got. `move` says where the item went.
   */
  onTreeReorder(
    rows: readonly TreeRow[],
    change: ChangeDetails,
    move: TreeReorderMove,
  ): void;
  /** How far a drag goes sideways for each level, in CSS pixels; 24. */
  indent?(): number;
  /** The deepest level a row may reach, from 1; no limit by default. */
  maxLevel?(): number | undefined;
  /**
   * Whether `parent` takes `key` as a child (`null`: the top level), like
   * a folder that holds files while a file holds nothing; every row does.
   * A block goes only where its parent takes it, at the nearest level that
   * does.
   */
  accepts?(key: string, parent: string | null): boolean;
  /** An item that can't be picked up. It still moves aside for others. */
  isDisabled?(key: string): boolean;
  /**
   * The keys that pick an item up: `Enter` and `' '` (Space) by default.
   * Pass `['Enter']` where Space selects. Enter and Space drop it,
   * whichever keys picked it up.
   */
  grabKeys?(): readonly string[];
  /** The name screen readers hear for an item; its text by default. */
  label?(key: string): string | undefined;
  /**
   * What screen readers hear for each step, in the page's language;
   * `treeReorderMessage` (English) by default. `''` says nothing.
   */
  message?(message: TreeReorderMessage): string;
  /**
   * How a pointer drag scrolls near a scroller's edge
   * (`createAutoScroll`); `false` turns it off.
   */
  readonly autoScroll?: AutoScrollSettings | false;
  /**
   * Whether a pointer drags a copy of the row above the page
   * (`bindDragPreview`) while the row itself shows where it would drop;
   * `false`, so the row follows the pointer.
   */
  hasPreview?(): boolean;
}

export interface TreeReorder {
  /** The rows to render: the draft while an item moves, else `rows()`. */
  rows(): readonly TreeRow[];
  /** Whether a row is picked up, by itself or under the item that is. */
  isMoving(key: string): boolean;
  /** Whether a pointer drags the row, by itself or under the item it drags. */
  isDragging(key: string): boolean;
  /**
   * A row's `data-moving` and `data-dragging`, and its handlers: its
   * `keydown`, and its `pointerdown` without a handle. Pass the row's
   * other handlers (its press, its roving focus) as `handlers`, and use
   * what this returns in their place: a key the reorder takes, like an
   * arrow under a pointer drag, doesn't reach them, and a drag ends their
   * press without pressing.
   */
  itemProps(key: string, handlers?: DomItemHandlers): DomKeyedPartProps;
  /** A handle's `pointerdown`. */
  handleProps(key: string): DomPartProps;
  /** Picks an item up, as Enter does; returns whether it did. */
  grab(key: string): boolean;
  /**
   * Moves the picked-up block to `slot` among the other rows on screen,
   * from 0, at the level nearest `level` that fits there. Returns whether
   * it moved.
   */
  place(slot: number, level: number): boolean;
  /** Drops the picked-up block where it is. */
  drop(event?: Event): void;
  /** Puts the picked-up block back. */
  cancel(): void;
  /**
   * Moves an item and the rows under it before the row `before`, or to the
   * end, at the level nearest `level` that fits there, like an "Indent"
   * menu item. Returns `false` when nothing changes or the change is
   * cancelled. `change` is `{ reason: 'action' }` by default.
   */
  move(
    key: string,
    before: string | null,
    level: number,
    change?: ChangeOptions,
  ): boolean;
}

/** The English messages `createTreeReorder` announces by default. */
export function treeReorderMessage({
  type,
  label,
  parent,
  level,
  position,
  total,
}: TreeReorderMessage): string {
  const at = `level ${level}${parent ? ` in ${parent}` : ''}, position ${position} of ${total}`;
  if (type === 'grab') return `Picked up ${label}, ${at}.`;
  if (type === 'move') return `${label}, ${at}.`;
  if (type === 'drop') return `Dropped ${label} at ${at}.`;
  return `Moved ${label} back to ${at}.`;
}

interface Draft {
  /** The item picked up. */
  readonly key: string;
  /** The item and every row under it. */
  readonly keys: readonly string[];
  /** Every row as it shows now. */
  readonly rows: readonly TreeRow[];
  readonly isPointer: boolean;
  /** Whether the block left where it was picked up. */
  readonly hasMoved: boolean;
}

const indexOfKey = (rows: readonly TreeRow[], key: string) =>
  rows.findIndex((row) => row.key === key);

export function createTreeReorder(
  ctx: TreeReorderContext,
  options: TreeReorderOptions,
): TreeReorder {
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
  /**
   * The level Up and Down aim for: where the item started, or where Left
   * and Right last put it.
   */
  let aim = 1;

  const element = (key: string) =>
    (ctx.itemElement(options.item, key) as HTMLElement | null) ?? null;
  const handleOf = (key: string) =>
    options.handle === undefined
      ? null
      : ((ctx.itemElement(options.handle, key) as HTMLElement | null) ?? null);
  // A row inside a collapsed item has no element, or one that is `hidden`,
  // as a tree that renders every row hides them.
  const isShown = (row: TreeRow) => {
    const node = element(row.key);
    return !!node?.isConnected && !node.hidden;
  };
  const isDisabled = (key: string) => options.isDisabled?.(key) ?? false;
  const grabKeys = () => options.grabKeys?.() ?? ['Enter', ' '];
  const blockOf = (rows: readonly TreeRow[], index: number) =>
    rows.slice(index, subtreeEnd(rows, index)).map((row) => row.key);

  // Rows whose moving or dragging state changed are written again.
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

  // Rows that change while an item moves: the block keeps its place, under
  // the same parent after the same sibling, and ends if the item went.
  ctx.watch(
    () => options.rows(),
    (now) => {
      const current = draft.get();
      if (!current) return;
      const index = indexOfKey(now, current.key);
      if (index < 0) {
        abandon();
        return;
      }
      const keys = blockOf(now, index);
      let rows = now;
      if (current.hasMoved) {
        const at = indexOfKey(current.rows, current.key);
        const rest = now.filter((row) => !keys.includes(row.key));
        const anchor = treeRowAnchor(current.rows, at, rest) ?? {
          // The parent went: the row that came next, at the same level.
          before:
            current.rows
              .slice(at)
              .find(
                (row) =>
                  !current.keys.includes(row.key) &&
                  !keys.includes(row.key) &&
                  indexOfKey(now, row.key) >= 0,
              )?.key ?? null,
          level: current.rows[at]!.level,
        };
        rows = placeTreeRows(
          now,
          current.key,
          anchor.before,
          anchor.level,
          options.maxLevel?.(),
        );
      }
      const isSameKeys =
        keys.length === current.keys.length &&
        keys.every((key, at) => key === current.keys[at]);
      if (isSameKeys && isSameTreeRows(rows, current.rows)) return;
      draft.set({
        ...current,
        keys: isSameKeys ? current.keys : keys,
        rows,
      });
    },
  );

  const say = (
    type: TreeReorderMessage['type'],
    key: string,
    rows: readonly TreeRow[],
  ) => {
    const index = indexOfKey(rows, key);
    if (index < 0) return;
    const { parent, index: position } = treeRowPlace(rows, index);
    const level = rows[index]!.level;
    const parentIndex = parent === null ? -1 : indexOfKey(rows, parent);
    let total = 0;
    for (
      let at = parentIndex + 1;
      at < rows.length && rows[at]!.level >= level;
      at++
    ) {
      if (rows[at]!.level === level) total++;
    }
    const name = (each: string) =>
      options.label?.(each) || element(each)?.textContent?.trim() || each;
    const text = (options.message ?? treeReorderMessage)({
      type,
      key,
      label: name(key),
      parent: parent === null ? undefined : name(parent),
      level,
      position: position + 1,
      total,
    });
    if (text === '') return;
    const node = element(key);
    announce(text, node ? { document: node.ownerDocument } : {});
  };

  /** Puts focus back where it is in `key`'s row, once a render moved it. */
  const keepFocusIn = (key: string, focused = focusIn(element(key))) =>
    keepItemFocus(key, element, handleOf, focused);

  /** Ends the draft without a word: a stop, or the item removed. */
  const endDraft = () => {
    stopWatchingFocus?.();
    stopWatchingFocus = null;
    const current = draft.get();
    draft.set(null);
    // The watcher above doesn't run once the instance has stopped.
    if (current) ctx.invalidateItems(current.keys);
  };

  // Focus landing outside the moving rows puts them back, as Tab does.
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
    const rows = options.rows();
    const index = indexOfKey(rows, key);
    if (draft.get() || index < 0 || isDisabled(key)) return false;
    aim = rows[index]!.level;
    const current: Draft = {
      key,
      keys: blockOf(rows, index),
      rows,
      isPointer,
      hasMoved: false,
    };
    draft.set(current);
    say('grab', key, rows);
    if (!isPointer) {
      watchFocus(key);
      keepFocusIn(key);
    }
    return true;
  };

  /** The rows on screen other than the block, and the block's slot among them. */
  const slots = (current: Draft) => {
    const moving = new Set(current.keys);
    const at = indexOfKey(current.rows, current.key);
    const isOther = (row: TreeRow) => !moving.has(row.key) && isShown(row);
    return {
      others: current.rows.filter(isOther),
      slot: current.rows.slice(0, at).filter(isOther).length,
      level: current.rows[at]!.level,
    };
  };

  /**
   * Whether `parent` hides the rows under it, as a collapsed item does:
   * it has rows of its own other than the block, and none is on screen.
   */
  const hidesChildren = (
    rows: readonly TreeRow[],
    parent: string | null,
    block: ReadonlySet<string>,
  ) => {
    if (parent === null) return false;
    const at = indexOfKey(rows, parent);
    const level = rows[at]!.level;
    let hasChildren = false;
    for (let index = at + 1; index < rows.length; index++) {
      const row = rows[index]!;
      if (row.level <= level) break;
      if (row.level !== level + 1 || block.has(row.key)) continue;
      if (isShown(row)) return false;
      hasChildren = true;
    }
    return hasChildren;
  };

  /**
   * The rows with the block at `key` moved between `above` and `below`, at
   * the level nearest `level` that fits there and whose parent `accepts()`
   * it, the shallower first on a tie; `undefined` when none does. With
   * `shouldShow`, a parent that hides its rows refuses it too: a row the
   * keys move in there would leave the screen, and focus with it.
   */
  const fit = (
    rows: readonly TreeRow[],
    key: string,
    block: ReadonlySet<string>,
    above: TreeRow | undefined,
    below: TreeRow | undefined,
    level: number,
    shouldShow = false,
  ) => {
    const { min, max } = treeLevelRange(
      above,
      below,
      blockMaxLevel(rows, block, options.maxLevel?.()),
    );
    if (min > max) return undefined;
    const target = Math.max(min, Math.min(max, level));
    const before = below?.key ?? null;
    if (!options.accepts && !shouldShow) {
      return moveTreeRows(rows, key, before, target);
    }
    const levels = [target];
    for (let distance = 1; distance <= max - min; distance++) {
      if (target - distance >= min) levels.push(target - distance);
      if (target + distance <= max) levels.push(target + distance);
    }
    for (const each of levels) {
      const next = moveTreeRows(rows, key, before, each);
      const { parent } = treeRowPlace(next, indexOfKey(next, key));
      if (options.accepts && !options.accepts(key, parent)) continue;
      if (shouldShow && hidesChildren(next, parent, block)) continue;
      return next;
    }
    return undefined;
  };

  const place = (slot: number, level: number): boolean => {
    const current = draft.get();
    if (!current) return false;
    const { others } = slots(current);
    const to = Math.max(0, Math.min(others.length, slot));
    const rows = fit(
      current.rows,
      current.key,
      new Set(current.keys),
      others[to - 1],
      others[to],
      level,
      !current.isPointer,
    );
    if (!rows || rows === current.rows) return false;
    draft.set({ ...current, rows, hasMoved: true });
    say('move', current.key, rows);
    if (!current.isPointer) keepFocusIn(current.key);
    return true;
  };

  /** Where `key` sits in `rows`, for `onTreeReorder()`. */
  const moveOf = (rows: readonly TreeRow[], key: string): TreeReorderMove => ({
    key,
    ...treeRowPlace(rows, indexOfKey(rows, key)),
  });

  /** Puts the moving rows back and says so. */
  const cancel = (shouldRefocus = true) => {
    const current = draft.get();
    if (!current) return;
    endDraft();
    say('cancel', current.key, options.rows());
    if (!current.isPointer && shouldRefocus) keepFocusIn(current.key);
  };

  const drop = (event?: Event) => {
    const current = draft.get();
    if (!current) return;
    const committed = options.rows();
    endDraft();
    if (isSameTreeRows(current.rows, committed)) {
      say('drop', current.key, committed);
    } else if (
      !requestChange(changeOf('drag', event), (change) =>
        options.onTreeReorder(
          current.rows,
          change,
          moveOf(current.rows, current.key),
        ),
      )
    ) {
      // Refused: the rows are back where `rows()` has them.
      say('cancel', current.key, committed);
    } else {
      say('drop', current.key, current.rows);
    }
    if (!current.isPointer) keepFocusIn(current.key);
  };

  /** Where a pointer drag started, to keep the row under the pointer. */
  let follow: {
    readonly key: string;
    readonly x: number;
    readonly y: number;
    readonly left: number;
    readonly top: number;
    /** The level the row had when the drag began. */
    readonly level: number;
    pointerX: number;
    pointerY: number;
    /** How far the scrollers around the row went since the drag began. */
    scrollX: number;
    scrollY: number;
    frame: number;
    readonly scroll: AutoScroll | null;
    /** The copy that follows the pointer, with `hasPreview()`. */
    readonly preview: DragPreview | null;
    /** Where focus was in the row as the drag began, to put it back. */
    readonly focused: HTMLElement | null;
  } | null = null;

  /** Moves the block to the place and level under the pointer. */
  const track = () => {
    const current = draft.get();
    if (!current || !follow) return;
    const { others } = slots(current);
    const middles = others.map((row) => {
      const rect = element(row.key)!.getBoundingClientRect();
      return rect.top + rect.height / 2;
    });
    const sideways =
      (follow.pointerX - follow.x + follow.scrollX) *
      (isParentRtl(element(current.key)) ? -1 : 1);
    place(
      dropIndex(middles, follow.pointerY),
      follow.level + Math.round(sideways / (options.indent?.() ?? 24)),
    );
  };

  // Layout offsets ignore transforms, so the translation doesn't count
  // itself, whether or not the styles apply it.
  const placeRow = () => {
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
   * Places the row now, and again once the tree rendered new rows: in a
   * microtask, where React and Vue render a store change, and in the next
   * frame, for a tree that renders later.
   */
  const placeAfterRender = () => {
    placeRow();
    if (!follow) return;
    const at = follow;
    queueMicrotask(() => {
      if (follow === at) placeRow();
    });
    const view = element(follow.key)?.ownerDocument.defaultView;
    if (view && !follow.frame) {
      follow.frame = view.requestAnimationFrame(() => {
        if (!follow) return;
        follow.frame = 0;
        placeRow();
      });
    }
  };

  /** The copy that follows the pointer: the row in flight, not where it drops. */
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
    // A press a control inside the row handled, or one in a text field,
    // stays theirs.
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
      innerHandlers
        .get(key)
        ?.dragstart?.(detail.event as unknown as DragEvent, key);
      const settings = options.autoScroll;
      const from = {
        x: detail.x - detail.offsetX,
        y: detail.y - detail.offsetY,
      };
      const rows = options.rows();
      follow = {
        key,
        ...from,
        left: node.offsetLeft,
        top: node.offsetTop,
        level: rows[indexOfKey(rows, key)]!.level,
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
                onScroll: ({ scrolled }) => {
                  if (!follow || !draft.get()) return;
                  const moved = scrolledAround(element(follow.key), scrolled);
                  follow.scrollX = moved.x;
                  follow.scrollY = moved.y;
                  ctx.batch(track);
                  placeAfterRender();
                },
              }),
        preview: options.hasPreview?.() ? previewOf(node, from) : null,
        // The press focused the row, which the renders moving it dropped.
        focused: focusIn(node),
      };
      placeRow();
      return true;
    },
    onDrag: (detail) => {
      if (!draft.get() || !follow) return;
      follow.pointerX = detail.x;
      follow.pointerY = detail.y;
      follow.scroll?.update(detail.x, detail.y);
      track();
      placeAfterRender();
    },
    onDragEnd: (detail) => {
      const key = follow?.key;
      const focused = follow?.focused ?? null;
      stopFollowing();
      pressed = null;
      if (detail.isCanceled) cancel();
      else drop(detail.event);
      if (key !== undefined && focused) keepFocusIn(key, focused);
    },
  });

  /**
   * Ends the move without a word, and the pointer drag moving it: a stop,
   * or the row removed. The draft ends first, so the canceled drag's end
   * finds nothing to put back and say.
   */
  const abandon = () => {
    stopFollowing();
    endDraft();
    drag.cancel();
  };

  // Stopping mid-move puts the rows back, without a word.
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

  const move = (
    key: string,
    before: string | null,
    level: number,
    change: ChangeOptions,
  ) => {
    const rows = options.rows();
    const from = indexOfKey(rows, key);
    if (from < 0) return false;
    const block = new Set(blockOf(rows, from));
    const rest = rows.filter((row) => !block.has(row.key));
    const at = before === null ? rest.length : indexOfKey(rest, before);
    if (at < 0) return false;
    const next = fit(rows, key, block, rest[at - 1], rest[at], level);
    if (!next || next === rows || isSameTreeRows(next, rows)) return false;
    // Read first: the change can move the row. Focus on a control inside
    // it, like an "Indent" button, stays there.
    const focused = focusIn(element(key));
    const isTaken = requestChange(change, (asked) =>
      options.onTreeReorder(next, asked, moveOf(next, key)),
    );
    if (!isTaken) return false;
    say('drop', key, next);
    if (focused) keepFocusIn(key, focused);
    return true;
  };

  /** A key pressed on the row itself or its handle, not a control in it. */
  const isOwnTarget = (key: string, event: Event) => {
    const target = (event.composedPath?.()[0] ?? event.target) as Node | null;
    return (
      target === element(key) || (!!target && !!handleOf(key)?.contains(target))
    );
  };

  /** Steps from `from` by `step` until the block fits, short of `end`. */
  const placeFrom = (from: number, step: 1 | -1, end: number) => {
    for (let to = from; step > 0 ? to <= end : to >= end; to += step) {
      if (place(to, aim)) return;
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
    // Every other key stays here while a row is up, so roving focus or a
    // typeahead behind it doesn't move focus away; shortcuts pass.
    if (isModified) return;
    event.preventDefault();
    const { others, slot, level } = slots(current);
    if (event.key === 'Escape') {
      cancel();
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (!event.repeat) drop(event);
    } else if (event.key === 'ArrowUp') {
      placeFrom(slot - 1, -1, 0);
    } else if (event.key === 'ArrowDown') {
      placeFrom(slot + 1, 1, others.length);
    } else if (event.key === 'Home') {
      placeFrom(0, 1, slot - 1);
    } else if (event.key === 'End') {
      placeFrom(others.length, -1, slot + 1);
    } else {
      const direction = arrowDirection(event.key, {
        axis: 'horizontal',
        isRtl: isParentRtl(element(current.key)),
      });
      if (direction !== null && place(slot, level + direction)) {
        aim = slots(draft.get()!).level;
      }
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

  /** Each row's other handlers, for the `dragstart` that ends a press. */
  const innerHandlers = new Map<string, DomItemHandlers>();
  const handleHandlers = new Map<string, DomHandlers>();

  return {
    rows: () => draft.get()?.rows ?? options.rows(),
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
    grab: (key) => grab(key, false),
    place,
    drop,
    cancel: () => cancel(),
    move: (key, before, level, change = { reason: 'action' }) =>
      move(key, before, level, change),
  };
}
