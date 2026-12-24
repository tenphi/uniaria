/**
 * A command list's pages (CommandPalette spec, Pages): a command with
 * `pageItems` opens a page in place of the list, and pages nest. It reads
 * them from `items` and keeps nothing: which page is open is the
 * component's `page`, and the way back is in the tree.
 *
 * Keys are unique over every page. The first command with a key has it, so
 * a page is known by its command's key alone, and a page that holds itself
 * ends there.
 */

import { defaultAccessors } from '../../collections';
import type { EventsSchema, PropsSchema, SetupContext } from '../../runtime';

/** One page: the first one has the key `null`. */
interface Page {
  readonly items: readonly unknown[];
  /** The page its command is on, or `undefined` for the first page. */
  readonly parent: string | null | undefined;
}

interface Tree {
  /** By the command that opens it; `null` is the first page. */
  readonly pages: ReadonlyMap<string | null, Page>;
  /** The page each command and group is on. */
  readonly places: ReadonlyMap<string, string | null>;
  /** The items of every page, the first page's first. */
  readonly items: readonly unknown[];
}

interface PagesProps {
  items(): readonly unknown[];
  getKey(): ((item: never) => string) | undefined;
  getChildren(): ((item: never) => readonly unknown[] | undefined) | undefined;
  getPageItems(): (item: never) => readonly unknown[] | undefined;
}

type ItemReader<T> = (item: unknown) => T;

export function createPages(
  ctx: Pick<SetupContext<string, PropsSchema, EventsSchema>, 'memo'>,
  props: PagesProps,
  page: () => string | null,
) {
  const tree = ctx.memo(
    () => [props.items()] as const,
    (first): Tree => {
      const getKey = (props.getKey() ??
        defaultAccessors.getKey) as ItemReader<string>;
      const getChildren = (props.getChildren() ??
        defaultAccessors.getChildren) as ItemReader<
        readonly unknown[] | undefined
      >;
      const getPageItems = props.getPageItems() as ItemReader<
        readonly unknown[] | undefined
      >;
      const pages = new Map<string | null, Page>([
        [null, { items: first, parent: undefined }],
      ]);
      const places = new Map<string, string | null>();
      // The map grows as commands with a page are found, and its loop goes
      // on to them.
      for (const [at, { items }] of pages) {
        const add = (item: unknown) => {
          const key = getKey(item);
          if (places.has(key)) return;
          places.set(key, at);
          const children = getChildren(item);
          if (children) {
            children.forEach(add);
            return;
          }
          const pageItems = getPageItems(item);
          if (pageItems) pages.set(key, { items: pageItems, parent: at });
        };
        items.forEach(add);
      }
      return {
        pages,
        places,
        items:
          pages.size === 1
            ? first
            : [...pages.values()].flatMap(({ items }) => items),
      };
    },
  );

  const has = (key: string | null) => tree().pages.has(key);
  /** The open page: one whose command left shows the first page. */
  const open = (): string | null => (has(page()) ? page() : null);
  /** The page that holds a page's command; `undefined` for the first one. */
  const parent = (key: string | null) => tree().pages.get(key)?.parent;
  /** The pages from the first one to this one, both included. */
  const path = (key: string | null): (string | null)[] => {
    const result = [key];
    let above = parent(key);
    while (above !== undefined) {
      result.unshift(above);
      above = parent(above);
    }
    return result;
  };

  return {
    has,
    open,
    parent,
    path,
    /** The items of the open page. */
    items: () => tree().pages.get(open())!.items,
    /** The items of every page. */
    allItems: () => tree().items,
    /** Whether a command or a group is on a page that isn't open. */
    isElsewhere: (key: string) =>
      (tree().places.get(key) ?? null) !== open() && tree().places.has(key),
  };
}
