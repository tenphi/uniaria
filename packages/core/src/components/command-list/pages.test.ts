/** The tree of a command list's pages: keys that repeat, and ways back. */

import { describe, expect, it } from 'vitest';

import { createPages } from './pages';

interface Item {
  key: string;
  items?: Item[];
  pageItems?: Item[];
}

function pagesOf(items: readonly Item[], page: string | null = null) {
  return createPages(
    { memo: (deps, compute) => () => compute(...deps()) },
    {
      items: () => items,
      getKey: () => undefined,
      getChildren: () => undefined,
      getPageItems: () => (item: never) => (item as Item).pageItems,
    },
    () => page,
  );
}

const keys = (items: readonly unknown[]) =>
  items.map((item) => (item as Item).key);

describe('createPages', () => {
  it('finds pages in groups and in pages, and the way back from each', () => {
    const items: Item[] = [
      { key: 'a', pageItems: [{ key: 'b', pageItems: [{ key: 'c' }] }] },
      { key: 'group', items: [{ key: 'd', pageItems: [] }] },
    ];
    const pages = pagesOf(items, 'b');
    expect(pages.path('b')).toEqual([null, 'a', 'b']);
    expect(pages.path('d')).toEqual([null, 'd']);
    expect(pages.parent(null)).toBe(undefined);
    expect(keys(pages.items())).toEqual(['c']);
    expect(keys(pages.allItems())).toEqual(['a', 'group', 'b', 'c']);
    expect(pages.isElsewhere('c')).toBe(false);
    expect(pages.isElsewhere('group')).toBe(true);
    expect(pages.isElsewhere('unknown')).toBe(false);
  });

  it('gives a key to its first command, and ends a page that holds itself', () => {
    const loop: Item = { key: 'loop', pageItems: [] };
    loop.pageItems!.push(loop, { key: 'inside' });
    const pages = pagesOf(
      [loop, { key: 'twice' }, { key: 'twice', pageItems: [{ key: 'lost' }] }],
      'twice',
    );
    expect(pages.has('twice')).toBe(false);
    // Its page is none, so the first one shows.
    expect(pages.open()).toBe(null);
    expect(pages.path('loop')).toEqual([null, 'loop']);
    expect(pages.isElsewhere('inside')).toBe(true);
  });

  it('keeps the items as they are without a page', () => {
    const items = [{ key: 'a' }];
    expect(pagesOf(items).allItems()).toBe(items);
  });
});
