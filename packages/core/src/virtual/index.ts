/**
 * `@uniaria/core/virtual` — the engine a virtualized list takes as its
 * `virtualizer` prop (Listbox virtualization spec, Resolved questions 1 and
 * 2): `@tanstack/virtual-core`, pinned to one version and bundled into this
 * entry with its development checks compiled out, behind the `Virtualizer`
 * interface UniAria owns. Only lists that virtualize import it.
 *
 * ```ts
 * import { virtualizer } from '@uniaria/core/virtual';
 * useBehavior(listbox, { items, virtualizer, itemSize: 32 });
 * ```
 *
 * UniAria measures rows itself (by key, ignoring the 0 a hidden row
 * reports) and hands the sizes to the engine, which keeps the view anchored
 * when a row above it changes size.
 */

/*! @tanstack/virtual-core | MIT License | Copyright (c) 2021-present Tanner Linsley */

import {
  Virtualizer as Engine,
  observeElementOffset,
} from '@tanstack/virtual-core';
import type { Rect, VirtualizerOptions } from '@tanstack/virtual-core';

import type {
  VirtualAlign,
  VirtualRowRange,
  VirtualRows,
  VirtualRowsOptions,
  Virtualizer,
} from '../dom/virtual';

type EngineOptions = VirtualizerOptions<HTMLElement, HTMLElement>;

/** A `scroll-padding` length in px; `auto` and anything unresolved is 0. */
const toPx = (value: string): number => Number.parseFloat(value) || 0;

function create(initial: VirtualRowsOptions): VirtualRows {
  let options = initial;
  // The engine lays the rows out again only when its key function changes,
  // so each set of options gets a new one, and nothing else does.
  let getItemKey = (index: number) => options.keyOf(index);
  /** A row to scroll to once the view has a size, and where. */
  let pending: { index: number; align: VirtualAlign } | null = null;
  /** The engine counts the margin in every start; the interface doesn't. */
  const margin = () => options.scrollMargin ?? 0;
  /** Reads the scroller's size now, rather than at the next resize. */
  let refresh: (() => void) | undefined;
  /** Right to left, a horizontal scroller's `scrollLeft` runs below 0. */
  const sign = () => (options.isHorizontal && options.isRtl ? -1 : 1);

  const engineOptions = (
    padding: { start: number; end: number } = { start: 0, end: 0 },
  ): EngineOptions => {
    return {
      count: options.count,
      getScrollElement: () => options.scroller,
      getItemKey,
      estimateSize: (index) => options.sizeOf(index),
      horizontal: options.isHorizontal,
      isRtl: options.isRtl,
      overscan: options.overscan,
      scrollMargin: margin(),
      // What comes before the rows stays over them, like a sticky header,
      // so a row scrolled to its start shows below it (UI SDK).
      scrollPaddingStart: padding.start + margin(),
      scrollPaddingEnd: padding.end,
      initialRect: { width: 0, height: 0 },
      // A new engine (a restart, a virtualizer turned on) starts where the
      // scroller is, rather than scrolling it back to the start.
      initialOffset: () => {
        const element = options.scroller;
        return options.isHorizontal
          ? element.scrollLeft * sign()
          : element.scrollTop;
      },
      // The engine reads a right-to-left offset as `-scrollLeft` but writes
      // it as is, which the browser clamps to 0: write it signed.
      scrollToFn: (offset, { adjustments = 0, behavior }, instance) => {
        instance.scrollElement?.scrollTo({
          [options.isHorizontal ? 'left' : 'top']:
            (offset + adjustments) * sign(),
          behavior,
        });
      },
      observeElementOffset,
      // The view is the scroller's client box, which a scrollbar and borders
      // don't count in; read again on each resize.
      observeElementRect: (_instance, report: (rect: Rect) => void) => {
        const element = options.scroller;
        const read = () => {
          report({ width: element.clientWidth, height: element.clientHeight });
          if (pending !== null && viewSize() > 0) {
            const { index, align } = pending;
            pending = null;
            scrollTo(index, align);
          }
        };
        refresh = read;
        read();
        const view = element.ownerDocument.defaultView;
        if (!view?.ResizeObserver) return;
        const observer = new view.ResizeObserver(read);
        observer.observe(element);
        return () => {
          observer.disconnect();
          if (refresh === read) refresh = undefined;
        };
      },
      onChange: () => options.onChange(),
    };
  };

  const engine = new Engine<HTMLElement, HTMLElement>(engineOptions());
  const unmount = engine._didMount();
  engine._willUpdate();

  const viewSize = (): number => {
    const rect = engine.scrollRect;
    return rect ? (options.isHorizontal ? rect.width : rect.height) : 0;
  };

  /** A row's laid-out box; sizes are read in `getTotalSize()`. */
  const item = (index: number) => {
    engine.getTotalSize();
    return engine.measurementsCache[index];
  };

  /**
   * A correction the engine holds while the scroller can't take a write
   * (an overscroll bounce, a fling on iOS): until it writes it, the rows
   * show shifted back by it, as its own `getVirtualItems()` gives them,
   * and the total is shorter by it.
   */
  const held = (): number => {
    const [first] = engine.getVirtualItems();
    const box = first && engine.measurementsCache[first.index];
    return box ? box.start - first.start : 0;
  };

  const scrollTo = (index: number, align: VirtualAlign = 'auto'): void => {
    if (index < 0 || index >= options.count) return;
    if (viewSize() === 0) refresh?.();
    if (viewSize() === 0) {
      pending = { index, align };
      return;
    }
    pending = null;
    const element = options.scroller;
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    let padding = { start: 0, end: 0 };
    if (style) {
      padding = options.isHorizontal
        ? {
            start: toPx(style.scrollPaddingLeft),
            end: toPx(style.scrollPaddingRight),
          }
        : {
            start: toPx(style.scrollPaddingTop),
            end: toPx(style.scrollPaddingBottom),
          };
      if (options.isHorizontal && options.isRtl) {
        padding = { start: padding.end, end: padding.start };
      }
    }
    engine.setOptions(engineOptions(padding));
    if (align === 'center') {
      // The engine centres a row in the whole view; the rows' part of it
      // starts past the margin and the scroll padding.
      const box = item(index);
      if (!box) return;
      const view = viewSize() - padding.start - margin() - padding.end;
      engine.scrollToOffset(
        box.start + box.size / 2 - padding.start - margin() - view / 2,
        { align: 'start' },
      );
      return;
    }
    engine.scrollToIndex(index, { align });
  };

  return {
    update(next) {
      options = next;
      getItemKey = (index: number) => options.keyOf(index);
      engine.setOptions(engineOptions());
      // `sizeOf` has every size UniAria knows, measured ones included: a
      // size the engine kept from `resize()` would outlive a switch from
      // measured rows to exact ones.
      engine.measure();
    },
    committed() {
      // What waited for the list's new length: a scroll that keeps a row
      // in place, which the browser clamped while the list was shorter.
      engine._willUpdate();
    },
    viewSize,
    range(): VirtualRowRange | null {
      const indexes = engine.getVirtualIndexes();
      if (indexes.length === 0) return null;
      return { start: indexes[0]!, end: indexes[indexes.length - 1]! };
    },
    inView(): VirtualRowRange | null {
      const visible = engine.calculateRange();
      return visible
        ? { start: visible.startIndex, end: visible.endIndex }
        : null;
    },
    start: (index) => {
      const box = item(index);
      return box ? box.start - margin() - held() : 0;
    },
    size: (index) => item(index)?.size ?? 0,
    total: () => engine.getTotalSize(),
    resize(index, size) {
      engine.resizeItem(index, size);
    },
    scrollTo,
    destroy() {
      pending = null;
      unmount();
    },
  };
}

/** `@tanstack/virtual-core` behind UniAria's `Virtualizer` interface. */
export const virtualizer: Virtualizer = { create };

export type {
  VirtualAlign,
  VirtualRowRange,
  VirtualRows,
  VirtualRowsOptions,
  Virtualizer,
} from '../dom/virtual';
