/*
 * Portions adapted from UI SDK (packages/core/src/foundation/lists/stick-to-bottom.ts):
 * Copyright 2026 Vercel, Inc.
 * Portions adapted from React Spectrum (react-stately/src/virtualizer/ScrollAnchor.ts):
 * Copyright 2026 Adobe. All rights reserved.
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
 * Stick to bottom (issue #120): a scroller whose content grows at its end,
 * such as a chat transcript streaming a reply, a build log or a terminal,
 * follows the end while the reader is there, and lets go once they scroll
 * up, so they can read. UI SDK's `createStickToBottom`, with React Aria's
 * rule for the row that keeps its place (`ScrollAnchor.ts`).
 *
 * - **Following.** While following, any growth of the scroller or its rows
 *   scrolls to the end: new rows, a row that grows as a reply streams in,
 *   the scroller itself shrinking.
 * - **Letting go.** A wheel, touch or key going up (ArrowUp, PageUp, Home,
 *   not in a text field or already handled) stops following at once, before
 *   any frame lands, unless a scroller inside takes it (a code block in a
 *   message); any other scroll up away from the end stops it too.
 *   Scrolling back to within `threshold()` of the end follows again, by the
 *   scrollbar too.
 * - **A slow touch** (owner, 2026-12-07, #266). A touch may still turn down,
 *   so its scroll decides, but a finger dragged slowly while content grows
 *   every frame never gets `threshold()` from the end before following
 *   snaps it back. So a finger that has clearly moved up the content,
 *   `TOUCH_UP` pixels down the screen from its highest point since it
 *   touched, more than across, lets go too, and while it keeps going that
 *   way, being within `threshold()` of the end follows nothing. Moving back
 *   up the screen as far ends that.
 * - **Keeping the place.** While not following, the row nearest the top of
 *   the view whose top edge is in view (else the least clipped one, React
 *   Aria's rule) keeps its place as content is added or resized above it,
 *   in every browser: `overflow-anchor` isn't Baseline, so the scroll is
 *   corrected in script and the browser's own anchoring is turned off on
 *   the scroller (inline, unless it has an inline value of its own).
 *   `keepDistanceFromEnd()` covers content whose rows it can't track.
 * - **Unseen.** `hasUnseen()` says content arrived below while not
 *   following; it clears at the bottom, for a "Jump to latest" button.
 * - **Reduced motion.** `scrollToBottom({ behavior: 'smooth' })` lands at
 *   once while the page's window matches `(prefers-reduced-motion:
 *   reduce)`, read at the call (`./motion.ts`).
 *
 * Rows are the scroller's children, or a single wrapper's (a scroll area's
 * content), found again whenever children come and go.
 */

import { scrollBehavior } from './motion';
import type { InteractionContext } from './types';
import { partEffect } from './types';

export interface StickToBottomOptions {
  /** The part that scrolls. */
  readonly part: string;
  /** How close to the end, in pixels, still counts as the bottom; 24. */
  threshold?(): number;
  /** Whether it follows from the start, scrolled to the end; `true`. */
  readonly shouldFollowInitially?: boolean;
}

export interface StickToBottom {
  /** New content scrolls into view. */
  isFollowing(): boolean;
  /** The end is within `threshold()` of the view. */
  isAtBottom(): boolean;
  /** Content arrived below while not following. Clears at the bottom. */
  hasUnseen(): boolean;
  /**
   * Scrolls to the end and follows again. A `smooth` behavior scrolls at
   * once while the reader prefers reduced motion.
   */
  scrollToBottom(options?: { readonly behavior?: ScrollBehavior }): void;
  /** Stops following, as if the reader scrolled up. */
  release(): void;
  /**
   * Keeps the distance from the end through the next growth. Rows added
   * above keep their place without it; call it right before adding content
   * whose rows it can't track, such as one block that grows at its top.
   */
  keepDistanceFromEnd(): void;
}

const ANCHOR = 'overflow-anchor';
const UP_KEYS = new Set(['ArrowUp', 'PageUp', 'Home']);
/**
 * How far, in pixels, a finger moves down the screen, scrolling up, before
 * it counts as going up: past a tremble, short of a browser's touch slop.
 */
const TOUCH_UP = 8;

/** The one finger on the scroller, and how it has moved. */
interface Finger {
  readonly id: number;
  readonly startX: number;
  /** Its highest and lowest points since it last turned. */
  top: number;
  bottom: number;
  /** It has clearly moved up the content, and hasn't turned back since. */
  isGoingUp: boolean;
}

/** A row and its top in content coordinates. */
interface Pinned {
  readonly row: Element;
  readonly top: number;
}

export function createStickToBottom(
  ctx: InteractionContext,
  options: StickToBottomOptions,
): StickToBottom {
  const following = ctx.state(options.shouldFollowInitially ?? true);
  const atBottom = ctx.state(true);
  const unseen = ctx.state(false);

  // Nothing renders these, so they aren't state.
  let scroller: HTMLElement | null = null;
  /** The scroll position set here last, so it doesn't read as the reader's. */
  let ours: number | null = null;
  let lastTop = 0;
  let lastHeight = 0;
  /** The distance from the end `keepDistanceFromEnd()` saved. */
  let fromEnd: number | null = null;
  let pinned: Pinned | undefined;
  let finger: Finger | null = null;

  const threshold = () => options.threshold?.() ?? 24;
  const distance = (el: HTMLElement) =>
    el.scrollHeight - el.clientHeight - el.scrollTop;

  const set = (next: {
    isFollowing?: boolean;
    isAtBottom?: boolean;
    hasUnseen?: boolean;
  }) =>
    ctx.batch(() => {
      if (next.isFollowing !== undefined) following.set(next.isFollowing);
      if (next.isAtBottom !== undefined) atBottom.set(next.isAtBottom);
      if (next.hasUnseen) unseen.set(true);
      if (atBottom.get()) unseen.set(false);
    });

  /** The rows: the children, or a lone wrapper's, like a scroll area's. */
  const rowsOf = (el: Element) => {
    let parent = el;
    while (
      parent.children.length === 1 &&
      parent.children[0]!.children.length > 0
    ) {
      parent = parent.children[0]!;
    }
    return parent;
  };

  /** In content coordinates, so a scroll isn't a row moving. */
  const offset = (el: HTMLElement, row: Element) =>
    row.getBoundingClientRect().top -
    el.getBoundingClientRect().top +
    el.scrollTop;

  /**
   * React Aria's anchor: the row nearest the top of the view whose top edge
   * is in view, else the least clipped one.
   */
  const pin = (el: HTMLElement) => {
    pinned = undefined;
    if (following.get()) return;
    const rows = rowsOf(el).children;
    const box = el.getBoundingClientRect();
    /** The first row from `index` that draws a box (a hidden one doesn't). */
    const drawn = (index: number) => {
      while (
        index < rows.length &&
        rows[index]!.getClientRects().length === 0
      ) {
        index++;
      }
      return index;
    };
    // Binary search for the first row that ends below the view's top.
    let first = -1;
    let low = 0;
    let high = rows.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const probe = drawn(middle);
      if (probe > high) {
        high = middle - 1;
        continue;
      }
      if (rows[probe]!.getBoundingClientRect().bottom <= box.top) {
        low = probe + 1;
      } else {
        first = probe;
        high = middle - 1;
      }
    }
    if (first < 0) return;
    let row = rows[first]!;
    let rect = row.getBoundingClientRect();
    if (rect.top < box.top) {
      // Clipped at the top: the next row, if its top is in view, holds
      // better, since the clipped one may grow above the view.
      const next = drawn(first + 1);
      const nextRect = rows[next]?.getBoundingClientRect();
      if (nextRect && nextRect.top < box.bottom) {
        row = rows[next]!;
        rect = nextRect;
      }
    }
    if (rect.top >= box.bottom) return;
    pinned = { row, top: rect.top - box.top + el.scrollTop };
  };

  const toEnd = (el: HTMLElement, behavior?: ScrollBehavior) => {
    const top = el.scrollHeight - el.clientHeight;
    ours = Math.max(0, Math.round(top));
    // Under reduced motion a smooth scroll lands at once, even one asked for.
    if (scrollBehavior(el, behavior) === 'smooth') {
      el.scrollTo({ top, behavior: 'smooth' });
    } else el.scrollTop = top;
  };

  const resized = () => {
    const el = scroller;
    if (!el) return;
    // A frame can resize after the reader scrolled and before the scroll's
    // event: take the scroll first, so following doesn't snap them back.
    if (Math.abs(el.scrollTop - lastTop) > 1) scrolled();
    let hasGrownBelow = false;
    if (fromEnd !== null && el.scrollHeight !== lastHeight) {
      // Content went in above: keep the same distance from the end.
      ours = Math.round(el.scrollHeight - el.clientHeight - fromEnd);
      el.scrollTop = ours;
      fromEnd = null;
    } else if (following.get()) {
      toEnd(el);
    } else {
      const moved =
        pinned && el.contains(pinned.row)
          ? offset(el, pinned.row) - pinned.top
          : 0;
      if (Math.abs(moved) >= 1) {
        // Content that shrank below the view pulled the scroll back already.
        const isClamped = el.scrollTop < lastTop && distance(el) < 1;
        ours = Math.round((isClamped ? lastTop : el.scrollTop) + moved);
        el.scrollTop = ours;
      }
      hasGrownBelow = el.scrollHeight - moved > lastHeight;
    }
    lastHeight = el.scrollHeight;
    lastTop = el.scrollTop;
    pin(el);
    // One change, so content that pushes the end out of view stays unseen.
    set({ isAtBottom: distance(el) <= threshold(), hasUnseen: hasGrownBelow });
  };

  const scrolled = () => {
    const el = scroller;
    if (!el) return;
    const top = el.scrollTop;
    const isAtEnd = distance(el) <= threshold();
    const isOurs = ours !== null && Math.abs(top - ours) <= 1;
    if (isOurs) {
      // A scroll set here, or the browser finishing it smoothly.
      if (isAtEnd) ours = null;
    } else if (top < lastTop - 1 && !isAtEnd) {
      // The reader took over: a position set here earlier that no event
      // reached, such as the end it already was at, is theirs if they come
      // back to it.
      ours = null;
      set({ isFollowing: false });
    } else if (isAtEnd && !finger?.isGoingUp) {
      set({ isFollowing: true });
    }
    lastTop = top;
    set({ isAtBottom: isAtEnd });
    pin(el);
  };

  partEffect(ctx, options.part, (el) => {
    scroller = el;
    const hasOwnAnchor = el.style.getPropertyValue(ANCHOR) !== '';
    if (!hasOwnAnchor) el.style.setProperty(ANCHOR, 'none');
    const view = el.ownerDocument.defaultView;
    const sizes = view ? new view.ResizeObserver(resized) : undefined;
    const watchSizes = () => {
      sizes?.disconnect();
      // The border box, so padding that grows counts too.
      sizes?.observe(el, { box: 'border-box' });
      for (const child of el.children) {
        sizes?.observe(child, { box: 'border-box' });
      }
    };
    // Children come and go; each new one is watched as it arrives.
    const children = view
      ? new view.MutationObserver(() => {
          watchSizes();
          watchRows();
          resized();
        })
      : undefined;
    const watchRows = () => {
      children?.disconnect();
      for (let parent: Element | undefined = el; parent;) {
        children?.observe(parent, { childList: true });
        parent = parent.children.length === 1 ? parent.children[0] : undefined;
      }
    };
    watchSizes();
    watchRows();
    // A wheel, touch or key going up lets go at once, before any frame
    // lands. A key a field or a widget inside takes scrolls nothing, nor
    // does a wheel or key a scroller inside takes (a code block in a
    // message), and if they do after all, the scroll lets go.
    const onIntent = (event: Event) => {
      const isUp =
        event.type === 'wheel'
          ? (event as WheelEvent).deltaY < 0 && !scrollsInside(event.target, el)
          : event.type === 'keydown'
            ? UP_KEYS.has((event as KeyboardEvent).key) &&
              !event.defaultPrevented &&
              !isTextField(event.target) &&
              !scrollsInside(event.target, el)
            : true;
      if (!isUp || el.scrollHeight <= el.clientHeight) return;
      ours = null;
      // A touch may still go down: its scroll decides, unless the finger
      // clearly goes up.
      if (event.type !== 'touchmove') set({ isFollowing: false });
      else if (isFingerGoingUp(event as TouchEvent)) {
        set({ isFollowing: false });
        pin(el);
      }
    };
    /** Follows the finger; whether it just turned to go up the content. */
    const isFingerGoingUp = (event: TouchEvent): boolean => {
      const current = finger;
      const touch = current
        ? Array.from(event.changedTouches).find(
            (each) => each.identifier === current.id,
          )
        : undefined;
      if (!current || !touch) return false;
      const y = touch.clientY;
      current.top = Math.min(current.top, y);
      current.bottom = Math.max(current.bottom, y);
      if (current.isGoingUp) {
        // Back up the screen as far: it scrolls down now.
        if (current.bottom - y >= TOUCH_UP) {
          current.isGoingUp = false;
          current.top = y;
        }
        return false;
      }
      const down = y - current.top;
      const across = Math.abs(touch.clientX - current.startX);
      if (down < TOUCH_UP || down <= across) return false;
      // A scroller inside takes it (a code block in a message).
      if (scrollsInside(event.target, el)) return false;
      current.isGoingUp = true;
      current.bottom = y;
      return true;
    };
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches.length === 1 ? event.touches[0] : undefined;
      // A second finger pinches; neither counts.
      finger = touch
        ? {
            id: touch.identifier,
            startX: touch.clientX,
            top: touch.clientY,
            bottom: touch.clientY,
            isGoingUp: false,
          }
        : null;
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length === 0) finger = null;
    };
    el.addEventListener('scroll', scrolled, { passive: true });
    el.addEventListener('wheel', onIntent, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onIntent, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('keydown', onIntent);
    lastHeight = el.scrollHeight;
    if (following.get()) toEnd(el);
    lastTop = el.scrollTop;
    set({ isAtBottom: distance(el) <= threshold() });
    pin(el);
    return () => {
      sizes?.disconnect();
      children?.disconnect();
      el.removeEventListener('scroll', scrolled);
      el.removeEventListener('wheel', onIntent);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onIntent);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('keydown', onIntent);
      finger = null;
      if (!hasOwnAnchor && el.style.getPropertyValue(ANCHOR) === 'none') {
        el.style.removeProperty(ANCHOR);
      }
      if (scroller === el) {
        scroller = null;
        pinned = undefined;
      }
    };
  });

  return {
    isFollowing: () => following.get(),
    isAtBottom: () => atBottom.get(),
    hasUnseen: () => unseen.get(),
    scrollToBottom({ behavior } = {}) {
      set({ isFollowing: true });
      if (scroller) toEnd(scroller, behavior);
    },
    release() {
      set({ isFollowing: false });
      if (scroller) pin(scroller);
    },
    keepDistanceFromEnd() {
      // From the height as of the last resize, so a call made just after
      // the content changed, still unmeasured, keeps the same place.
      if (scroller) {
        fromEnd = lastHeight - scroller.clientHeight - scroller.scrollTop;
      }
    },
  };
}

/**
 * Whether a scroll up from `target` goes to a scroller between it and `el`:
 * one that can still go up, or one that passes no scroll on
 * (`overscroll-behavior`), as the browser chains it.
 */
function scrollsInside(target: EventTarget | null, el: HTMLElement): boolean {
  const view = el.ownerDocument.defaultView;
  for (
    let node = target as Element | null;
    node && node !== el && view;
    node = node.parentElement
  ) {
    if (node.scrollHeight <= node.clientHeight) continue;
    const style = view.getComputedStyle(node);
    if (!/auto|scroll|overlay/.test(style.overflowY)) continue;
    if (node.scrollTop > 0 || style.overscrollBehaviorY !== 'auto') {
      return true;
    }
  }
  return false;
}

/** A field where Up and Home move the caret rather than scroll. */
function isTextField(target: EventTarget | null): boolean {
  const element = target as Partial<HTMLElement> | null;
  return (
    element?.localName === 'input' ||
    element?.localName === 'textarea' ||
    element?.localName === 'select' ||
    element?.isContentEditable === true
  );
}
