/**
 * Tree's example data, the markup of its rows, and helpers that read them.
 * Templates here are the consumer's markup; `part` names a UniAria part.
 * Every row is a direct child of the root, depth first, as the spec's
 * Rendering rows says.
 */

import { h, partName, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';

import type { TreeItem } from './types';

export const COMPONENT = 'tree';

/**
 * "Files": three roots, two of them branches, and a branch two levels
 * down. Depth first: docs, guide, api, src, index, lib, util, readme.
 */
export const FILES: readonly TreeItem[] = [
  {
    key: 'docs',
    textValue: 'Docs',
    items: [
      { key: 'guide', textValue: 'Guide' },
      { key: 'api', textValue: 'API' },
    ],
  },
  {
    key: 'src',
    textValue: 'Src',
    items: [
      { key: 'index', textValue: 'Index' },
      {
        key: 'lib',
        textValue: 'Lib',
        items: [{ key: 'util', textValue: 'Util' }],
      },
    ],
  },
  { key: 'readme', textValue: 'Readme' },
];

/** Every key of `FILES`, depth first. */
export const FILE_KEYS = [
  'docs',
  'guide',
  'api',
  'src',
  'index',
  'lib',
  'util',
  'readme',
];

/**
 * "Filters": two branches of leaves, one leaf disabled, for checkboxes
 * (spec, Checkboxes).
 */
export const FILTERS: readonly TreeItem[] = [
  {
    key: 'fruit',
    textValue: 'Fruit',
    items: [
      { key: 'apple', textValue: 'Apple' },
      { key: 'banana', textValue: 'Banana' },
      { key: 'cherry', textValue: 'Cherry', isDisabled: true },
    ],
  },
  {
    key: 'vegetables',
    textValue: 'Vegetables',
    items: [
      { key: 'carrot', textValue: 'Carrot' },
      { key: 'leek', textValue: 'Leek' },
    ],
  },
];

/** "Pages": a navigation tree of links, one a branch (spec, Links). */
export const PAGES: readonly TreeItem[] = [
  { key: 'home', textValue: 'Home', href: '#home' },
  {
    key: 'guides',
    textValue: 'Guides',
    href: '#guides',
    items: [{ key: 'start', textValue: 'Start', href: '#start' }],
  },
  { key: 'about', textValue: 'About' },
];

export interface TreeMarkupOptions {
  readonly items?: readonly TreeItem[];
  /** The text of the element that names the tree (`labelledBy: 'tree-name'`). */
  readonly name?: string;
  /** Renders an `itemCheckbox` part on every row that has a checkbox. */
  readonly hasCheckboxes?: boolean;
  /** Keys whose rows render their text in an `itemLabel` part. */
  readonly labelled?: readonly string[];
  /** `itemDescription` parts, by key. */
  readonly descriptions?: Readonly<Record<string, string>>;
  /** `itemExtras` parts, by key. */
  readonly extras?: Readonly<Record<string, string>>;
  /** Keys whose extras the consumer hides (`aria-hidden="true"`). */
  readonly hiddenExtras?: readonly string[];
  /** The root's reading direction. */
  readonly dir?: 'rtl';
}

const isBranch = (item: TreeItem) => item.items !== undefined;

/** The rows of `items`, depth first, each a direct child of the root. */
export function rowMarkup(
  items: readonly TreeItem[],
  options: TreeMarkupOptions = {},
): TemplateNode[] {
  const {
    hasCheckboxes = false,
    labelled = [],
    descriptions = {},
    extras = {},
    hiddenExtras = [],
  } = options;
  const rows: TemplateNode[] = [];
  const add = (item: TreeItem) => {
    const key = item.key;
    const text = item.textValue ?? key;
    const children: TemplateNode[] = [];
    if (isBranch(item)) {
      children.push(
        h('span', { part: 'itemToggle', 'data-key': key, class: 'tc-toggle' }),
      );
    }
    if (hasCheckboxes && item.isCheckable !== false) {
      children.push(
        h('span', { part: 'itemCheckbox', 'data-key': key, class: 'tc-check' }),
      );
    }
    children.push(
      labelled.includes(key)
        ? h('span', { part: 'itemLabel', 'data-key': key }, text)
        : text,
    );
    const description = descriptions[key];
    if (description !== undefined) {
      children.push(
        h('span', { part: 'itemDescription', 'data-key': key }, description),
      );
    }
    const extra = extras[key];
    if (extra !== undefined) {
      children.push(
        h(
          'span',
          {
            part: 'itemExtras',
            'data-key': key,
            ...(hiddenExtras.includes(key) ? { 'aria-hidden': 'true' } : {}),
          },
          extra,
        ),
      );
    }
    rows.push(
      h(
        item.href === undefined ? 'div' : 'a',
        { part: 'item', 'data-key': key, class: 'tc-row' },
        ...children,
      ),
    );
    for (const child of item.items ?? []) add(child);
  };
  for (const item of items) add(item);
  return rows;
}

/** Rows 24px tall, and a toggle and a checkbox a pointer can press. */
export const TREE_STYLE = h(
  'style',
  null,
  `.tc-row { display: block; height: 24px; margin: 0; padding: 0; font: 14px/24px sans-serif }
   .tc-row[hidden] { display: none }
   .tc-toggle, .tc-check { display: inline-block; width: 16px; height: 16px; vertical-align: middle }
   .tc-tree { margin: 0; padding: 0 }`,
);

/**
 * A tree named by an element outside it (`labelledBy: 'tree-name'`),
 * between two text fields (WebKit's Tab skips buttons and links), with its
 * empty part after it.
 */
export function treeMarkup(options: TreeMarkupOptions = {}): TemplateNode[] {
  const { items = FILES, name = 'Files', dir } = options;
  return [
    TREE_STYLE,
    h('input', { id: 'before', 'aria-label': 'Before' }),
    h('span', { id: 'tree-name' }, name),
    h(
      'div',
      { part: 'root', class: 'tc-tree', ...(dir ? { dir } : {}) },
      ...rowMarkup(items, options),
    ),
    h('p', { part: 'empty' }, 'No files'),
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
}

export const NAMED = { labelledBy: 'tree-name' } as const;

type AnyMounted = Mounted<unknown, unknown>;

/** The element of an item part for a key. */
export function itemPart(
  mounted: Pick<AnyMounted, 'container'>,
  part: string,
  key: string,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

/** The row for a key. */
export const row = (mounted: Pick<AnyMounted, 'container'>, key: string) =>
  itemPart(mounted, 'item', key);

/** The key of the row with focus, or `null`. */
export function focusedRow(
  mounted: Pick<AnyMounted, 'container'>,
): string | null {
  const active = mounted.container.ownerDocument.activeElement as HTMLElement;
  return active && partName(active, COMPONENT) === 'item'
    ? (active.dataset.key ?? null)
    : null;
}

/** The keys of the rows on screen (not `hidden`), in document order. */
export function shownRows(mounted: Pick<AnyMounted, 'parts'>): string[] {
  return mounted
    .parts('item')
    .filter((element) => !element.hidden)
    .map((element) => element.dataset.key!);
}

/** The keys of the rows with `attribute="value"`, in document order. */
export function rowsWith(
  mounted: Pick<AnyMounted, 'parts'>,
  attribute: string,
  value: string,
): string[] {
  return mounted
    .parts('item')
    .filter((element) => element.getAttribute(attribute) === value)
    .map((element) => element.dataset.key!);
}

/** Each row's `tabindex`, by key. */
export function tabIndexes(
  mounted: Pick<AnyMounted, 'parts'>,
): Record<string, string | null> {
  return Object.fromEntries(
    mounted
      .parts('item')
      .map((element) => [
        element.dataset.key!,
        element.getAttribute('tabindex'),
      ]),
  );
}
