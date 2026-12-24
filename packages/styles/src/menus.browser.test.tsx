/**
 * Menu's submenus with the default styles, mounted through both adapters
 * with the same markup (spec: Testing → Components): the chevron of an
 * item that opens one, the fill it keeps while its submenu is open, and
 * the submenu beside it, in both directions and in forced colors, where
 * the item under the pointer and the open one take the system highlight.
 */

import '@uniaria/elements/menu';

import { menu } from '@uniaria/core/menu';
import { useBehavior } from '@uniaria/react';
import { emulateMedia, pointer, releaseInput } from '@uniaria/testing/browser';
import { afterEach, describe, expect, test } from 'vitest';

import { rgba, systemColor } from './testing/browser';
import {
  isChromium,
  mountHtml,
  mountReact,
  page,
  rootOf,
  settle,
  setUpPage,
  style,
  token,
  unmount,
} from './testing/harness';

interface Item {
  readonly key: string;
  readonly textValue: string;
}

const FILE: readonly Item[] = [
  { key: 'rename', textValue: 'Rename' },
  { key: 'share', textValue: 'Share' },
  { key: 'archive', textValue: 'Archive in' },
];

const SHARE: readonly Item[] = [
  { key: 'email', textValue: 'Email' },
  { key: 'copy-link', textValue: 'Copy link' },
];

const YEARS: readonly Item[] = [
  { key: '2025', textValue: '2025' },
  { key: '2026', textValue: '2026' },
];

const itemsHtml = (items: readonly Item[]) =>
  items
    .map(
      (item) =>
        `<div data-element="Item" data-key="${item.key}">${item.textValue}</div>`,
    )
    .join('');

const submenuHtml = (items: readonly Item[]) => `
  <uni-menu>
    <div data-uni="menu">
      <div data-element="List">${itemsHtml(items)}</div>
    </div>
  </uni-menu>`;

// Share opens a submenu, and so does Archive in, which is disabled.
const MENU = `
  <uni-menu default-open disabled-keys='["archive"]'>
    <button data-uni-part="menu-trigger">File</button>
    <div data-uni="menu">
      <div data-element="List">
        <div data-element="Item" data-key="rename">Rename</div>
        <div data-element="Item" data-key="share">
          <span data-element="ItemLabel" data-key="share">Share</span>
          ${submenuHtml(SHARE)}
        </div>
        <div data-element="Item" data-key="archive">
          <span data-element="ItemLabel" data-key="archive">Archive in</span>
          ${submenuHtml(YEARS)}
        </div>
      </div>
    </div>
  </uni-menu>`;

type ItemProps = (part: 'item', key: string) => Record<string, unknown>;

function ReactItems(props: {
  items: readonly Item[];
  getItemProps: ItemProps;
}) {
  return props.items.map((item) => (
    <div key={item.key} {...props.getItemProps('item', item.key)}>
      {item.textValue}
    </div>
  ));
}

function ReactMenu() {
  const file = useBehavior(menu, {
    items: FILE,
    defaultOpen: true,
    disabledKeys: ['archive'],
  });
  const share = useBehavior(menu, {
    items: SHARE,
    menu: file,
    triggerKey: 'share',
  });
  const archive = useBehavior(menu, {
    items: YEARS,
    menu: file,
    triggerKey: 'archive',
  });
  const itemProps = file.getItemProps as (
    part: 'item' | 'itemLabel',
    key: string,
  ) => Record<string, unknown>;
  return (
    <>
      <button {...file.parts.trigger}>File</button>
      <div {...file.parts.root}>
        <div {...file.parts.list}>
          <div {...itemProps('item', 'rename')}>Rename</div>
          <div {...itemProps('item', 'share')}>
            <span {...itemProps('itemLabel', 'share')}>Share</span>
            <div {...share.parts.root}>
              <div {...share.parts.list}>
                <ReactItems
                  items={SHARE}
                  getItemProps={share.getItemProps as ItemProps}
                />
              </div>
            </div>
          </div>
          <div {...itemProps('item', 'archive')}>
            <span {...itemProps('itemLabel', 'archive')}>Archive in</span>
            <div {...archive.parts.root}>
              <div {...archive.parts.list}>
                <ReactItems
                  items={YEARS}
                  getItemProps={archive.getItemProps as ItemProps}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const adapters = [
  ['elements', () => mountHtml(MENU)],
  ['react', () => mountReact(<ReactMenu />)],
] as const;

/** An item by its key, which its id ends with in either adapter. */
function item(key: string): HTMLElement {
  const element = page.container.querySelector<HTMLElement>(
    `[data-element="Item"][id$="-item-${key}"]`,
  );
  if (!element) throw new Error(`No ${key} item.`);
  return element;
}

/** The menu root around an element: its own popup. */
const popupOf = (element: Element) =>
  element.closest<HTMLElement>('[data-uni="menu"]')!;

const box = (element: Element) => element.getBoundingClientRect();

setUpPage();

describe.each(adapters)('%s', (_name, mount) => {
  afterEach(async () => {
    await releaseInput();
    // Off the components, so the next one mounts unhovered.
    await pointer.move(page.sentinel);
    unmount();
    document.documentElement.removeAttribute('dir');
  });

  /** Opens Share's submenu with a press, the pointer then on its Email. */
  async function openShare(): Promise<void> {
    await pointer.click(item('share'));
    await settle();
    await pointer.move(item('email'));
    await settle();
  }

  test('an item that opens a submenu ends in a chevron toward the inline end; a disabled one shows none', async () => {
    await mount();
    const share = item('share');
    const chevron = style(share, '::before');
    expect(chevron.content).not.toBe('none');
    expect(chevron.position).toBe('absolute');
    expect(chevron.right).toBe('11px');
    expect(chevron.rotate).toBe('-45deg');
    // Two borders of a square, turned: a stroke of at least a pixel, as
    // a border width snaps to the device's pixels.
    expect(parseFloat(chevron.borderRightWidth)).toBeGreaterThanOrEqual(1);
    expect(parseFloat(chevron.borderBottomWidth)).toBeGreaterThanOrEqual(1);
    expect(chevron.borderTopWidth).toBe('0px');
    expect(chevron.width).toBe('6px');
    expect(rgba(chevron.borderRightColor)).toEqual(rgba(style(share).color));
    // Room for it at the end, as for a check.
    expect(style(share).paddingInlineEnd).toBe('20px');
    expect(style(item('rename'), '::before').content).toBe('none');
    expect(style(item('rename')).paddingInlineEnd).toBe('8px');
    expect(style(item('archive'), '::before').content).toBe('none');
  });

  test('the item keeps the hover fill while its submenu is open, beside it with its first item level', async () => {
    await mount();
    expect(rgba(style(item('share')).backgroundColor)[3]).toBe(0);
    await openShare();
    const share = item('share');
    expect(share.hasAttribute('data-open')).toBe(true);
    expect(rgba(style(share).backgroundColor)).toEqual(
      rgba(token('surface-hover')),
    );
    const outer = popupOf(share);
    const submenu = popupOf(item('email'));
    expect(submenu.getAttribute('data-placement')).toBe('right');
    expect(box(item('email')).top).toBeCloseTo(box(share).top, 0);
    // A gap of the popup's padding from the item: on the outer menu's
    // border, as UI Kit's submenus are.
    expect(box(submenu).left - box(share).right).toBeCloseTo(4, 0);
    expect(box(submenu).left).toBeGreaterThan(box(outer).left);
  });

  test('right to left, the chevron points left and the submenu opens on the left', async () => {
    document.documentElement.dir = 'rtl';
    await mount();
    const share = item('share');
    const chevron = style(share, '::before');
    expect(chevron.left).toBe('11px');
    expect(chevron.rotate).toBe('135deg');
    await openShare();
    const submenu = popupOf(item('email'));
    expect(submenu.getAttribute('data-placement')).toBe('left');
    expect(box(item('email')).top).toBeCloseTo(box(share).top, 0);
    expect(box(share).left - box(submenu).right).toBeCloseTo(4, 0);
  });

  describe('media', () => {
    afterEach(() => emulateMedia({ forcedColors: null }));

    test.runIf(isChromium)(
      'in forced colors, the chevron stays visible',
      async () => {
        await emulateMedia({ forcedColors: 'active' });
        const background = style(document.body).backgroundColor;
        await mount();
        const chevron = style(item('share'), '::before');
        expect(chevron.content).not.toBe('none');
        expect(chevron.borderRightColor).not.toBe(background);
        expect(rgba(chevron.borderRightColor)[3]).toBe(1);
      },
    );

    test.runIf(isChromium)(
      'in forced colors, the item under the pointer and the one whose submenu is open take the system highlight',
      async () => {
        await emulateMedia({ forcedColors: 'active' });
        await mount();
        await openShare();
        const highlight = rgba(systemColor('Highlight'));
        const text = rgba(systemColor('HighlightText'));
        for (const row of [item('share'), item('email')]) {
          expect(style(row).forcedColorAdjust).toBe('none');
          expect(rgba(style(row).backgroundColor)).toEqual(highlight);
          expect(rgba(style(row).color)).toEqual(text);
        }
        // The chevron draws in the highlight's text.
        expect(rgba(style(item('share'), '::before').borderRightColor)).toEqual(
          text,
        );
        const rename = item('rename');
        expect(style(rename).forcedColorAdjust).toBe('auto');
        expect(rgba(style(rename).backgroundColor)).not.toEqual(highlight);
      },
    );
  });
});

describe('the soft text of an item', () => {
  afterEach(async () => {
    await emulateMedia({ forcedColors: null });
    await releaseInput();
    await pointer.move(page.sentinel);
    unmount();
  });

  // The row stops following the system's colors while highlighted, so a
  // color of the palette's would stay on the system's highlight (#519).
  test.runIf(isChromium)(
    'in forced colors, takes the text color of the highlight',
    async () => {
      await emulateMedia({ forcedColors: 'active' });
      await mountHtml(`
        <uni-menu default-open>
          <button data-uni-part="menu-trigger">File</button>
          <div data-uni="menu">
            <div data-element="List">
              <div data-element="Item" data-key="rename">
                <span data-element="ItemLabel" data-key="rename">Rename</span>
                <span data-element="ItemDescription" data-key="rename">
                  Keeps its place
                </span>
                <kbd data-element="ItemShortcut" data-key="rename">F2</kbd>
              </div>
            </div>
          </div>
        </uni-menu>`);
      await pointer.move(item('rename'));
      await settle();
      const text = rgba(systemColor('HighlightText'));
      expect(rgba(style(item('rename')).color)).toEqual(text);
      for (const part of ['ItemDescription', 'ItemShortcut']) {
        const soft = item('rename').querySelector(`[data-element="${part}"]`)!;
        expect(rgba(style(soft).color), part).toEqual(text);
      }
    },
  );
});

describe('the root of the menu', () => {
  afterEach(unmount);

  test('below its trigger, it keeps the popup gap', async () => {
    await mountHtml(MENU);
    const root = rootOf('menu');
    expect(root.getAttribute('data-placement')).toBe('bottom');
    expect(style(root).marginTop).toBe('8px');
    expect(style(root).marginLeft).toBe('0px');
  });
});
