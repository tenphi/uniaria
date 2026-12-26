/**
 * A virtualized list, from the approved spec (`./virtualization.md`): the
 * rendered set (the options in and near the view, plus the pins), where
 * each row sits, and moving the view to an option by its position rather
 * than by its element. Listbox composes it; it reads the collection and the
 * pins Listbox gives it, and the engine is the `virtualizer` prop's.
 *
 * The rows, their sizes, the engine and the styles are `createVirtualizer`'s
 * (`dom/virtualizer.ts`), which any definition can use; this layer adds what
 * is Listbox's: sections, options counted apart from label rows, and Page
 * Up and Page Down by geometry.
 *
 * Rows are options and the label rows of sections, in list order. A
 * section's label row starts its group box; the group's options sit inside
 * it, positioned from its start (Groups).
 *
 * Without a `virtualizer` every option is rendered and nothing here writes
 * a style or an attribute.
 */

import type { ListCollection } from '../../collections';
import { createVirtualizer } from '../../dom';
import type { VirtualStyle, Virtualizer } from '../../dom';
import type { EventsSchema, PropsSchema, SetupContext } from '../../runtime';
import { event, prop } from '../../runtime';

type Context = Pick<
  SetupContext<string, PropsSchema, EventsSchema>,
  | 'state'
  | 'memo'
  | 'watch'
  | 'effect'
  | 'element'
  | 'batch'
  | 'afterFlush'
  | 'env'
  | 'itemEffect'
  | 'itemElement'
  | 'invalidateItems'
  | 'watchItems'
>;

export type ItemSize = number | ((key: string) => number);

/**
 * The virtualization props (Props), on Listbox and on Select and Combobox,
 * which forward them to their list.
 */
export const virtualProps = {
  virtualizer: prop<Virtualizer | undefined>(undefined, { attribute: false }),
  itemSize: prop<ItemSize | undefined>(undefined, { type: 'number' }),
  shouldMeasureItems: prop(false),
  overscan: prop(10),
  initialItemCount: prop(20),
};

/** `renderedKeysChange`'s detail: the rendered set (Events). */
export interface RenderedKeys {
  readonly keys: readonly string[];
  readonly sections: readonly string[];
}

/** The rendered set changed (Events), on Listbox, Select and Combobox. */
export const renderedKeysChange = event<RenderedKeys>();

export interface VirtualListOptions {
  readonly collection: () => ListCollection<unknown>;
  readonly virtualizer: () => Virtualizer | undefined;
  readonly itemSize: () => ItemSize | undefined;
  readonly shouldMeasureItems: () => boolean;
  readonly overscan: () => number;
  readonly initialItemCount: () => number;
  readonly isVertical: () => boolean;
  /** The options that stay rendered wherever the view is (pins). */
  readonly pins: () => readonly (string | null)[];
}

export type LayoutStyle = VirtualStyle;

interface Row {
  readonly key: string;
  /** The section the row belongs to, or `null` outside one. */
  readonly section: string | null;
  /** A section's label row, which starts its group box. */
  readonly isLabel: boolean;
}

interface Rows {
  readonly list: readonly Row[];
  readonly keys: readonly string[];
  /** An option's row, or a section's label row. */
  readonly indexOf: ReadonlyMap<string, number>;
  /** A section's last row's key. */
  readonly lastOf: ReadonlyMap<string, string>;
}

const NONE: readonly string[] = [];

const isSame = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((key, index) => key === b[index]);

/**
 * `name` is the component's, for warnings, and `item` its item part:
 * CommandList's commands are laid out as Listbox's options are.
 */
export function createVirtualList(
  ctx: Context,
  options: VirtualListOptions,
  name = 'listbox',
  item = 'option',
) {
  const { collection } = options;

  const rows = ctx.memo(
    () => [collection()] as const,
    (list): Rows => {
      const result: Row[] = [];
      const indexOf = new Map<string, number>();
      const lastOf = new Map<string, string>();
      let section: string | null = null;
      for (const option of list.options) {
        if (option.section !== null && option.section !== section) {
          indexOf.set(option.section, result.length);
          result.push({
            key: option.section,
            section: option.section,
            isLabel: true,
          });
        }
        section = option.section;
        indexOf.set(option.key, result.length);
        if (section !== null) lastOf.set(section, option.key);
        result.push({ key: option.key, section, isLabel: false });
      }
      return {
        list: result,
        keys: result.map((row) => row.key),
        indexOf,
        lastOf,
      };
    },
  );

  const virtual = createVirtualizer(ctx, {
    name,
    virtualizer: options.virtualizer,
    scroller: 'scroller',
    items: [item, 'groupLabel'],
    keys: () => rows().keys,
    itemSize: options.itemSize,
    shouldMeasureItems: options.shouldMeasureItems,
    overscan: options.overscan,
    isHorizontal: () => !options.isVertical(),
    keep: options.pins,
    initialItemCount: options.initialItemCount,
  });
  const { isOn } = virtual;

  // The pins as one string, so a memo compares them by value.
  const pinned = () =>
    JSON.stringify(options.pins().filter((key) => key !== null));

  // Options only: label rows render with their group (Groups), and before
  // the scroller has a size the first `initialItemCount` options do.
  let lastKeys: readonly string[] = NONE;
  const renderedKeys = ctx.memo(
    () =>
      [
        collection(),
        isOn(),
        virtual.range(),
        pinned(),
        options.initialItemCount(),
      ] as const,
    (list, isVirtualized, range, pins, initialCount): readonly string[] => {
      if (!isVirtualized) return (lastKeys = list.keys);
      const current = rows();
      const indexes = new Set<number>();
      if (range) {
        for (let at = range.start; at <= range.end; at++) {
          const row = current.list[at];
          if (row && !row.isLabel) indexes.add(list.get(row.key)!.index);
        }
      } else {
        const count = Math.min(initialCount, list.options.length);
        for (let index = 0; index < count; index++) indexes.add(index);
      }
      for (const key of JSON.parse(pins) as string[]) {
        const option = list.get(key);
        if (option) indexes.add(option.index);
      }
      const next = Array.from(indexes)
        .sort((a, b) => a - b)
        .map((index) => list.options[index]!.key);
      if (!isSame(next, lastKeys)) lastKeys = next;
      return lastKeys;
    },
  );

  let lastSections: readonly string[] = NONE;
  const renderedSections = ctx.memo(
    () => [collection(), renderedKeys()] as const,
    (list, keys): readonly string[] => {
      const next = isOn()
        ? Array.from(
            new Set(
              keys
                .map((key) => list.get(key)?.section ?? null)
                .filter((section): section is string => section !== null),
            ),
          )
        : list.sections.map((section) => section.key);
      if (!isSame(next, lastSections)) lastSections = next;
      return lastSections;
    },
  );

  // A row that moved is written again, and so is a group whose label row
  // is out of view.
  ctx.watchItems(virtual.layoutVersion, () =>
    isOn() ? [...renderedKeys(), ...renderedSections()] : [],
  );

  return {
    isOn,
    renderedKeys,
    renderedSections,
    /** Its 1-based position among every option, while virtualized. */
    position(key: string): number | undefined {
      const option = isOn() ? collection().get(key) : undefined;
      return option ? option.index + 1 : undefined;
    },
    setSize: (): number | undefined =>
      isOn() ? collection().options.length : undefined,
    listStyle: virtual.listStyle,
    scrollerStyle: virtual.scrollerStyle,
    optionStyle(key: string): LayoutStyle | undefined {
      const index = rows().indexOf.get(key);
      if (index === undefined) return undefined;
      const row = rows().list[index]!;
      return virtual.itemStyle(key, row.section ?? undefined);
    },
    groupStyle(key: string): LayoutStyle | undefined {
      const last = rows().lastOf.get(key);
      return last === undefined ? undefined : virtual.spanStyle(key, last);
    },
    /**
     * Scrolls an option into view by its position (Focus), to the nearest
     * edge; once the view has a size, when it has none yet.
     */
    scrollTo(key: string): void {
      virtual.scrollTo(key);
    },
    /**
     * Page Up and Page Down by geometry (Keyboard): the farthest option
     * within one view's length of `key`; `undefined` without a view.
     * `next` is the option one step on, by default the next enabled one.
     */
    pageFrom(
      key: string,
      step: 1 | -1,
      next = (at: string): string | null =>
        step > 0 ? collection().next(at) : collection().previous(at),
    ): string | null | undefined {
      const page = virtual.viewSize();
      if (page === 0 || !rows().indexOf.has(key)) return undefined;
      let target: string | null = null;
      for (let at = next(key); at !== null; at = next(at)) {
        const distance =
          step > 0
            ? virtual.endOf(at) - virtual.endOf(key)
            : virtual.startOf(key) - virtual.startOf(at);
        if (target !== null && distance > page) break;
        target = at;
      }
      return target ?? key;
    },
  };
}

export type VirtualList = ReturnType<typeof createVirtualList>;
