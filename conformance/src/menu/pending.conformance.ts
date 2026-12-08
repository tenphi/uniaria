/**
 * Menu's pending actions, step 4 of the Menu spec's Phases (owner,
 * 2026-12-08, #362; decision D1): an item whose action waits is pending,
 * the menu stays open until the wait resolves and then closes by its rules,
 * only if it stayed open since the item ran; a rejection keeps it open.
 * Also the pending item's attributes, refusing it again, the announcement,
 * spoken output, render counts and the agent bridge. MenuList's own suite
 * covers the list on its own (`../menu-list/pending.conformance.ts`).
 *
 * Phase 25. Scenarios pass the consumer's handler as `onAction`: React and
 * Vue pass it as the callback, and custom elements call it from an
 * `action` listener with the event as its details, handing a Promise it
 * returns to `event.waitUntil()`, as their consumers do.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h } from '@uniaria/testing';
import type { KeyboardInput, Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  ACTIONS,
  IDLE_ITEM,
  ITEM_STYLE,
  PENDING_ITEM,
  VIEW,
  activeElement,
  deferred,
  details,
  focusedItem,
  heardOf,
  itemMarkup,
  itemPart,
  pause,
  pendingAttributes,
} from './fixtures';
import type { MenuItem, MenuProps, MenuState } from './types';

type MountedMenu = Mounted<MenuProps, MenuState>;

const PHASE = { phase: 25 } as const;

const COMPONENT = 'menu';

const EVENTS = ['action', 'valueChange', 'openChange', 'dismiss'];

/**
 * Fixed places, as in Menu's suite: the trigger 120×30 at (150, 30); the
 * popup 160px wide, 4px below it, its items 24px tall; `#after` below.
 */
const LAYOUT = h(
  'style',
  null,
  `.mc-trigger { position: fixed; left: 150px; top: 30px; width: 120px; height: 30px; margin: 0; padding: 0 }
   .mc-pop { width: 160px; margin: 4px 0 0; padding: 0; border: 0 }
   .mc-after { position: fixed; left: 0; top: 400px; width: 100px }`,
);

/** A menu "Actions": its trigger, then the popup with the list; `#after` after it. */
function menu(items: readonly MenuItem[] = ACTIONS): TemplateNode[] {
  return [
    LAYOUT,
    ITEM_STYLE,
    h('button', { part: 'trigger', class: 'mc-trigger' }, 'Actions'),
    h(
      'div',
      { part: 'root', class: 'mc-pop' },
      h('div', { part: 'list', class: 'mc-list' }, ...itemMarkup(items)),
    ),
    h('input', { id: 'after', class: 'mc-after', 'aria-label': 'After' }),
  ];
}

const item = (mounted: MountedMenu, key: string) =>
  itemPart(mounted, COMPONENT, 'item', key);
const focused = (mounted: MountedMenu) => focusedItem(mounted, COMPONENT);
const actions = (mounted: MountedMenu) => details(mounted, 'action');
const opens = (mounted: MountedMenu) => details(mounted, 'openChange');
const pendingKeys = (mounted: MountedMenu) => mounted.state().pendingKeys;

function trigger(mounted: MountedMenu): HTMLButtonElement {
  return mounted.part('trigger') as HTMLButtonElement;
}

/** The popup is in the top layer. */
function isShown(mounted: MountedMenu): boolean {
  return mounted.part('root').matches(':popover-open');
}

/** Open: the trigger says so and the popup is shown. */
function isOpen(mounted: MountedMenu): boolean {
  return (
    trigger(mounted).getAttribute('aria-expanded') === 'true' &&
    isShown(mounted)
  );
}

/** Waits until the popup has finished closing. */
async function closed(mounted: MountedMenu): Promise<void> {
  await expect.poll(() => isShown(mounted)).toBe(false);
  expect(trigger(mounted).getAttribute('aria-expanded')).toBe('false');
}

/** Waits until the menu has closed and focus is back on the trigger. */
async function closedOnTrigger(mounted: MountedMenu): Promise<void> {
  await closed(mounted);
  await expect.poll(() => activeElement(mounted)).toBe(trigger(mounted));
}

/** Focuses the trigger and opens the menu with Enter. */
async function openWith(
  mounted: MountedMenu,
  keyboard: KeyboardInput,
): Promise<void> {
  trigger(mounted).focus();
  await keyboard.press('Enter');
  await expect.poll(() => isOpen(mounted)).toBe(true);
}

/** Still open a while after the last input, so nothing is about to close it. */
async function staysOpen(mounted: MountedMenu): Promise<void> {
  await pause(100);
  expect(isOpen(mounted)).toBe(true);
}

export const menuPendingConformance = defineConformance<MenuProps, MenuState>(
  COMPONENT,
  ({ scenario, group }) => {
    group('waiting', () => {
      scenario(
        'an action that returns a Promise keeps the menu open, the item pending with focus on it; resolving closes the menu and returns focus to the trigger',
        async ({ mount, keyboard }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, onAction: () => work.promise },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Enter');
          expect(actions(mounted)).toEqual(['duplicate']);
          await staysOpen(mounted);
          const duplicate = item(mounted, 'duplicate');
          expect(pendingAttributes(duplicate)).toEqual(PENDING_ITEM);
          expect(pendingAttributes(item(mounted, 'rename'))).toEqual(IDLE_ITEM);
          expect(pendingKeys(mounted)).toEqual(['duplicate']);
          expect(focused(mounted)).toBe('duplicate');
          // The arrows still reach it, as a disabled item.
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowUp');
          expect(focused(mounted)).toBe('duplicate');
          expect(opens(mounted)).toEqual([true]);

          work.resolve();
          await closedOnTrigger(mounted);
          expect(pendingAttributes(duplicate)).toEqual(IDLE_ITEM);
          expect(pendingKeys(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false]);
          expect(details(mounted, 'dismiss')).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a pending item runs nothing again, from a press, Enter or Space, and shows no data-pressed; other items still run',
        async ({ mount, keyboard, pointer }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: {
              items: ACTIONS,
              shouldCloseOnSelect: false,
              onAction: (key) => (key === 'rename' ? work.promise : undefined),
            },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          const rename = item(mounted, 'rename');
          await pointer.click(rename);
          await expect.poll(() => actions(mounted)).toEqual(['rename']);
          expect(pendingAttributes(rename)).toEqual(PENDING_ITEM);

          await pointer.down(rename);
          expect(rename.hasAttribute('data-pressed')).toBe(false);
          await pointer.up();
          rename.focus();
          await keyboard.press('Enter');
          await keyboard.press('Space');
          await pause(100);
          expect(actions(mounted)).toEqual(['rename']);

          await keyboard.press('ArrowDown');
          await keyboard.press('Enter');
          expect(actions(mounted)).toEqual(['rename', 'duplicate']);
          expect(pendingKeys(mounted)).toEqual(['rename']);
          await staysOpen(mounted);

          work.resolve();
          await expect.poll(() => pendingKeys(mounted)).toEqual([]);
          await staysOpen(mounted);
          await keyboard.press('ArrowUp');
          await keyboard.press('Enter');
          expect(actions(mounted)).toEqual(['rename', 'duplicate', 'rename']);
        },
        PHASE,
      );

      scenario(
        'a rejection ends pending and keeps the menu open, so the item can run again',
        async ({ mount, keyboard }) => {
          let work = deferred();
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, onAction: () => work.promise },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          expect(pendingKeys(mounted)).toEqual(['rename']);

          const failed = work;
          work = deferred();
          failed.reject(new Error('Offline'));
          await expect.poll(() => pendingKeys(mounted)).toEqual([]);
          await staysOpen(mounted);
          expect(pendingAttributes(item(mounted, 'rename'))).toEqual(IDLE_ITEM);
          expect(focused(mounted)).toBe('rename');

          await keyboard.press('Enter');
          expect(actions(mounted)).toEqual(['rename', 'rename']);
          expect(pendingKeys(mounted)).toEqual(['rename']);
          work.resolve();
          await closedOnTrigger(mounted);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'a checkable item waits after its valueChange: the menu stays open until the action resolves',
        async ({ mount, keyboard }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(VIEW),
            props: { items: VIEW, onAction: () => work.promise },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('hidden');
          // Enter checks a checkbox item and closes the menu (Closing).
          await keyboard.press('Enter');
          expect(
            mounted
              .eventNames()
              .filter((name) => name === 'valueChange' || name === 'action'),
          ).toEqual(['valueChange', 'action']);
          expect(mounted.state().value).toEqual(['hidden']);
          expect(pendingKeys(mounted)).toEqual(['hidden']);
          expect(pendingAttributes(item(mounted, 'hidden'))).toEqual(
            PENDING_ITEM,
          );
          await staysOpen(mounted);

          work.resolve();
          await closedOnTrigger(mounted);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );
    });

    group('closing', () => {
      scenario(
        'shouldCloseOnSelect false keeps the menu open after the action resolves',
        async ({ mount, keyboard }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: {
              items: ACTIONS,
              shouldCloseOnSelect: false,
              onAction: () => work.promise,
            },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          expect(pendingKeys(mounted)).toEqual(['rename']);
          work.resolve();
          await expect.poll(() => pendingKeys(mounted)).toEqual([]);
          await staysOpen(mounted);
          expect(opens(mounted)).toEqual([true]);
        },
        PHASE,
      );

      scenario(
        'shouldCloseOnSelect true closes after Space on a checkable item once its action resolves',
        async ({ mount, keyboard }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(VIEW),
            props: {
              items: VIEW,
              shouldCloseOnSelect: true,
              onAction: () => work.promise,
            },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          expect(mounted.state().value).toEqual(['date']);
          expect(pendingKeys(mounted)).toEqual(['date']);
          await staysOpen(mounted);
          work.resolve();
          await closedOnTrigger(mounted);
        },
        PHASE,
      );

      scenario(
        'Escape still closes the menu while an item is pending; the item stays pending until it settles, which closes nothing',
        async ({ mount, keyboard }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, onAction: () => work.promise },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          expect(pendingKeys(mounted)).toEqual(['rename']);
          await keyboard.press('Escape');
          await closedOnTrigger(mounted);
          expect(pendingKeys(mounted)).toEqual(['rename']);
          expect(pendingAttributes(item(mounted, 'rename'))).toEqual(
            PENDING_ITEM,
          );

          work.resolve();
          await expect.poll(() => pendingKeys(mounted)).toEqual([]);
          await pause(100);
          expect(opens(mounted)).toEqual([true, false]);
          expect(activeElement(mounted)).toBe(trigger(mounted));
        },
        PHASE,
      );

      scenario(
        'another item that closes the menu still closes it while one is pending',
        async ({ mount, pointer }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: {
              items: ACTIONS,
              onAction: (key) => (key === 'rename' ? work.promise : undefined),
            },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(item(mounted, 'rename'));
          await expect.poll(() => pendingKeys(mounted)).toEqual(['rename']);
          await staysOpen(mounted);
          await pointer.click(item(mounted, 'move'));
          await expect.poll(() => actions(mounted)).toEqual(['rename', 'move']);
          await closed(mounted);
          expect(pendingKeys(mounted)).toEqual(['rename']);

          work.resolve();
          await expect.poll(() => pendingKeys(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'closed and opened again meanwhile, the menu stays open when the action resolves',
        async ({ mount, keyboard }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, onAction: () => work.promise },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          await keyboard.press('Escape');
          await closedOnTrigger(mounted);
          await openWith(mounted, keyboard);
          expect(pendingKeys(mounted)).toEqual(['rename']);
          expect(pendingAttributes(item(mounted, 'rename'))).toEqual(
            PENDING_ITEM,
          );

          work.resolve();
          await expect.poll(() => pendingKeys(mounted)).toEqual([]);
          await staysOpen(mounted);
          expect(opens(mounted)).toEqual([true, false, true]);
        },
        PHASE,
      );
    });

    group('announcement, renders and spoken output', () => {
      scenario(
        'once an item has been pending for a second, pendingAnnouncement is said politely, once',
        async ({ mount, keyboard, listen }) => {
          const heard = await listen();
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: {
              items: ACTIONS,
              pendingAnnouncement: 'Renaming the file',
              onAction: () => work.promise,
            },
          });
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          await pause(600);
          expect(await heardOf(heard, 'Renaming the file')).toEqual([]);
          await expect
            .poll(() => heardOf(heard, 'Renaming the file'), {
              timeout: 2000,
            })
            .toEqual(['polite: Renaming the file']);
          work.resolve();
          await closed(mounted);
          await pause(500);
          expect(await heardOf(heard, 'Renaming the file')).toEqual([
            'polite: Renaming the file',
          ]);
        },
        PHASE,
      );

      scenario(
        'an item going pending and back renders the owner zero times',
        async ({ mount, keyboard }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, onAction: () => work.promise },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          expect(pendingKeys(mounted)).toEqual(['rename']);
          work.resolve();
          await closedOnTrigger(mounted);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'reads a pending item as busy and disabled',
        async ({ mount, keyboard, spoken }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, onAction: () => work.promise },
          });
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          expect(pendingKeys(mounted)).toEqual(['rename']);
          const phrases = await spoken();
          expect(
            phrases.some((phrase) =>
              phrase.startsWith('menuitem, Rename, busy, disabled'),
            ),
          ).toBe(true);
          expect(phrases).toContain(
            'menuitem, Duplicate, position 2, set size 5',
          );
          work.resolve();
        },
        PHASE,
      );
    });

    group('agent bridge', () => {
      scenario(
        'activate on a closed menu makes a waiting item pending without waiting for it or opening the menu, and refuses the item while it is pending',
        async ({ mount }) => {
          const work = deferred();
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, onAction: () => work.promise },
            events: EVENTS,
          });
          const ran = await createAgent().act({
            steps: [{ ref: 'Actions', action: 'activate', args: ['Rename'] }],
          });
          expect(ran.error).toBeUndefined();
          expect(ran.ok).toBe(true);
          expect(actions(mounted)).toEqual(['rename']);
          expect(pendingKeys(mounted)).toEqual(['rename']);

          const refused = await createAgent().act({
            steps: [{ ref: 'Actions', action: 'activate', args: ['Rename'] }],
          });
          expect(refused.ok).toBe(false);
          expect(actions(mounted)).toEqual(['rename']);

          work.resolve();
          await expect.poll(() => pendingKeys(mounted)).toEqual([]);
          await pause(100);
          expect(isShown(mounted)).toBe(false);
          expect(opens(mounted)).toEqual([]);
        },
        PHASE,
      );
    });
  },
);
