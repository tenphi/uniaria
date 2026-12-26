/**
 * What MenuList's and Menu's suites share: the spec's example items, the
 * markup of their items and groups, and helpers that read them. Templates
 * here are the consumer's markup; `part` names a UniAria part.
 */

import { h, partName, partSelector } from '@uniaria/testing';
import type { KeyboardInput, Mounted, TemplateNode } from '@uniaria/testing';

import type { MenuItem } from './types';

/** "Actions": five action items, the last one disabled (spec, Expected spoken output). */
export const ACTIONS: readonly MenuItem[] = [
  { key: 'rename', textValue: 'Rename' },
  { key: 'duplicate', textValue: 'Duplicate' },
  { key: 'move', textValue: 'Move' },
  { key: 'archive', textValue: 'Archive' },
  { key: 'delete', textValue: 'Delete', isDisabled: true },
];

/** Every key of `ACTIONS`, in order. */
export const ACTION_KEYS = ACTIONS.map((item) => item.key);

/**
 * "View": a radio group "Sort by" and a checkbox group "Show" in one menu,
 * apart by a separator (spec, Selection).
 */
export const VIEW: readonly MenuItem[] = [
  {
    key: 'sort',
    textValue: 'Sort by',
    selectionMode: 'single',
    items: [
      { key: 'name', textValue: 'Name' },
      { key: 'date', textValue: 'Date' },
    ],
  },
  {
    key: 'show',
    textValue: 'Show',
    selectionMode: 'multiple',
    items: [
      { key: 'hidden', textValue: 'Show hidden files' },
      { key: 'extensions', textValue: 'Show extensions' },
    ],
  },
];

/** "Go to": two links and an action item (spec, Links). */
export const LINKS: readonly MenuItem[] = [
  { key: 'docs', textValue: 'Docs', href: '#docs' },
  { key: 'blog', textValue: 'Blog', href: '#blog' },
  { key: 'help', textValue: 'Help' },
];

export interface ItemMarkupOptions {
  /**
   * Keys whose items render their label, a description and, where the item
   * has one, its shortcut as parts of their own.
   */
  readonly detailed?: readonly string[];
  /** Descriptions of detailed items, by key. */
  readonly descriptions?: Readonly<Record<string, string>>;
  /** Shortcut text shown on detailed items, by key, as the consumer formats it. */
  readonly shortcuts?: Readonly<Record<string, string>>;
}

/**
 * The markup of `items`: an `<a>` for a link and a `div` otherwise, a
 * `div` group with its label first, and a separator between groups, which
 * is the consumer's own markup.
 */
export function itemMarkup(
  items: readonly MenuItem[],
  options: ItemMarkupOptions = {},
): TemplateNode[] {
  const { detailed = [], descriptions = {}, shortcuts = {} } = options;
  const render = (item: MenuItem): TemplateNode => {
    const tag = item.href === undefined ? 'div' : 'a';
    const text = item.textValue ?? item.key;
    if (!detailed.includes(item.key)) {
      return h(
        tag,
        { part: 'item', 'data-key': item.key, class: 'mc-item' },
        text,
      );
    }
    const description = descriptions[item.key];
    const shortcut = shortcuts[item.key];
    return h(
      tag,
      { part: 'item', 'data-key': item.key, class: 'mc-item' },
      h('span', { part: 'itemLabel', 'data-key': item.key }, text),
      ...(description === undefined
        ? []
        : [
            h(
              'span',
              { part: 'itemDescription', 'data-key': item.key },
              description,
            ),
          ]),
      ...(shortcut === undefined
        ? []
        : [h('kbd', { part: 'itemShortcut', 'data-key': item.key }, shortcut)]),
    );
  };
  const nodes: TemplateNode[] = [];
  items.forEach((item, index) => {
    if (!item.items) {
      nodes.push(render(item));
      return;
    }
    if (index > 0) nodes.push(h('div', { role: 'separator' }));
    nodes.push(
      h(
        'div',
        { part: 'group', 'data-key': item.key },
        h(
          'span',
          { part: 'groupLabel', 'data-key': item.key },
          item.textValue ?? item.key,
        ),
        ...item.items.map(render),
      ),
    );
  });
  return nodes;
}

/** Item rows 24px tall, so nothing a scenario presses is covered. */
export const ITEM_STYLE = h(
  'style',
  null,
  `.mc-item { display: block; height: 24px; margin: 0; padding: 0; font: 14px/24px sans-serif }
   .mc-list { margin: 0; padding: 0 }`,
);

type AnyMounted = Mounted<unknown, unknown>;

/** The element of an item part for a key. */
export function itemPart(
  mounted: Pick<AnyMounted, 'container'>,
  component: string,
  part: string,
  key: string,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector(component, part)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${part} "${key}".`);
  return element;
}

/** The key of the item with focus, or `null`. */
export function focusedItem(
  mounted: Pick<AnyMounted, 'container'>,
  component: string,
): string | null {
  const active = mounted.container.ownerDocument.activeElement as HTMLElement;
  return active && partName(active, component) === 'item'
    ? (active.dataset.key ?? null)
    : null;
}

export function byId(
  mounted: Pick<AnyMounted, 'container'>,
  id: string,
): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#${id}`)!;
}

export function activeElement(
  mounted: Pick<AnyMounted, 'container'>,
): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

/** The details of each recorded `name` event, in order. */
export function details(
  mounted: Pick<AnyMounted, 'events'>,
  name: string,
): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

/** The keys whose items read `aria-checked="true"`, in document order. */
export function checkedKeys(
  mounted: Pick<AnyMounted, 'parts'>,
): (string | undefined)[] {
  return mounted
    .parts('item')
    .filter((element) => element.getAttribute('aria-checked') === 'true')
    .map((element) => element.dataset.key);
}

/** Each item's `tabindex`, by key. */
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

/** The ids an `aria-labelledby` or `aria-describedby` names, as text. */
export function referencedText(element: Element, attribute: string): string {
  const ids = (element.getAttribute(attribute) ?? '').split(/\s+/);
  const doc = element.ownerDocument;
  return ids
    .filter(Boolean)
    .map((id) => doc.getElementById(id)?.textContent?.trim() ?? `#${id}?`)
    .join(' | ');
}

/** Presses `key` with modifiers held, released in reverse. */
export async function chord(
  keyboard: KeyboardInput,
  modifiers: readonly string[],
  key: string,
): Promise<void> {
  for (const modifier of modifiers) await keyboard.down(modifier);
  await keyboard.press(key);
  for (const modifier of [...modifiers].reverse()) await keyboard.up(modifier);
}

/**
 * Types into a text field, key by key, so an owner can answer each. For a
 * typeahead there is `keyboard.type()`.
 */
export async function typeText(
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  for (const character of text) {
    await keyboard.press(character === ' ' ? 'Space' : character);
  }
}

/**
 * Records whether each keydown was prevented once the page has seen it,
 * until `stop()`.
 */
export function watchKeys(mounted: Pick<AnyMounted, 'container'>): {
  readonly prevented: Record<string, boolean>;
  stop(): void;
} {
  const prevented: Record<string, boolean> = {};
  const view = mounted.container.ownerDocument.defaultView!;
  const onKeyDown = (event: KeyboardEvent) => {
    prevented[event.key] = event.defaultPrevented;
  };
  view.addEventListener('keydown', onKeyDown);
  return {
    prevented,
    stop: () => view.removeEventListener('keydown', onKeyDown),
  };
}

/** A click that reached a link, with the modifiers it carried. */
export interface LinkClick {
  readonly key: string | undefined;
  readonly href: string | null;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly wasPrevented: boolean;
}

/**
 * Records every click that reaches a link, after the page's own listeners,
 * and stops the browser from following it, so the test page stays.
 */
export function watchLinkClicks(mounted: Pick<AnyMounted, 'container'>): {
  readonly clicks: LinkClick[];
  stop(): void;
} {
  const clicks: LinkClick[] = [];
  const view = mounted.container.ownerDocument.defaultView!;
  const onClick = (event: MouseEvent) => {
    const link = (event.target as Element | null)?.closest?.('a');
    if (!link) return;
    clicks.push({
      key: link.dataset.key,
      href: link.getAttribute('href'),
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      wasPrevented: event.defaultPrevented,
    });
    event.preventDefault();
  };
  view.addEventListener('click', onClick);
  return { clicks, stop: () => view.removeEventListener('click', onClick) };
}

export const pause = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** A Promise and the functions that settle it, for an action that waits. */
export interface Deferred {
  readonly promise: Promise<void>;
  resolve(): void;
  reject(reason: unknown): void;
}

export function deferred(): Deferred {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

/**
 * The attributes that say an item is pending (Menu spec, Pending actions),
 * to compare with `PENDING_ITEM` and `IDLE_ITEM`.
 */
export function pendingAttributes(element: HTMLElement): {
  readonly ariaDisabled: string | null;
  readonly ariaBusy: string | null;
  readonly hasDataPending: boolean;
} {
  return {
    ariaDisabled: element.getAttribute('aria-disabled'),
    ariaBusy: element.getAttribute('aria-busy'),
    hasDataPending: element.hasAttribute('data-pending'),
  };
}

export const PENDING_ITEM = {
  ariaDisabled: 'true',
  ariaBusy: 'true',
  hasDataPending: true,
} as const;

export const IDLE_ITEM = {
  ariaDisabled: null,
  ariaBusy: null,
  hasDataPending: false,
} as const;

/** The live-region phrases heard so far that carry `text`. */
export async function heardOf(
  heard: () => Promise<string[]>,
  text: string,
): Promise<string[]> {
  return (await heard()).filter((phrase) => phrase.includes(text));
}
