/**
 * Menu's submenus, from the Menu spec approved by @tenphi on 2026-12-07
 * (`packages/core/src/components/menu/spec.md`), step 3 of its Phases: a
 * `menu` nested inside an item of another is its submenu, naming that item
 * with `triggerKey`. The trigger item's ARIA and state; Enter, Space,
 * ArrowRight and a press open it with focus on its first item, ArrowLeft
 * and Escape close one level, right to left flipped; a mouse resting
 * 200 ms on the trigger item opens it with focus staying there, a move into
 * it focuses its item, hover or focus on another item closes it, and the
 * safe area keeps a pointer heading for it from switching until it rests;
 * a press, drag and release from the trigger runs a submenu's item too;
 * one submenu per level; choosing an item closes the whole tree, Tab closes
 * every level and moves on, a press outside every level is swallowed, and a
 * press on a parent's item closes the submenu and acts there; a third
 * level, a submenu inside a submenu, opened by keys and by a resting
 * mouse, closed one level at a time, and an item or Tab there closing
 * every level; placing beside the trigger item; touch, render counts,
 * spoken output and the agent bridge.
 *
 * Phase 19. Every scenario here is skipped until the implementation raises
 * the adapters to it. Press, drag and release into a submenu's item is
 * phase 22, since phase 19's implementation fails it.
 *
 * Two menus' roots and lists are on the page, so the scenarios find the
 * popups by class and the lists by id, and items by their keys, which are
 * unique across levels. A submenu's events are its own (spec, Submenus):
 * the scenarios record the root menu's, and see a submenu's items run by
 * what they do.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested } from '@uniaria/testing';
import type {
  KeyboardInput,
  MountOptions,
  Mounted,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import {
  ITEM_STYLE,
  activeElement,
  byId,
  details,
  focusedItem,
  itemMarkup,
  itemPart,
  pause,
} from './fixtures';
import type { MenuItem, MenuProps, MenuState } from './types';

type MountedMenu = Mounted<MenuProps, MenuState>;

const PHASE = { phase: 19 } as const;
/** Tab in one whose `isOpen` the app holds (#763). */
const HELD = { phase: 87 } as const;
const TOUCH = { phase: 19, needs: ['touch'] } as const;
const DRAG = { phase: 22 } as const;

const COMPONENT = 'menu';

const EVENTS = ['action', 'valueChange', 'openChange', 'dismiss'];

/** UniAria's page-wide settings: `positioning` picks the mode (Popover spec, Positioning). */
const SETTINGS = Symbol.for('@uniaria/settings/v1');

/** The root menu: Share and Move open submenus. */
const ROOT: readonly MenuItem[] = [
  { key: 'rename', textValue: 'Rename' },
  { key: 'share', textValue: 'Share' },
  { key: 'delete', textValue: 'Delete' },
  { key: 'move', textValue: 'Move to' },
];

const SHARE: readonly MenuItem[] = [
  { key: 'email', textValue: 'Email' },
  { key: 'copy-link', textValue: 'Copy link' },
  { key: 'embed', textValue: 'Embed' },
];

/** Move's folders are radios. */
const MOVE: readonly MenuItem[] = [
  { key: 'inbox', textValue: 'Inbox' },
  { key: 'folder', textValue: 'Archive folder' },
];

const LABELS: Readonly<Record<string, string>> = {
  share: 'Share',
  move: 'Move to',
};

/**
 * Fixed places, inside the 414px wide page the browser tests run in: the
 * trigger 120×30 at (40, 30); the root popup 160px wide, 4px below it, its
 * items 24px tall, so Share spans 88 to 112; each submenu 140px wide, 4px
 * from its trigger item, ending at 344. `#way` sits in Delete, below Share,
 * near its end edge: a pointer heading there from Share moves toward
 * Share's submenu. `.mc-edge` puts the trigger at the right edge.
 */
const LAYOUT = h(
  'style',
  null,
  `.mc-before { position: fixed; left: 0; top: 0; width: 100px }
   .mc-trigger { position: fixed; left: 40px; top: 30px; width: 120px; height: 30px; margin: 0; padding: 0 }
   .mc-edge .mc-trigger { left: auto; right: 0 }
   .mc-pop { width: 160px; margin: 4px 0 0; padding: 0; border: 0 }
   .mc-sub { width: 140px; margin: 0 0 0 4px; padding: 0; border: 0 }
   .mc-pop .mc-item { position: relative }
   .mc-way { position: absolute; right: 4px; top: 8px; width: 4px; height: 4px; pointer-events: none }
   .mc-after { position: fixed; left: 0; top: 400px; width: 100px }
   .mc-other { position: fixed; left: 0; top: 440px }`,
);

interface TreeOptions {
  /** Props of each submenu, by its trigger item's key. */
  readonly submenus?: Readonly<
    Record<string, Readonly<Record<string, unknown>>>
  >;
  /** The direction of everything, `rtl` for right to left. */
  readonly dir?: 'ltr' | 'rtl';
  /** The trigger at the viewport's right edge. */
  readonly isAtEdge?: boolean;
  /** CSS for the page, such as CSS mode's anchor positioning. */
  readonly css?: readonly TemplateNode[];
}

/** A submenu inside its trigger item, after the item's label. */
function submenuItem(
  key: string,
  items: readonly MenuItem[],
  props: Readonly<Record<string, unknown>>,
): TemplateNode {
  return h(
    'div',
    { part: 'item', 'data-key': key, class: 'mc-item' },
    h('span', { part: 'itemLabel', 'data-key': key }, LABELS[key] ?? key),
    nested(
      COMPONENT,
      { triggerKey: key, items, ...props },
      h(
        'div',
        { part: 'root', class: 'mc-sub', id: `${key}-pop` },
        h(
          'div',
          { part: 'list', class: 'mc-list', id: `${key}-list` },
          ...itemMarkup(items),
        ),
      ),
    ),
  );
}

/**
 * The menu "Actions" with Share's and Move's submenus, `#before` before it
 * and `#after` and `#other` after it.
 */
function tree({
  submenus = {},
  dir = 'ltr',
  isAtEdge = false,
  css = [],
}: TreeOptions = {}): TemplateNode[] {
  const rootItems = ROOT.map((item) => {
    if (item.key === 'share') {
      return submenuItem('share', SHARE, submenus.share ?? {});
    }
    if (item.key === 'move') {
      return submenuItem('move', MOVE, {
        selectionMode: 'single',
        defaultValue: ['inbox'],
        ...submenus.move,
      });
    }
    return h(
      'div',
      { part: 'item', 'data-key': item.key, class: 'mc-item' },
      item.textValue ?? item.key,
      ...(item.key === 'delete'
        ? [h('i', { id: 'way', class: 'mc-way', 'aria-hidden': 'true' })]
        : []),
    );
  });
  return [
    LAYOUT,
    ITEM_STYLE,
    ...css,
    h(
      'div',
      { dir, class: isAtEdge ? 'mc-edge' : 'mc-page' },
      h('input', { id: 'before', class: 'mc-before', 'aria-label': 'Before' }),
      h('button', { part: 'trigger', class: 'mc-trigger' }, 'Actions'),
      h(
        'div',
        { part: 'root', class: 'mc-pop' },
        h('div', { part: 'list', class: 'mc-list' }, ...rootItems),
      ),
      h('input', { id: 'after', class: 'mc-after', 'aria-label': 'After' }),
      h('button', { id: 'other', class: 'mc-other' }, 'Other'),
    ),
  ];
}

const item = (mounted: MountedMenu, key: string) =>
  itemPart(mounted, COMPONENT, 'item', key);
const focused = (mounted: MountedMenu) => focusedItem(mounted, COMPONENT);
const actions = (mounted: MountedMenu) => details(mounted, 'action');
const changes = (mounted: MountedMenu) => details(mounted, 'valueChange');
const opens = (mounted: MountedMenu) => details(mounted, 'openChange');
const dismissals = (mounted: MountedMenu) => details(mounted, 'dismiss');

const trigger = (mounted: MountedMenu) => mounted.part('trigger');
const rootPopup = (mounted: MountedMenu) =>
  mounted.container.querySelector<HTMLElement>('.mc-pop')!;
const submenu = (mounted: MountedMenu, key: string) =>
  byId(mounted, `${key}-pop`);
const isShown = (element: Element) => element.matches(':popover-open');
const rect = (element: Element) => element.getBoundingClientRect();

function mountTree(
  mount: (options: MountOptions<MenuProps>) => Promise<MountedMenu>,
  options: TreeOptions = {},
  props: Partial<MenuProps> = {},
): Promise<MountedMenu> {
  return mount({
    template: tree(options),
    props: { items: ROOT, ...props },
    events: EVENTS,
  });
}

/** Opens the root menu from its focused trigger with Enter. */
async function openRoot(
  mounted: MountedMenu,
  keyboard: KeyboardInput,
): Promise<void> {
  trigger(mounted).focus();
  await keyboard.press('Enter');
  await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
  await expect.poll(() => focused(mounted)).toBe('rename');
}

/** Opens the root menu, then Share's submenu with ArrowRight. */
async function openShare(
  mounted: MountedMenu,
  keyboard: KeyboardInput,
): Promise<void> {
  await openRoot(mounted, keyboard);
  await keyboard.press('ArrowDown');
  expect(focused(mounted)).toBe('share');
  await keyboard.press('ArrowRight');
  await expect.poll(() => isShown(submenu(mounted, 'share'))).toBe(true);
  await expect.poll(() => focused(mounted)).toBe('email');
}

/** Waits until every level has closed. */
async function allClosed(mounted: MountedMenu): Promise<void> {
  await expect.poll(() => isShown(rootPopup(mounted))).toBe(false);
  expect(isShown(submenu(mounted, 'share'))).toBe(false);
  expect(isShown(submenu(mounted, 'move'))).toBe(false);
}

/**
 * Three levels: Share's submenu holds Permissions, whose submenu is a
 * radio set. Narrower popups than `tree()`'s, so each level fits beside
 * the one it opens from: the root 110px wide from 40, each submenu 110px
 * wide, 4px from its item, the third ending at 378.
 */
const DEEP_SHARE: readonly MenuItem[] = [
  { key: 'email', textValue: 'Email' },
  { key: 'permissions', textValue: 'Permissions' },
  { key: 'copy-link', textValue: 'Copy link' },
];

const PERMISSIONS: readonly MenuItem[] = [
  { key: 'view', textValue: 'Can view' },
  { key: 'edit', textValue: 'Can edit' },
];

const DEEP_LAYOUT = h(
  'style',
  null,
  `.mc-deep .mc-pop, .mc-deep .mc-sub { width: 110px }`,
);

/** An item whose submenu holds `children`, the submenu's list content. */
function levelItem(
  key: string,
  label: string,
  items: readonly MenuItem[],
  props: Readonly<Record<string, unknown>>,
  children: readonly TemplateNode[],
): TemplateNode {
  return h(
    'div',
    { part: 'item', 'data-key': key, class: 'mc-item' },
    h('span', { part: 'itemLabel', 'data-key': key }, label),
    nested(
      COMPONENT,
      { triggerKey: key, items, ...props },
      h(
        'div',
        { part: 'root', class: 'mc-sub', id: `${key}-pop` },
        h(
          'div',
          { part: 'list', class: 'mc-list', id: `${key}-list` },
          ...children,
        ),
      ),
    ),
  );
}

/**
 * The menu "Actions" (Rename, Share, Delete), Share's submenu (Email,
 * Permissions, Copy link) and Permissions' radios (Can view, Can edit),
 * with `#before` before it and `#after` after it.
 */
function deepTree(): TemplateNode[] {
  const permissions = levelItem(
    'permissions',
    'Permissions',
    PERMISSIONS,
    { selectionMode: 'single', defaultValue: ['view'] },
    itemMarkup(PERMISSIONS),
  );
  const share = levelItem(
    'share',
    'Share',
    DEEP_SHARE,
    {},
    DEEP_SHARE.map((each) =>
      each.key === 'permissions'
        ? permissions
        : h(
            'div',
            { part: 'item', 'data-key': each.key, class: 'mc-item' },
            each.textValue ?? each.key,
          ),
    ),
  );
  const rootItems = ROOT.filter((each) => each.key !== 'move').map((each) =>
    each.key === 'share'
      ? share
      : h(
          'div',
          { part: 'item', 'data-key': each.key, class: 'mc-item' },
          each.textValue ?? each.key,
        ),
  );
  return [
    LAYOUT,
    ITEM_STYLE,
    DEEP_LAYOUT,
    h(
      'div',
      { class: 'mc-deep' },
      h('input', { id: 'before', class: 'mc-before', 'aria-label': 'Before' }),
      h('button', { part: 'trigger', class: 'mc-trigger' }, 'Actions'),
      h(
        'div',
        { part: 'root', class: 'mc-pop' },
        h('div', { part: 'list', class: 'mc-list' }, ...rootItems),
      ),
      h('input', { id: 'after', class: 'mc-after', 'aria-label': 'After' }),
    ),
  ];
}

function mountDeepTree(
  mount: (options: MountOptions<MenuProps>) => Promise<MountedMenu>,
): Promise<MountedMenu> {
  return mount({
    template: deepTree(),
    props: { items: ROOT.filter((each) => each.key !== 'move') },
    events: EVENTS,
  });
}

/** Opens the root menu, Share's submenu and Permissions' with the keys. */
async function openPermissions(
  mounted: MountedMenu,
  keyboard: KeyboardInput,
): Promise<void> {
  await openRoot(mounted, keyboard);
  await keyboard.press('ArrowDown');
  expect(focused(mounted)).toBe('share');
  await keyboard.press('ArrowRight');
  await expect.poll(() => focused(mounted)).toBe('email');
  await keyboard.press('ArrowDown');
  expect(focused(mounted)).toBe('permissions');
  await keyboard.press('ArrowRight');
  await expect.poll(() => isShown(submenu(mounted, 'permissions'))).toBe(true);
  await expect.poll(() => focused(mounted)).toBe('view');
}

/** Waits until the three levels of `deepTree()` have closed. */
async function deepClosed(mounted: MountedMenu): Promise<void> {
  await expect.poll(() => isShown(rootPopup(mounted))).toBe(false);
  expect(isShown(submenu(mounted, 'share'))).toBe(false);
  expect(isShown(submenu(mounted, 'permissions'))).toBe(false);
}

/** `near` within a pixel and a half, as layout rounds. */
function expectNear(actual: number, near: number, what: string): void {
  expect(Math.abs(actual - near), `${what}: ${actual} vs ${near}`).toBeLessThan(
    1.5,
  );
}

export const menuSubmenuConformance = defineConformance<MenuProps, MenuState>(
  COMPONENT,
  ({ scenario, group }) => {
    group('submenus: anatomy', () => {
      scenario(
        'the trigger item says it has a menu, and while it is open, which one; the submenu is named by its trigger item',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          const share = item(mounted, 'share');
          expect(share.getAttribute('role')).toBe('menuitem');
          expect(share.getAttribute('aria-haspopup')).toBe('menu');
          expect(share.getAttribute('aria-expanded')).toBe('false');
          expect(share.hasAttribute('aria-controls')).toBe(false);
          expect(share.hasAttribute('aria-checked')).toBe(false);
          expect(share.hasAttribute('data-open')).toBe(false);
          // Only the root has a trigger.
          expect(mounted.parts('trigger')).toHaveLength(1);

          await openShare(mounted, keyboard);
          expect(share.getAttribute('aria-expanded')).toBe('true');
          expect(share.getAttribute('aria-controls')).toBe('share-list');
          expect(share.hasAttribute('data-open')).toBe(true);
          expect(share.getAttribute('tabindex')).toBe('-1');
          const list = byId(mounted, 'share-list');
          expect(list.getAttribute('role')).toBe('menu');
          expect(list.getAttribute('aria-labelledby')).toBe(share.id);
          expect(submenu(mounted, 'share').getAttribute('role')).toBe(
            'presentation',
          );
          expect(item(mounted, 'email').getAttribute('role')).toBe('menuitem');
          // Move's stays closed.
          expect(item(mounted, 'move').getAttribute('aria-expanded')).toBe(
            'false',
          );
        },
        PHASE,
      );

      scenario(
        'a disabled trigger item says no popup, and no key or press opens it',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(
            mount,
            {},
            { disabledKeys: ['move'] },
          );
          const move = item(mounted, 'move');
          expect(move.hasAttribute('aria-haspopup')).toBe(false);
          expect(move.getAttribute('aria-disabled')).toBe('true');
          await openRoot(mounted, keyboard);
          await keyboard.press('End');
          expect(focused(mounted)).toBe('move');
          for (const key of ['ArrowRight', 'Enter', 'Space']) {
            await keyboard.press(key);
          }
          await pointer.click(move);
          await pause(300);
          expect(isShown(submenu(mounted, 'move'))).toBe(false);
          expect(isShown(rootPopup(mounted))).toBe(true);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );
    });

    group('submenus: keyboard', () => {
      scenario(
        'ArrowRight on the trigger item opens the submenu on its first item; ArrowLeft closes it, focus back on the item',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          expect(
            item(mounted, 'email').hasAttribute('data-focus-visible'),
          ).toBe(true);
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('copy-link');
          await keyboard.press('ArrowLeft');
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('share');
          expect(isShown(rootPopup(mounted))).toBe(true);
          expect(item(mounted, 'share').getAttribute('aria-expanded')).toBe(
            'false',
          );
          // The root reports nothing of it.
          expect(opens(mounted)).toEqual([true]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Enter and Space on the trigger item open it too, running no action and leaving the root open',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await openRoot(mounted, keyboard);
          await keyboard.press('ArrowDown');
          for (const key of ['Enter', 'Space']) {
            await keyboard.press(key);
            await expect
              .poll(() => isShown(submenu(mounted, 'share')), { message: key })
              .toBe(true);
            await expect.poll(() => focused(mounted)).toBe('email');
            await keyboard.press('ArrowLeft');
            await expect.poll(() => focused(mounted)).toBe('share');
          }
          expect(isShown(rootPopup(mounted))).toBe(true);
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true]);
        },
        PHASE,
      );

      scenario(
        'Escape closes one level at a time, focus going back to the trigger item, then to the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          await keyboard.press('Escape');
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('share');
          expect(isShown(rootPopup(mounted))).toBe(true);
          expect(opens(mounted)).toEqual([true]);
          await keyboard.press('Escape');
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(false);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(trigger(mounted));
          expect(opens(mounted)).toEqual([true, false]);
          expect(dismissals(mounted)).toMatchObject([{ reason: 'escape' }]);
        },
        PHASE,
      );

      scenario(
        'right to left, ArrowLeft opens the submenu and ArrowRight closes it',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, { dir: 'rtl' });
          await openRoot(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowRight');
          await pause(100);
          expect(isShown(submenu(mounted, 'share'))).toBe(false);
          expect(focused(mounted)).toBe('share');
          await keyboard.press('ArrowLeft');
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          await expect.poll(() => focused(mounted)).toBe('email');
          await keyboard.press('ArrowRight');
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('share');
        },
        PHASE,
      );

      scenario(
        'Tab in a submenu closes every level and moves on from the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          await keyboard.tab();
          await allClosed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(byId(mounted, 'after'));
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Tab in a submenu of a menu whose isOpen the app holds moves on from the trigger once the app closes it',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, {}, { isOpen: false });
          trigger(mounted).focus();
          await mounted.setProps({ isOpen: true });
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowRight');
          await expect.poll(() => focused(mounted)).toBe('email');
          await keyboard.tab();
          expect(isShown(rootPopup(mounted))).toBe(true);
          expect(focused(mounted)).toBe('email');
          await mounted.setProps({ isOpen: false });
          await allClosed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(byId(mounted, 'after'));
          expect(actions(mounted)).toEqual([]);
        },
        HELD,
      );

      scenario(
        'focus moving to another item of the parent closes its open submenu',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await pointer.move(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          expect(focused(mounted)).toBe('share');
          await keyboard.press('ArrowUp');
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          expect(focused(mounted)).toBe('rename');
          expect(isShown(rootPopup(mounted))).toBe(true);
        },
        PHASE,
      );
    });

    group('submenus: pointer', () => {
      scenario(
        'a press on the trigger item opens the submenu on its first item, without focus-visible',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await openRoot(mounted, keyboard);
          await pointer.click(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          await expect.poll(() => focused(mounted)).toBe('email');
          expect(
            item(mounted, 'email').hasAttribute('data-focus-visible'),
          ).toBe(false);
          expect(isShown(rootPopup(mounted))).toBe(true);
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true]);
        },
        PHASE,
      );

      scenario(
        'a mouse resting on the trigger item opens the submenu with focus staying on the item; ArrowRight then moves in',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await pointer.move(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          expect(focused(mounted)).toBe('share');
          expect(item(mounted, 'share').getAttribute('aria-expanded')).toBe(
            'true',
          );
          await keyboard.press('ArrowRight');
          await expect.poll(() => focused(mounted)).toBe('email');
          expect(isShown(submenu(mounted, 'share'))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'a move into the open submenu focuses the item under the pointer',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await pointer.move(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          await pointer.move(item(mounted, 'copy-link'));
          await expect.poll(() => focused(mounted)).toBe('copy-link');
          expect(item(mounted, 'copy-link').hasAttribute('data-hovered')).toBe(
            true,
          );
          expect(isShown(submenu(mounted, 'share'))).toBe(true);
          expect(item(mounted, 'share').getAttribute('aria-expanded')).toBe(
            'true',
          );
        },
        PHASE,
      );

      scenario(
        'hover on another item of the parent, away from the submenu, closes it at once',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await pointer.move(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          await pointer.move(item(mounted, 'rename'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('rename');
          expect(isShown(rootPopup(mounted))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'a pointer heading for the open submenu across another item keeps it open until it rests there',
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await pointer.move(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          // Down and toward the submenu, onto Delete.
          await pointer.move(byId(mounted, 'way'));
          expect(isShown(submenu(mounted, 'share'))).toBe(true);
          expect(focused(mounted)).toBe('share');
          expect(item(mounted, 'delete').hasAttribute('data-hovered')).toBe(
            false,
          );
          // Resting 300 ms, the pointer's item takes over.
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('delete');
          expect(isShown(rootPopup(mounted))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'opening a submenu closes the one open beside it',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          await pointer.click(item(mounted, 'move'));
          await expect.poll(() => isShown(submenu(mounted, 'move'))).toBe(true);
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('inbox');
          expect(item(mounted, 'share').getAttribute('aria-expanded')).toBe(
            'false',
          );
          expect(item(mounted, 'move').getAttribute('aria-expanded')).toBe(
            'true',
          );
          expect(isShown(rootPopup(mounted))).toBe(true);
        },
        PHASE,
      );

      scenario(
        "press, drag and release from the trigger onto a submenu's item, the submenu opened by resting on its item, runs it and closes every level",
        async ({ mount, pointer }) => {
          const mounted = await mountTree(mount);
          await pointer.down(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          // Resting on Move with the button held opens its submenu.
          await pointer.move(item(mounted, 'move'));
          await expect.poll(() => isShown(submenu(mounted, 'move'))).toBe(true);
          await pointer.move(item(mounted, 'folder'));
          await expect.poll(() => focused(mounted)).toBe('folder');
          await pointer.up();
          await allClosed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(trigger(mounted));
          // It ran: the radio is checked, in the submenu's own value.
          expect(item(mounted, 'folder').getAttribute('aria-checked')).toBe(
            'true',
          );
          expect(item(mounted, 'inbox').getAttribute('aria-checked')).toBe(
            'false',
          );
          expect(opens(mounted)).toEqual([true, false]);
          expect(changes(mounted)).toEqual([]);
          expect(actions(mounted)).toEqual([]);
        },
        DRAG,
      );

      scenario(
        'a tap on the trigger item opens the submenu',
        async ({ mount, touch }) => {
          const mounted = await mountTree(mount);
          await touch.tap(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await touch.tap(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          await expect.poll(() => focused(mounted)).toBe('email');
          expect(actions(mounted)).toEqual([]);
        },
        TOUCH,
      );
    });

    group('submenus: closing', () => {
      scenario(
        'an item that runs in a submenu closes every level, and focus goes back to the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Enter');
          await allClosed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(trigger(mounted));
          expect(opens(mounted)).toEqual([true, false]);
          // The item is the submenu's: the root runs nothing.
          expect(actions(mounted)).toEqual([]);
          expect(dismissals(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        "an action's own handler in a submenu moves focus to a field: it stays there and every level closes",
        async ({ mount, keyboard }) => {
          // Both levels are still open while the handler runs (#524).
          const ran: unknown[] = [];
          const mounted = await mountTree(mount, {
            submenus: {
              share: {
                onAction: (key: unknown) => {
                  ran.push(key);
                  byId(mounted, 'after').focus();
                },
              },
            },
          });
          await openShare(mounted, keyboard);
          await keyboard.press('Enter');
          await allClosed(mounted);
          // Past the task in which a menu returns focus.
          await pause(100);
          expect(ran).toEqual(['email']);
          expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
          expect(opens(mounted)).toEqual([true, false]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        "a submenu's checkable items are its own: Space checks one and keeps both open, and a pressed radio closes every level",
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await openRoot(mounted, keyboard);
          await keyboard.press('End');
          await keyboard.press('ArrowRight');
          await expect.poll(() => focused(mounted)).toBe('inbox');
          expect(item(mounted, 'inbox').getAttribute('aria-checked')).toBe(
            'true',
          );
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          await expect
            .poll(() => item(mounted, 'folder').getAttribute('aria-checked'))
            .toBe('true');
          expect(item(mounted, 'inbox').getAttribute('aria-checked')).toBe(
            'false',
          );
          expect(isShown(submenu(mounted, 'move'))).toBe(true);
          expect(isShown(rootPopup(mounted))).toBe(true);
          // The pointer comes from Move, so it crosses no other item.
          await pointer.move(item(mounted, 'move'));
          await pointer.click(item(mounted, 'inbox'));
          await allClosed(mounted);
          expect(changes(mounted)).toEqual([]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a press outside every level closes them all and reaches nothing else',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          const other = byId(mounted, 'other');
          let clicks = 0;
          const onClick = () => {
            clicks += 1;
          };
          other.addEventListener('click', onClick);
          await pointer.click(other);
          await allClosed(mounted);
          other.removeEventListener('click', onClick);
          expect(clicks).toBe(0);
          expect(dismissals(mounted)).toMatchObject([{ reason: 'outside' }]);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        "a press on a parent's item while its submenu is open closes the submenu and acts on that item",
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          await pointer.click(item(mounted, 'rename'));
          await expect.poll(() => actions(mounted)).toEqual(['rename']);
          await allClosed(mounted);
          expect(dismissals(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'close() on the root closes its submenus too',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount);
          await openShare(mounted, keyboard);
          await mounted.call('close');
          await allClosed(mounted);
          expect(item(mounted, 'share').getAttribute('aria-expanded')).toBe(
            'false',
          );
        },
        PHASE,
      );
    });

    group('submenus: a third level', () => {
      scenario(
        'the keys open a submenu inside a submenu, on its first item, and ArrowLeft and Escape close one level at a time',
        async ({ mount, keyboard }) => {
          const mounted = await mountDeepTree(mount);
          await openPermissions(mounted, keyboard);
          const share = item(mounted, 'share');
          const permissions = item(mounted, 'permissions');
          expect(permissions.getAttribute('aria-haspopup')).toBe('menu');
          expect(permissions.getAttribute('aria-expanded')).toBe('true');
          expect(permissions.getAttribute('aria-controls')).toBe(
            'permissions-list',
          );
          expect(permissions.hasAttribute('data-open')).toBe(true);
          expect(
            byId(mounted, 'permissions-list').getAttribute('aria-labelledby'),
          ).toBe(permissions.id);
          expect(item(mounted, 'view').hasAttribute('data-focus-visible')).toBe(
            true,
          );
          // The levels above stay open, each item saying so.
          expect(share.getAttribute('aria-expanded')).toBe('true');
          expect(isShown(submenu(mounted, 'share'))).toBe(true);
          expect(isShown(rootPopup(mounted))).toBe(true);

          // The arrow back closes the third level only.
          await keyboard.press('ArrowLeft');
          await expect
            .poll(() => isShown(submenu(mounted, 'permissions')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('permissions');
          expect(permissions.getAttribute('aria-expanded')).toBe('false');
          expect(isShown(submenu(mounted, 'share'))).toBe(true);
          expect(share.getAttribute('aria-expanded')).toBe('true');

          // Escape too, one level each time, then the root.
          await keyboard.press('ArrowRight');
          await expect.poll(() => focused(mounted)).toBe('view');
          await keyboard.press('Escape');
          await expect
            .poll(() => isShown(submenu(mounted, 'permissions')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('permissions');
          expect(isShown(submenu(mounted, 'share'))).toBe(true);
          await keyboard.press('Escape');
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(false);
          await expect.poll(() => focused(mounted)).toBe('share');
          expect(isShown(rootPopup(mounted))).toBe(true);
          expect(opens(mounted)).toEqual([true]);
          await keyboard.press('Escape');
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(false);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(trigger(mounted));
          expect(opens(mounted)).toEqual([true, false]);
          expect(dismissals(mounted)).toMatchObject([{ reason: 'escape' }]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a mouse resting on each trigger item opens the next level, down to the third, with focus on the item it rests on',
        async ({ mount, pointer }) => {
          const mounted = await mountDeepTree(mount);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await pointer.move(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          expect(focused(mounted)).toBe('share');
          // A move into the submenu focuses the item there, and resting on
          // it opens the third level, focus staying on the item.
          await pointer.move(item(mounted, 'permissions'));
          await expect.poll(() => focused(mounted)).toBe('permissions');
          await expect
            .poll(() => isShown(submenu(mounted, 'permissions')))
            .toBe(true);
          expect(focused(mounted)).toBe('permissions');
          expect(
            item(mounted, 'permissions').getAttribute('aria-expanded'),
          ).toBe('true');
          await pointer.move(item(mounted, 'edit'));
          await expect.poll(() => focused(mounted)).toBe('edit');
          expect(item(mounted, 'edit').hasAttribute('data-hovered')).toBe(true);
          expect(isShown(submenu(mounted, 'share'))).toBe(true);
          expect(isShown(rootPopup(mounted))).toBe(true);
        },
        PHASE,
      );

      scenario(
        'an item that runs at the third level closes every level, and focus goes back to the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mountDeepTree(mount);
          await openPermissions(mounted, keyboard);
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('edit');
          await keyboard.press('Enter');
          await deepClosed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(trigger(mounted));
          // It ran: the radio is checked, in the third level's own value.
          expect(item(mounted, 'edit').getAttribute('aria-checked')).toBe(
            'true',
          );
          expect(item(mounted, 'view').getAttribute('aria-checked')).toBe(
            'false',
          );
          expect(opens(mounted)).toEqual([true, false]);
          expect(changes(mounted)).toEqual([]);
          expect(actions(mounted)).toEqual([]);
          expect(dismissals(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a press on an item at the third level runs it and closes every level',
        async ({ mount, pointer }) => {
          const mounted = await mountDeepTree(mount);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          await pointer.move(item(mounted, 'share'));
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          await pointer.move(item(mounted, 'permissions'));
          await expect
            .poll(() => isShown(submenu(mounted, 'permissions')))
            .toBe(true);
          await pointer.click(item(mounted, 'edit'));
          await deepClosed(mounted);
          expect(item(mounted, 'edit').getAttribute('aria-checked')).toBe(
            'true',
          );
          expect(opens(mounted)).toEqual([true, false]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Tab at the third level closes every level and moves on from the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mountDeepTree(mount);
          await openPermissions(mounted, keyboard);
          await keyboard.tab();
          await deepClosed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(byId(mounted, 'after'));
          expect(item(mounted, 'view').getAttribute('aria-checked')).toBe(
            'true',
          );
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );
    });

    group('submenus: positioning', () => {
      scenario(
        'the submenu goes beside its trigger item, from its top, in both modes',
        async ({ mount, keyboard }) => {
          for (const mode of ['script', 'css'] as const) {
            Reflect.set(globalThis, SETTINGS, { positioning: mode });
            try {
              const css =
                mode === 'css'
                  ? [
                      h(
                        'style',
                        null,
                        `.mc-pop { inset: auto; position-area: block-end span-inline-end; position-try-fallbacks: flip-block, flip-inline }
                         .mc-sub { inset: auto; position-area: inline-end span-block-end; position-try-fallbacks: flip-inline, flip-block }`,
                      ),
                    ]
                  : [];
              const mounted = await mountTree(mount, { css });
              await openShare(mounted, keyboard);
              const share = rect(item(mounted, 'share'));
              const popup = rect(submenu(mounted, 'share'));
              expectNear(popup.left, share.right + 4, `${mode}: left`);
              expectNear(popup.top, share.top, `${mode}: top`);
              expect(
                submenu(mounted, 'share').getAttribute('data-placement'),
                mode,
              ).toBe('right');
              await keyboard.press('Escape');
              await keyboard.press('Escape');
              await allClosed(mounted);
              mounted.container.hidden = true;
            } finally {
              Reflect.deleteProperty(globalThis, SETTINGS);
            }
          }
        },
        PHASE,
      );

      scenario(
        'at the right edge, the submenu flips to the other side of its trigger item',
        async ({ mount, keyboard }) => {
          const mounted = await mountTree(mount, { isAtEdge: true });
          await openShare(mounted, keyboard);
          const share = rect(item(mounted, 'share'));
          const popup = rect(submenu(mounted, 'share'));
          expectNear(popup.right, share.left - 4, 'right');
          expectNear(popup.top, share.top, 'top');
          expect(submenu(mounted, 'share').getAttribute('data-placement')).toBe(
            'left',
          );
        },
        PHASE,
      );
    });

    group('submenus: state and render counts', () => {
      scenario(
        'opening, moving through and closing submenus by keys, hover and presses never re-render the owner',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mountTree(mount);
          const renders = mounted.renderCount();
          await openShare(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowLeft');
          await expect.poll(() => focused(mounted)).toBe('share');
          // Hover opens Move's, a press moves focus in, and hover, focus
          // no longer visible, moves it on.
          await pointer.move(item(mounted, 'move'));
          await expect.poll(() => isShown(submenu(mounted, 'move'))).toBe(true);
          expect(focused(mounted)).toBe('share');
          await pointer.click(item(mounted, 'move'));
          await expect.poll(() => focused(mounted)).toBe('inbox');
          await pointer.move(item(mounted, 'folder'));
          await expect.poll(() => focused(mounted)).toBe('folder');
          await keyboard.press('Escape');
          await expect.poll(() => focused(mounted)).toBe('move');
          expect(mounted.state()).toMatchObject({
            isOpen: true,
            focusedKey: 'move',
          });
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });

    group('submenus: spoken output', () => {
      scenario(
        'reads the trigger item as having a menu, and the open submenu by its trigger item',
        async ({ mount, keyboard, spoken }) => {
          const mounted = await mountTree(mount);
          await openRoot(mounted, keyboard);
          let phrases = await spoken();
          expect(
            phrases.some((phrase) =>
              phrase.startsWith(
                'menuitem, Share, not expanded, has popup menu, ',
              ),
            ),
          ).toBe(true);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowRight');
          await expect.poll(() => focused(mounted)).toBe('email');
          phrases = await spoken();
          expect(phrases).toContain('menu, Share, orientated vertically');
          expect(phrases).toContain('menuitem, Email, position 1, set size 3');
          expect(
            phrases.some((phrase) =>
              phrase.startsWith('menuitem, Share, 1 control, expanded, '),
            ),
          ).toBe(true);
        },
        PHASE,
      );
    });

    group('submenus: agent bridge', () => {
      scenario(
        'activate on a trigger item opens its submenu, which an agent sees as a menu of its own and runs an item in',
        async ({ mount }) => {
          const mounted = await mountTree(mount);
          await mounted.call('open');
          await expect.poll(() => isShown(rootPopup(mounted))).toBe(true);
          const agent = createAgent();
          const entries = () =>
            agent
              .snapshot()
              .filter((entry) => entry.component === 'menu' && !entry.offPage);
          const root = entries().find((entry) => entry.label === 'Actions')!;
          expect(root).toBeDefined();
          await agent.act({
            steps: [{ ref: root.ref, action: 'activate', args: ['share'] }],
          });
          await expect
            .poll(() => isShown(submenu(mounted, 'share')))
            .toBe(true);
          const share = entries().find((entry) => entry.label === 'Share')!;
          expect(share).toMatchObject({
            component: 'menu',
            open: true,
            items: [
              { value: 'email', label: 'Email' },
              { value: 'copy-link', label: 'Copy link' },
              { value: 'embed', label: 'Embed' },
            ],
          });
          await agent.act({
            steps: [{ ref: share.ref, action: 'activate', args: ['embed'] }],
          });
          await allClosed(mounted);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );
    });
  },
);
