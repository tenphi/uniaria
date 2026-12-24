/**
 * What CommandList's suites share: the spec's example commands, their
 * markup, and helpers that read the field, the highlight and what a screen
 * reader is told of it.
 */

import { h, partSelector } from '@uniaria/testing';
import type { KeyboardInput, Mounted, TemplateNode } from '@uniaria/testing';

import { itemMarkup, typeText } from '../menu/fixtures';
import type { ItemMarkupOptions } from '../menu/fixtures';
import type { CommandItem, CommandListProps, CommandListState } from './types';

export type MountedList = Mounted<CommandListProps, CommandListState>;

/** The roadmap phase of the spec's first build step. */
export const PHASE = { phase: 48 } as const;

export const EVENTS = ['action', 'inputChange', 'focusChange'];

/** The spec's six commands (Expected spoken output), the fifth disabled. */
export const COMMANDS: readonly CommandItem[] = [
  { key: 'new-file', textValue: 'New file' },
  { key: 'new-folder', textValue: 'New folder' },
  { key: 'rename', textValue: 'Rename' },
  { key: 'billing', textValue: 'Billing' },
  { key: 'print', textValue: 'Print', isDisabled: true },
  { key: 'theme', textValue: 'Change theme' },
];

/** Every key of `COMMANDS`, in order. */
export const KEYS = COMMANDS.map((item) => item.key);

/** Two links and an action. */
export const LINKS: readonly CommandItem[] = [
  { key: 'docs', textValue: 'Docs', href: '#docs' },
  { key: 'blog', textValue: 'Blog', href: '#blog' },
  { key: 'help', textValue: 'Help' },
];

export const GROUPED: readonly CommandItem[] = [
  {
    key: 'file',
    textValue: 'File',
    items: [
      { key: 'open', textValue: 'Open' },
      { key: 'save', textValue: 'Save' },
    ],
  },
  {
    key: 'view',
    textValue: 'View',
    items: [
      { key: 'zoom', textValue: 'Zoom in' },
      { key: 'split', textValue: 'Split' },
    ],
  },
];

/** The roadmap phase of the third build step, pages. */
export const PAGES_PHASE = { phase: 50 } as const;

/**
 * Commands with pages: "Change theme" has two commands and a page of its
 * own, and "Move to" has its commands in a group.
 */
export const PAGED: readonly CommandItem[] = [
  { key: 'new-file', textValue: 'New file' },
  {
    key: 'theme',
    textValue: 'Change theme',
    pageItems: [
      { key: 'light', textValue: 'Light' },
      { key: 'dark', textValue: 'Dark' },
      {
        key: 'contrast',
        textValue: 'Contrast',
        pageItems: [
          { key: 'high', textValue: 'High' },
          { key: 'normal', textValue: 'Normal' },
        ],
      },
    ],
  },
  {
    key: 'move',
    textValue: 'Move to',
    pageItems: [
      {
        key: 'folders',
        textValue: 'Folders',
        items: [
          { key: 'inbox', textValue: 'Inbox' },
          { key: 'archive', textValue: 'Archive' },
        ],
      },
    ],
  },
  { key: 'billing', textValue: 'Billing' },
];

/**
 * The markup of every page: the first page's commands, then one `page` part
 * for each other, or with `isFlat` their commands alone.
 */
export function pageRows(
  items: readonly CommandItem[],
  { isFlat = false }: { isFlat?: boolean } = {},
): TemplateNode[] {
  const rest = items
    .flatMap((each) => each.items ?? [each])
    .flatMap(({ key, pageItems }) => {
      if (!pageItems) return [];
      const [own, below] = [itemMarkup(pageItems), pagesOf(pageItems)];
      return [
        ...(isFlat
          ? own
          : [h('div', { part: 'page', 'data-key': key }, ...own)]),
        ...below,
      ];
    });
  function pagesOf(nested: readonly CommandItem[]): TemplateNode[] {
    return pageRows(nested, { isFlat }).slice(itemMarkup(nested).length);
  }
  return [...itemMarkup(items), ...rest];
}

/** Twenty commands, of which four fit a scrolling list at once. */
export const MANY: readonly CommandItem[] = Array.from(
  { length: 20 },
  (_, index) => ({ key: `item-${index}`, textValue: `Item ${index}` }),
);

/**
 * Fixed places, so nothing a scenario presses is covered: the list at
 * (150, 30), 160px wide, with rows 24px tall. `#before` sits above it,
 * `#after` and `#other` below, and `#beside` to the right of its fourth
 * row, so a mouse leaves that one without crossing another.
 */
export const LAYOUT = h(
  'style',
  null,
  `.cl-before { position: fixed; left: 0; top: 0; width: 100px }
   .cl-root { position: fixed; left: 150px; top: 30px; width: 160px; margin: 0 }
   .cl-label { display: block; height: 20px }
   .cl-input { display: block; width: 160px; height: 30px; margin: 0; padding: 0 4px; box-sizing: border-box }
   .cl-root p { margin: 0 }
   .cl-scroll { max-height: 96px; overflow: auto }
   .mc-item { display: block; height: 24px; margin: 0; padding: 0; font: 14px/24px sans-serif; overflow: hidden }
   .cl-root [hidden] { display: none }
   .cl-back { position: fixed; left: 340px; top: 50px; width: 60px; height: 30px }
   .cl-beside { position: fixed; left: 340px; top: 152px; width: 40px; height: 24px }
   .cl-after { position: fixed; left: 0; top: 400px; width: 100px }
   .cl-other { position: fixed; left: 0; top: 440px }`,
);

export interface ListOptions extends ItemMarkupOptions {
  readonly items?: readonly CommandItem[];
  /** The list's children, instead of the markup of `items`. */
  readonly rows?: readonly TemplateNode[];
  /** Render the root around the parts; it is optional. */
  readonly hasRoot?: boolean;
  readonly hasLabel?: boolean;
  /** Put the field in the optional wrapper, after a prefix, `#prefix`. */
  readonly hasWrapper?: boolean;
  /** Render the back button before the field. */
  readonly hasBack?: boolean;
  /** Put the list in the scroller part, 96px tall. */
  readonly hasScroller?: boolean;
  /** Put the list in a form with a submit button. */
  readonly inForm?: boolean;
}

/**
 * A command list "Search commands" with its empty part, between two text
 * fields. The field is a search field, as the spec says to use.
 */
export function list({
  items = COMMANDS,
  rows,
  hasRoot = true,
  hasLabel = true,
  hasWrapper = false,
  hasBack = false,
  hasScroller = false,
  inForm = false,
  ...markup
}: ListOptions = {}): TemplateNode[] {
  const field = h('input', {
    part: 'input',
    class: 'cl-input',
    type: 'search',
  });
  const commands = h(
    'div',
    { part: 'list' },
    ...(rows ?? itemMarkup(items, markup)),
  );
  const parts: TemplateNode[] = [
    ...(hasLabel
      ? [h('label', { part: 'label', class: 'cl-label' }, 'Search commands')]
      : []),
    ...(hasBack
      ? [h('button', { part: 'back', class: 'cl-back' }, 'Back')]
      : []),
    hasWrapper
      ? h(
          'div',
          { part: 'wrapper' },
          h('span', { id: 'prefix', class: 'cl-label' }, 'Find'),
          field,
        )
      : field,
    hasScroller
      ? h('div', { part: 'scroller', class: 'cl-scroll' }, commands)
      : commands,
    h('p', { part: 'empty' }, 'No commands match'),
  ];
  const rooted = hasRoot
    ? [h('div', { part: 'root', class: 'cl-root' }, ...parts)]
    : parts;
  return [
    LAYOUT,
    h('input', { id: 'before', class: 'cl-before', 'aria-label': 'Before' }),
    ...(inForm
      ? [
          h(
            'form',
            { id: 'form' },
            ...rooted,
            h('button', { type: 'submit' }, 'Send'),
          ),
        ]
      : rooted),
    h('input', { id: 'after', class: 'cl-after', 'aria-label': 'After' }),
    h('button', { id: 'other', class: 'cl-other' }, 'Other'),
    h('div', { id: 'beside', class: 'cl-beside' }),
  ];
}

export const input = (mounted: MountedList) =>
  mounted.part('input') as HTMLInputElement;

/** The element of an item part for a key. */
export function part(
  mounted: MountedList,
  name: string,
  key: string,
): HTMLElement {
  const element = mounted.container.querySelector<HTMLElement>(
    `${partSelector('command-list', name)}[data-key="${key}"]`,
  );
  if (!element) throw new Error(`No ${name} "${key}".`);
  return element;
}

export const item = (mounted: MountedList, key: string) =>
  part(mounted, 'item', key);

/** The keys of the commands that show, in document order. */
export const shownKeys = (mounted: MountedList) =>
  mounted
    .parts('item')
    .filter((element) => !element.hidden)
    .map((element) => element.dataset.key!);

/** The command that shows as highlighted, which the public state agrees on. */
export function highlighted(mounted: MountedList): string | null {
  const keys = mounted
    .parts('item')
    .filter((element) => element.hasAttribute('data-focused'))
    .map((element) => element.dataset.key!);
  if (keys.length > 1) throw new Error(`Two highlights: ${keys.join(', ')}.`);
  const key = keys[0] ?? null;
  const { focusedKey } = mounted.state();
  if (key !== focusedKey) {
    throw new Error(`"${key}" shows as highlighted, the state has another.`);
  }
  return key;
}

/** The command a screen reader is told of: the active descendant. */
export function told(mounted: MountedList): string | null {
  const id = input(mounted).getAttribute('aria-activedescendant');
  if (!id) return null;
  const element = mounted.container.ownerDocument.getElementById(id);
  if (!element) throw new Error(`No element has the id "${id}".`);
  return element.dataset.key ?? null;
}

/** Selects the field's text and types `text` over it. */
export async function retype(
  mounted: MountedList,
  keyboard: KeyboardInput,
  text: string,
): Promise<void> {
  input(mounted).select();
  if (text === '') await keyboard.press('Backspace');
  else await typeText(keyboard, text);
}

/** Sets the field's text as a paste does, with its `input` event. */
export function paste(mounted: MountedList, text: string): void {
  const field = input(mounted);
  field.value = text;
  field.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      inputType: 'insertFromPaste',
      data: text,
    }),
  );
}

/** Sends the repeat of a held key to `field`, as the browser does. */
export function sendRepeat(field: HTMLInputElement, key: string): void {
  field.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
      repeat: true,
    }),
  );
}

/** A key's repeat, or one an input method owns, as the browser sends it. */
export function sendKey(
  mounted: MountedList,
  key: string,
  init: KeyboardEventInit,
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  input(mounted).dispatchEvent(event);
  return event;
}
