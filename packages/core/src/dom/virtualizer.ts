/**
 * `createVirtualizer`: render only the rows of a long list that are in and
 * near the scrolled view, for any list a definition keeps (a log, a table's
 * rows, a strip of days), as UI SDK's `createVirtualizer` does. Listbox
 * virtualizes through it (`components/listbox/virtual-list.ts`), so there
 * is one implementation.
 *
 * The engine is the `Virtualizer` from `@uniaria/core/virtual`, passed in,
 * so only lists that virtualize load it. Rows are keys, as everywhere in
 * UniAria: sizes measured stay with a key when the list is sorted or
 * filtered. Geometry is UniAria's: positions go on the row elements through
 * the binder, so scrolling within the rendered rows or a row changing size
 * renders nothing; only a change of the rendered keys does, which the
 * definition exposes as public state.
 *
 * Where it differs from UI SDK's, and why:
 * - Rows are keys, not indexes, and sizes are measured by key (UniAria's
 *   collections are keyed).
 * - Positions are styles the binder writes (`itemStyle()`), with
 *   `translate` and logical insets, so a consumer's transform composes and
 *   a horizontal list works right to left.
 * - Before the scroller has a size (on the server, in a closed popover) the
 *   first `initialItemCount` rows render, as Listbox's do.
 * - The scroll margin is measured from the `list` part, not given in px.
 * - `overscan` defaults to 10, as Listbox's, not 4: a held arrow key
 *   outruns 4 rows.
 * - Find in page for rows that aren't rendered isn't built.
 */

import { isDevelopmentMode, warn } from '#dev';
import { isRtl } from './locale';
import type { ReorderContext } from './reorder';
import { partEffect, partElement } from './types';
import type {
  VirtualAlign,
  VirtualRowRange,
  VirtualRows,
  VirtualRowsOptions,
  Virtualizer,
} from './virtual';

/** What `createVirtualizer` needs from `setup()`'s context. */
export interface VirtualizerContext extends ReorderContext {
  memo<const D extends readonly unknown[], T>(
    deps: () => D,
    compute: (...deps: D) => T,
  ): () => T;
}

/** A row's size in px along the list's axis, or one per key. */
export type VirtualItemSize = number | ((key: string) => number);

/** Styles `createVirtualizer` writes, through the binder. */
export type VirtualStyle = Readonly<Record<string, string | undefined>>;

export interface VirtualizerOptions {
  /**
   * The engine: `virtualizer` from `@uniaria/core/virtual`. Without one
   * nothing is virtualized: every key renders and no style is written.
   */
  readonly virtualizer: () => Virtualizer | undefined;
  /** The part that scrolls: its client box is the view. */
  readonly scroller: string;
  /**
   * The part the rows sit in, inside the scroller, if anything comes before
   * it there (a sticky header): its offset is the scroll margin, measured
   * again when the scroller's children resize, and `scrollTo` shows a row
   * below it.
   */
  readonly list?: string;
  /** The item parts that are rows, measured by key. */
  readonly items: string | readonly string[];
  /**
   * Every row's key, in order: the same array until the keys change (derive
   * it with `ctx.memo`), since a new array lays the rows out again.
   */
  readonly keys: () => readonly string[];
  /**
   * A row's size: exact, or the estimate until it is measured with
   * `shouldMeasureItems`. Unset, every row is measured, estimated at 32.
   */
  readonly itemSize?: () => VirtualItemSize | undefined;
  /** `itemSize` is an estimate and each rendered row is measured. */
  readonly shouldMeasureItems?: () => boolean;
  /** Rows rendered beyond each edge of the view. 10 by default. */
  readonly overscan?: () => number;
  /** A row, not a column. */
  readonly isHorizontal?: () => boolean;
  /**
   * Keys that stay rendered wherever the view is: the focused row, the tab
   * stop, the one `aria-activedescendant` names, a row being pressed.
   */
  readonly keep?: () => readonly (string | null | undefined)[];
  /** Rows rendered before the scroller has a size. 20 by default. */
  readonly initialItemCount?: () => number;
  /**
   * Called when the rows in view come within `endThreshold` rows of the
   * last one, once per row count: load the next page there.
   */
  readonly onEnd?: () => void;
  /** 10 by default. */
  readonly endThreshold?: number;
  /** For development warnings: the definition's name. */
  readonly name?: string;
}

export interface VirtualScrollOptions {
  /** The nearest edge (`auto`, the default), or one place in the view. */
  readonly align?: VirtualAlign;
}

export interface VirtualizerHandle {
  /** A `virtualizer` is set. */
  isOn(): boolean;
  /**
   * The keys to render, in list order: the rows in and near the view and
   * the kept ones. Every key when not virtualized. A new array only when
   * its contents change, so a selector compares it by identity.
   */
  renderedKeys(): readonly string[];
  /**
   * The rows in and near the view, as indexes into `keys()`, both
   * included; `null` until the scroller has a size or when not
   * virtualized.
   */
  range(): VirtualRowRange | null;
  /** A row's 1-based position, while virtualized: for `aria-posinset`. */
  position(key: string): number | undefined;
  /** How many rows, while virtualized: for `aria-setsize`. */
  setSize(): number | undefined;
  /** For the scroller: `overflow-anchor: none`. */
  scrollerStyle(): VirtualStyle | undefined;
  /** For the box the rows sit in: as long as every row together. */
  listStyle(): VirtualStyle | undefined;
  /**
   * For a row: absolutely positioned at its start, measured from the start
   * of `from`'s row when given (a row inside a group's box).
   */
  itemStyle(key: string, from?: string): VirtualStyle | undefined;
  /** For a box around the rows from `first` to `last`, such as a group. */
  spanStyle(first: string, last: string): VirtualStyle | undefined;
  /** Where a row starts along the axis, from the list's start, in px. */
  startOf(key: string): number;
  /** Where a row ends. */
  endOf(key: string): number;
  /** Every row's size together. */
  total(): number;
  /** The view's length along the axis: 0 until the scroller has a size. */
  viewSize(): number;
  /**
   * Scrolls a row into view, rendered or not, inside the scroller's
   * `scroll-padding`; once the view has a size, when it has none yet.
   */
  scrollTo(key: string, options?: VirtualScrollOptions): void;
  /** Bumped whenever a row may have moved, for a definition's own boxes. */
  layoutVersion(): number;
}

/** An unmeasured row with no `itemSize`. */
const ESTIMATE = 32;

const NONE: readonly string[] = [];

const isSame = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((key, index) => key === b[index]);

interface Rows {
  readonly keys: readonly string[];
  readonly indexOf: ReadonlyMap<string, number>;
}

/**
 * Renders only the rows of a long list in and near the view. Put
 * `renderedKeys()` in `expose()` and render those keys, keyed by them;
 * spread `scrollerStyle()`, `listStyle()` and `itemStyle(key)` into the
 * parts' styles, and `position(key)` and `setSize()` into
 * `aria-posinset` and `aria-setsize`.
 */
export function createVirtualizer(
  ctx: VirtualizerContext,
  options: VirtualizerOptions,
): VirtualizerHandle {
  const name = options.name ?? 'createVirtualizer';
  const itemParts =
    typeof options.items === 'string' ? [options.items] : options.items;
  const isOn = () => options.virtualizer() !== undefined;
  const isVertical = () => !(options.isHorizontal?.() ?? false);
  const overscan = () => options.overscan?.() ?? 10;
  const itemSize = () => options.itemSize?.();

  const rows = ctx.memo(
    () => [options.keys()] as const,
    (keys): Rows => {
      const indexOf = new Map<string, number>();
      keys.forEach((key, index) => indexOf.set(key, index));
      return { keys, indexOf };
    },
  );

  // Sizes: exact from `itemSize`, or measured by key and estimated until then.
  const isMeasured = () =>
    (options.shouldMeasureItems?.() ?? false) || itemSize() === undefined;
  const measured = new Map<string, number>();
  const sizeOf = (key: string): number => {
    if (isMeasured()) {
      const size = measured.get(key);
      if (size !== undefined) return size;
    }
    const size = itemSize();
    if (typeof size === 'function') return size(key);
    return size ?? ESTIMATE;
  };

  /** Bumped whenever the engine reports a change: the range is read again. */
  const version = ctx.state(0);
  /** Bumped whenever a row may have moved: rendered rows are written again. */
  const geometry = ctx.state(0);
  const bump = (cell: { get(): number; set(value: number): void }) =>
    cell.set(cell.get() + 1);

  let engine: VirtualRows | null = null;
  let scroller: HTMLElement | null = null;
  let isScrollerRtl = false;

  /** The rows' box's offset from the start of the scroller's content. */
  const offsetOf = (element: HTMLElement): number => {
    const list = options.list ? partElement(ctx, options.list) : null;
    if (!list || list === element || !element.contains(list)) return 0;
    const outer = element.getBoundingClientRect();
    const inner = list.getBoundingClientRect();
    if (isVertical()) {
      return inner.top - outer.top - element.clientTop + element.scrollTop;
    }
    if (isScrollerRtl) {
      const end = outer.left + element.clientLeft + element.clientWidth;
      return end - inner.right - element.scrollLeft;
    }
    return inner.left - outer.left - element.clientLeft + element.scrollLeft;
  };

  const scrollMargin = (element: HTMLElement) =>
    Math.max(0, Math.round(offsetOf(element)));
  /** The margin the engine was last given. */
  let margin = 0;

  const engineOptions = (element: HTMLElement): VirtualRowsOptions => {
    const current = rows();
    margin = scrollMargin(element);
    return {
      scroller: element,
      count: current.keys.length,
      keyOf: (index) => current.keys[index]!,
      sizeOf: (index) => sizeOf(current.keys[index]!),
      isHorizontal: !isVertical(),
      isRtl: isScrollerRtl,
      overscan: overscan(),
      scrollMargin: margin,
      onChange: () => {
        bump(version);
        // The engine moved the rows without a new size: a correction it
        // held (or wrote) changed every start, so the rows are written again.
        const length = engine?.total();
        if (length !== undefined && length !== lastTotal) {
          lastTotal = length;
          bump(geometry);
        }
      },
    };
  };
  /** The list's length the rows were last written for. */
  let lastTotal = -1;

  /**
   * After the binder has written the list's new length: the engine can
   * land a scroll that keeps a row in place, which the browser clamped
   * while the list was shorter.
   */
  const commit = () => ctx.afterFlush(() => engine?.committed?.());

  partEffect(
    ctx,
    options.scroller,
    (element) => {
      const virtualizer = options.virtualizer();
      if (!virtualizer) return;
      scroller = element;
      isScrollerRtl = isRtl(element);
      ctx.batch(() => {
        engine = virtualizer.create(engineOptions(element));
        lastTotal = engine.total();
        bump(version);
        bump(geometry);
      });
      return () => {
        engine?.destroy();
        engine = null;
        scroller = null;
        ctx.batch(() => {
          bump(version);
          bump(geometry);
        });
      };
    },
    isOn,
  );

  // What comes before the rows can change size later (a header's font
  // loads), moving the rows' box: the engine takes the new margin. Only
  // what comes before the list is observed: its own length is written
  // here, and observing it would loop the ResizeObserver.
  if (options.list) {
    partEffect(
      ctx,
      options.list,
      (list) => {
        const element = partElement(ctx, options.scroller);
        const view = list.ownerDocument.defaultView;
        if (!element?.contains(list) || !view?.ResizeObserver) return;
        const observer = new view.ResizeObserver(() => {
          if (!engine || !scroller || margin === scrollMargin(scroller)) {
            return;
          }
          const current = scroller;
          ctx.batch(() => {
            engine?.update(engineOptions(current));
            bump(version);
            bump(geometry);
            commit();
          });
        });
        for (let node: Element = list; node !== element;) {
          for (
            let before = node.previousElementSibling;
            before;
            before = before.previousElementSibling
          ) {
            observer.observe(before);
          }
          if (!node.parentElement) break;
          node = node.parentElement;
        }
        return () => observer.disconnect();
      },
      isOn,
    );
  }

  // New rows, sizes or overscan: the engine lays the rows out again.
  const layoutInputs = ctx.memo(
    () =>
      [
        rows(),
        itemSize(),
        options.shouldMeasureItems?.() ?? false,
        overscan(),
        isVertical(),
      ] as const,
    (..._inputs) => ({}),
  );
  ctx.watch(layoutInputs, () => {
    if (!engine || !scroller) return;
    engine.update(engineOptions(scroller));
    bump(version);
    bump(geometry);
    commit();
  });

  // Where each row starts before there is an engine (on the server, before
  // the scroller attaches): the sizes added up.
  const offsets = ctx.memo(
    () => [rows(), itemSize(), geometry.get()] as const,
    (current, _itemSize, _geometry): readonly number[] => {
      const result = new Array<number>(current.keys.length + 1);
      let at = 0;
      current.keys.forEach((key, index) => {
        result[index] = at;
        at += sizeOf(key);
      });
      result[current.keys.length] = at;
      return result;
    },
  );
  const startAt = (index: number): number =>
    engine ? engine.start(index) : (offsets()[index] ?? 0);
  const endAt = (index: number): number =>
    engine
      ? engine.start(index) + engine.size(index)
      : (offsets()[index + 1] ?? 0);
  const total = (): number =>
    engine ? engine.total() : (offsets()[rows().keys.length] ?? 0);

  const range = ctx.memo(
    () => [isOn(), version.get()] as const,
    (isVirtualized, _version): VirtualRowRange | null =>
      isVirtualized ? (engine?.range() ?? null) : null,
  );

  // The kept keys as one string, so a memo compares them by value.
  const kept = () =>
    JSON.stringify((options.keep?.() ?? NONE).filter((key) => key != null));

  let lastKeys: readonly string[] = NONE;
  const renderedKeys = ctx.memo(
    () =>
      [
        rows(),
        isOn(),
        range(),
        kept(),
        options.initialItemCount?.() ?? 20,
      ] as const,
    (current, isVirtualized, view, keep, initialCount): readonly string[] => {
      if (!isVirtualized) return (lastKeys = current.keys);
      const indexes = new Set<number>();
      if (view) {
        // The range is the engine's last: after the keys shrink, and before
        // a sync lays the rows out again, it may run past them.
        const end = Math.min(view.end, current.keys.length - 1);
        for (let at = view.start; at <= end; at++) indexes.add(at);
      } else {
        const count = Math.min(initialCount, current.keys.length);
        for (let index = 0; index < count; index++) indexes.add(index);
      }
      for (const key of JSON.parse(keep) as string[]) {
        const index = current.indexOf.get(key);
        if (index !== undefined) indexes.add(index);
      }
      const next = Array.from(indexes)
        .sort((a, b) => a - b)
        .map((index) => current.keys[index]!);
      if (!isSame(next, lastKeys)) lastKeys = next;
      return lastKeys;
    },
  );

  // A row that moved is written again; rows that stay put keep their props.
  ctx.watch(geometry.get, () => {
    if (isOn()) ctx.invalidateItems(renderedKeys());
  });

  // Loading more: once per row count, when the rows in view, without the
  // overscan, near the last row (UI SDK).
  let endCount = -1;
  ctx.watch(range, (view) => {
    if (!view || !options.onEnd) return;
    const count = rows().keys.length;
    if (count === endCount) return;
    const end = engine?.inView?.()?.end ?? view.end;
    if (end < count - 1 - (options.endThreshold ?? 10)) return;
    endCount = count;
    options.onEnd();
  });

  /** Absolutely positioned at `start` along the axis, with a length when given. */
  const place = (start: number, size?: number): VirtualStyle => {
    const vertical = isVertical();
    const along = isScrollerRtl && !vertical ? -start : start;
    return {
      position: 'absolute',
      'inset-block-start': '0',
      'inset-inline-start': '0',
      translate: vertical ? `0 ${along}px` : `${along}px 0`,
      ...(size === undefined
        ? {}
        : { [vertical ? 'block-size' : 'inline-size']: `${size}px` }),
    };
  };

  // Measured rows: observed by key; a 0 from a hidden row is ignored.
  // Every attached row is kept, so rows rendered before measuring turns on
  // (a virtualizer set later) are observed from then on.
  let observer: ResizeObserver | null = null;
  const attached = new Map<HTMLElement, string>();
  const isObserving = () => isOn() && isMeasured();
  const onResize = (entries: readonly ResizeObserverEntry[]) => {
    const current = rows();
    let hasChanged = false;
    ctx.batch(() => {
      for (const entry of entries) {
        const key = attached.get(entry.target as HTMLElement);
        if (key === undefined) continue;
        const box = entry.borderBoxSize?.[0];
        const rect = entry.target.getBoundingClientRect();
        const size = Math.round(
          isVertical()
            ? (box?.blockSize ?? rect.height)
            : (box?.inlineSize ?? rect.width),
        );
        if (size === 0 || measured.get(key) === size) continue;
        measured.set(key, size);
        hasChanged = true;
        const index = current.indexOf.get(key);
        if (engine && index !== undefined) engine.resize(index, size);
      }
      if (hasChanged) {
        bump(geometry);
        commit();
      }
    });
  };
  const watchRow = (target: HTMLElement) => {
    const view = target.ownerDocument.defaultView;
    if (!view?.ResizeObserver) return;
    observer ??= new view.ResizeObserver(onResize);
    observer.observe(target, { box: 'border-box' });
  };
  const observe = (key: string, element: unknown) => {
    const target = element as HTMLElement;
    attached.set(target, key);
    if (isObserving()) watchRow(target);
    else checkSize(key, target);
    return () => {
      attached.delete(target);
      observer?.unobserve(target);
    };
  };
  for (const part of itemParts) ctx.itemEffect(part, observe);
  ctx.watch(isObserving, (isNow) => {
    if (!isNow) {
      observer?.disconnect();
      return;
    }
    for (const target of attached.keys()) watchRow(target);
  });
  ctx.effect(() => () => {
    observer?.disconnect();
    observer = null;
  });

  // Development checks: a missing scroller, a kept key the consumer didn't
  // render, a row whose size isn't `itemSize`.
  let hasWarnedSize = false;
  const checkSize = (key: string, element: HTMLElement) => {
    if (!isOn() || hasWarnedSize || !isDevelopmentMode) return;
    const rect = element.getBoundingClientRect();
    const size = Math.round(isVertical() ? rect.height : rect.width);
    if (size === 0 || size === sizeOf(key)) return;
    hasWarnedSize = true;
    warn(
      `${name}: the row for "${key}" is ${size}px, but itemSize says ${sizeOf(key)}px, ` +
        'so rows overlap or leave gaps. Fix its size, or set shouldMeasureItems.',
    );
  };
  if (isDevelopmentMode) {
    ctx.effect(() => {
      if (!isOn()) return;
      const timer = setTimeout(() => {
        if (isOn() && !partElement(ctx, options.scroller)) {
          warn(
            `${name}: a virtualized list needs a ${options.scroller} part around its rows, ` +
              'with a height and overflow: auto.',
          );
        }
      });
      return () => clearTimeout(timer);
    });
    let hasWarnedKept = false;
    ctx.watch(renderedKeys, (keys) => {
      if (!isOn() || hasWarnedKept) return;
      setTimeout(() => {
        const rendered = new Set(keys);
        const missing = (options.keep?.() ?? NONE).find(
          (key) =>
            key != null &&
            rendered.has(key) &&
            itemParts.every((part) => ctx.itemElement(part, key) === null),
        );
        if (missing == null || hasWarnedKept) return;
        hasWarnedKept = true;
        warn(
          `${name}: "${missing}" is in renderedKeys but has no element. ` +
            'Render every key of renderedKeys, keyed by it.',
        );
      });
    });
  }

  return {
    isOn,
    renderedKeys,
    range,
    position(key) {
      const index = isOn() ? rows().indexOf.get(key) : undefined;
      return index === undefined ? undefined : index + 1;
    },
    setSize: () => (isOn() ? rows().keys.length : undefined),
    scrollerStyle: () => (isOn() ? { 'overflow-anchor': 'none' } : undefined),
    listStyle: () =>
      isOn()
        ? {
            position: 'relative',
            [isVertical() ? 'block-size' : 'inline-size']: `${total()}px`,
          }
        : undefined,
    itemStyle(key, from) {
      if (!isOn()) return undefined;
      const current = rows();
      const index = current.indexOf.get(key);
      if (index === undefined) return undefined;
      const origin = from === undefined ? undefined : current.indexOf.get(from);
      return place(
        startAt(index) - (origin === undefined ? 0 : startAt(origin)),
      );
    },
    spanStyle(first, last) {
      if (!isOn()) return undefined;
      const current = rows();
      const from = current.indexOf.get(first);
      const to = current.indexOf.get(last);
      if (from === undefined || to === undefined) return undefined;
      return place(startAt(from), endAt(to) - startAt(from));
    },
    startOf(key) {
      const index = rows().indexOf.get(key);
      return index === undefined ? 0 : startAt(index);
    },
    endOf(key) {
      const index = rows().indexOf.get(key);
      return index === undefined ? 0 : endAt(index);
    },
    total,
    viewSize: () => engine?.viewSize() ?? 0,
    scrollTo(key, scroll) {
      const index = rows().indexOf.get(key);
      if (index !== undefined) engine?.scrollTo(index, scroll?.align);
    },
    layoutVersion: geometry.get,
  };
}
