/**
 * MenuList's pending items, from the Menu spec's Pending actions (owner,
 * 2026-12-08, #362; decision D1): a standalone list has the same pending
 * items and announcement as a menu, and no popup to keep open. Menu's
 * suite covers the popup (`../menu/pending.conformance.ts`).
 *
 * Phase 25. Scenarios pass the consumer's handler as `onAction`: React and
 * Vue pass it as the callback, and custom elements call it from an
 * `action` listener with the event as its details, handing a Promise it
 * returns to `event.waitUntil()`, as their consumers do.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  ACTIONS,
  IDLE_ITEM,
  ITEM_STYLE,
  PENDING_ITEM,
  deferred,
  details,
  focusedItem,
  heardOf,
  itemMarkup,
  itemPart,
  pause,
  pendingAttributes,
} from '../menu/fixtures';
import type { Deferred } from '../menu/fixtures';
import type { MenuListProps, MenuListState } from '../menu/types';

type MountedList = Mounted<MenuListProps, MenuListState>;

const PHASE = { phase: 25 } as const;

const EVENTS = ['action', 'valueChange'];

const COMPONENT = 'menu-list';

/** A menu list named "Actions" by an element outside it, between two fields. */
function list(): TemplateNode[] {
  return [
    ITEM_STYLE,
    h('input', { id: 'before', 'aria-label': 'Before' }),
    h('span', { id: 'list-name' }, 'Actions'),
    h('div', { part: 'root', class: 'mc-list' }, ...itemMarkup(ACTIONS)),
    h('input', { id: 'after', 'aria-label': 'After' }),
  ];
}

const NAMED = { labelledBy: 'list-name' } as const;

const item = (mounted: MountedList, key: string) =>
  itemPart(mounted, COMPONENT, 'item', key);
const focused = (mounted: MountedList) => focusedItem(mounted, COMPONENT);
const actions = (mounted: MountedList) => details(mounted, 'action');
const pendingKeys = (mounted: MountedList) => mounted.state().pendingKeys;

export const menuListPendingConformance = defineConformance<
  MenuListProps,
  MenuListState
>(COMPONENT, ({ scenario }) => {
  scenario(
    'an item whose action waits is pending until it settles, in pendingKeys in the order they ran; it runs nothing again, and other items run',
    async ({ mount, keyboard, pointer }) => {
      const works: Record<string, Deferred> = {
        rename: deferred(),
        move: deferred(),
      };
      const mounted = await mount({
        template: list(),
        props: {
          ...NAMED,
          items: ACTIONS,
          onAction: (key) => works[key]?.promise,
        },
        events: EVENTS,
      });
      const rename = item(mounted, 'rename');
      rename.focus();
      await keyboard.press('Enter');
      expect(pendingAttributes(rename)).toEqual(PENDING_ITEM);
      expect(focused(mounted)).toBe('rename');
      expect(rename.getAttribute('tabindex')).toBe('0');

      await keyboard.press('ArrowDown');
      await keyboard.press('ArrowDown');
      expect(focused(mounted)).toBe('move');
      await keyboard.press('Space');
      expect(pendingKeys(mounted)).toEqual(['rename', 'move']);

      await keyboard.press('Enter');
      await pointer.down(rename);
      expect(rename.hasAttribute('data-pressed')).toBe(false);
      await pointer.up();
      rename.focus();
      await keyboard.press('Space');
      expect(actions(mounted)).toEqual(['rename', 'move']);

      await keyboard.press('ArrowDown');
      expect(focused(mounted)).toBe('duplicate');
      await keyboard.press('Enter');
      expect(actions(mounted)).toEqual(['rename', 'move', 'duplicate']);
      expect(pendingAttributes(item(mounted, 'duplicate'))).toEqual(IDLE_ITEM);
      expect(pendingKeys(mounted)).toEqual(['rename', 'move']);

      works.move!.resolve();
      await expect.poll(() => pendingKeys(mounted)).toEqual(['rename']);
      expect(pendingAttributes(item(mounted, 'move'))).toEqual(IDLE_ITEM);
      works.rename!.reject(new Error('Offline'));
      await expect.poll(() => pendingKeys(mounted)).toEqual([]);
      expect(pendingAttributes(rename)).toEqual(IDLE_ITEM);
    },
    PHASE,
  );

  scenario(
    'details.waitUntil() keeps the item pending as a returned Promise does',
    async ({ mount, keyboard }) => {
      const work = deferred();
      const sources: string[] = [];
      const mounted = await mount({
        template: list(),
        props: {
          ...NAMED,
          items: ACTIONS,
          onAction: (_key, details) => {
            sources.push(details.source);
            details.waitUntil(work.promise);
          },
        },
        events: EVENTS,
      });
      item(mounted, 'archive').focus();
      await keyboard.press('Enter');
      expect(sources).toEqual(['keyboard']);
      expect(pendingKeys(mounted)).toEqual(['archive']);
      work.resolve();
      await expect.poll(() => pendingKeys(mounted)).toEqual([]);
    },
    PHASE,
  );

  // Each scenario says its own text, so a late announcement from another
  // can't count.
  scenario(
    'once any item has been pending for a second, "Loading" is said politely, once',
    async ({ mount, keyboard, listen }) => {
      const heard = await listen();
      const work = deferred();
      const mounted = await mount({
        template: list(),
        props: { ...NAMED, items: ACTIONS, onAction: () => work.promise },
      });
      item(mounted, 'rename').focus();
      await keyboard.press('Enter');
      await pause(300);
      await keyboard.press('ArrowDown');
      await keyboard.press('Enter');
      expect(pendingKeys(mounted)).toEqual(['rename', 'duplicate']);
      await expect
        .poll(() => heardOf(heard, 'Loading'), { timeout: 2000 })
        .toEqual(['polite: Loading']);
      await pause(1500);
      work.resolve();
      await expect.poll(() => pendingKeys(mounted)).toEqual([]);
      await pause(500);
      expect(await heard()).toEqual(['polite: Loading']);
    },
    PHASE,
  );

  scenario(
    'an empty pendingAnnouncement says nothing',
    async ({ mount, keyboard, listen }) => {
      const heard = await listen();
      const work = deferred();
      const mounted = await mount({
        template: list(),
        props: {
          ...NAMED,
          items: ACTIONS,
          pendingAnnouncement: '',
          onAction: () => work.promise,
        },
      });
      item(mounted, 'rename').focus();
      await keyboard.press('Enter');
      expect(pendingKeys(mounted)).toEqual(['rename']);
      await pause(1600);
      expect(await heard()).toEqual([]);
      work.resolve();
    },
    PHASE,
  );

  scenario(
    'reads a pending item as busy and disabled',
    async ({ mount, keyboard, spoken }) => {
      const work = deferred();
      const mounted = await mount({
        template: list(),
        props: { ...NAMED, items: ACTIONS, onAction: () => work.promise },
      });
      item(mounted, 'rename').focus();
      await keyboard.press('Enter');
      expect(pendingKeys(mounted)).toEqual(['rename']);
      const phrases = await spoken();
      expect(
        phrases.some((phrase) =>
          phrase.startsWith('menuitem, Rename, busy, disabled'),
        ),
      ).toBe(true);
      work.resolve();
    },
    PHASE,
  );
});
