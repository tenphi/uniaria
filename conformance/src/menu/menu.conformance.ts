/**
 * Menu conformance, from the Menu spec approved by @tenphi on 2026-12-07
 * (`packages/core/src/components/menu/spec.md`), step 1 of its Phases: a
 * button that opens MenuList in a modal popup. The trigger's
 * `aria-haspopup="menu"` and the popup's `role="presentation"`; opening by
 * keys, by a press start and by touch, always with focus on an item; press,
 * drag and release; running items and closing after them by React Aria's
 * rules, or `shouldCloseOnSelect`; links; Escape, Tab and presses outside,
 * which reach nothing else unless `shouldBlockOutsidePress` lets them
 * through; long press mode; hover; the actions; focus returned a task
 * later, unless an action moved it, also in its own handler while the menu
 * is open; public state, render counts, spoken
 * output and the agent bridge. MenuList's suite covers the list on its own.
 *
 * Phase 17. Every scenario here is skipped until the implementation raises
 * the adapters to it. Press, drag and release onto a link (#321) is phase
 * 18, with the context menus, since phase 17's implementation fails it.
 * `pendingKeys` joined the public state on 2026-12-08 (owner, #362): the
 * exact public-state scenario is phase 25, with the pending actions.
 *
 * Every scenario passes `items`; reading them from markup is the element's
 * own test. The trigger is a button, which WebKit's Tab skips, so keyboard
 * scenarios focus it by script.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested } from '@uniaria/testing';
import type {
  KeyboardInput,
  Mounted,
  PointerInput,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import { HELD_EXIT, expectExitInState } from '../exit';
import {
  ACTIONS,
  ITEM_STYLE,
  LINKS,
  VIEW,
  activeElement,
  byId,
  chord,
  details,
  focusedItem,
  itemMarkup,
  itemPart,
  pause,
  referencedText,
  watchKeys,
  watchLinkClicks,
} from './fixtures';
import type { ItemMarkupOptions } from './fixtures';
import type { MenuItem, MenuProps, MenuState } from './types';

type MountedMenu = Mounted<MenuProps, MenuState>;

interface Inputs {
  readonly keyboard: KeyboardInput;
  readonly pointer: PointerInput;
}

const PHASE = { phase: 17 } as const;
/** Tab in one whose `isOpen` the app holds (#763). */
const HELD = { phase: 87 } as const;
/** One the app opens over a modal popover (#772). */
const OVER = { phase: 88 } as const;
/** `isExiting` in the public state (#643). */
const EXITING = { phase: 70 } as const;
/** Scenarios phase 17's implementation fails, written with step 2. */
const FIXED = { phase: 18 } as const;
const TOUCH = { phase: 17, needs: ['touch'] } as const;

const COMPONENT = 'menu';

const EVENTS = ['action', 'valueChange', 'openChange', 'dismiss', 'press'];

/** The long press description (spec, Pointer and touch). */
const LONG_PRESS_TEXT = 'Long press or press Alt + ArrowDown to open menu';

/**
 * Fixed places: the trigger 120×30 at (150, 30); the popup 160px wide, 4px
 * below it, its items 24px tall; `#before` above-left and `#after` and
 * `#other` below, so nothing a scenario presses is covered.
 */
const LAYOUT = h(
  'style',
  null,
  `.mc-before { position: fixed; left: 0; top: 0; width: 100px }
   .mc-trigger { position: fixed; left: 150px; top: 30px; width: 120px; height: 30px; margin: 0; padding: 0 }
   .mc-pop { width: 160px; margin: 4px 0 0; padding: 0; border: 0 }
   .mc-pop p, .mc-pop header, .mc-pop footer { margin: 0; height: 20px }
   .mc-over { margin-top: -40px }
   .mc-after { position: fixed; left: 0; top: 400px; width: 100px }
   .mc-other { position: fixed; left: 0; top: 440px }`,
);

interface MenuOptions extends ItemMarkupOptions {
  readonly items?: readonly MenuItem[];
  /** Render the header and footer parts around the list. */
  readonly hasHeader?: boolean;
  /** Attributes the consumer puts on the trigger. */
  readonly triggerAttributes?: Readonly<Record<string, string>>;
  /** Extra classes on the popup. */
  readonly popupClass?: string;
}

/**
 * A menu "Actions": its trigger, then the popup with the list and the
 * empty part; `#before` before it, `#after` and `#other` after it.
 */
function menu({
  items = ACTIONS,
  hasHeader = false,
  triggerAttributes = {},
  popupClass = '',
  ...markup
}: MenuOptions = {}): TemplateNode[] {
  return [
    LAYOUT,
    ITEM_STYLE,
    h('input', { id: 'before', class: 'mc-before', 'aria-label': 'Before' }),
    h(
      'button',
      { part: 'trigger', class: 'mc-trigger', ...triggerAttributes },
      'Actions',
    ),
    h(
      'div',
      { part: 'root', class: `mc-pop ${popupClass}`.trim() },
      ...(hasHeader ? [h('header', { part: 'header' }, 'Edit')] : []),
      h(
        'div',
        { part: 'list', class: 'mc-list' },
        ...itemMarkup(items, markup),
      ),
      h('p', { part: 'empty' }, 'No actions'),
      ...(hasHeader ? [h('footer', { part: 'footer' }, 'Manage')] : []),
    ),
    h('input', { id: 'after', class: 'mc-after', 'aria-label': 'After' }),
    h('button', { id: 'other', class: 'mc-other' }, 'Other'),
  ];
}

const item = (mounted: MountedMenu, key: string) =>
  itemPart(mounted, COMPONENT, 'item', key);
const focused = (mounted: MountedMenu) => focusedItem(mounted, COMPONENT);
const actions = (mounted: MountedMenu) => details(mounted, 'action');
const changes = (mounted: MountedMenu) => details(mounted, 'valueChange');
const opens = (mounted: MountedMenu) => details(mounted, 'openChange');
const dismissals = (mounted: MountedMenu) => details(mounted, 'dismiss');
const presses = (mounted: MountedMenu) => details(mounted, 'press');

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

/** Focuses the trigger and opens the menu with `key`. */
async function openWith(
  mounted: MountedMenu,
  keyboard: KeyboardInput,
  key = 'Enter',
): Promise<void> {
  trigger(mounted).focus();
  await keyboard.press(key);
  await expect.poll(() => isOpen(mounted)).toBe(true);
}

/** Every event of a press, from the pointer going down to the browser's menu. */
const PRESS_EVENTS = [
  'pointerdown',
  'mousedown',
  'pointerup',
  'mouseup',
  'click',
  'auxclick',
  'contextmenu',
];

/** The press events that reach `target` from now on, by type. */
function heard(target: EventTarget): string[] {
  const types: string[] = [];
  for (const type of PRESS_EVENTS) {
    target.addEventListener(type, (event) => types.push(event.type));
  }
  return types;
}

/** A state attribute is on each named part, or on none. */
function expectOnParts(
  mounted: MountedMenu,
  names: readonly string[],
  attribute: string,
  isPresent: boolean,
): void {
  for (const name of names) {
    expect(
      mounted.part(name).hasAttribute(attribute),
      `${attribute} on ${name}`,
    ).toBe(isPresent);
  }
}

export const menuConformance = defineConformance<MenuProps, MenuState>(
  COMPONENT,
  ({ scenario, group }) => {
    group('anatomy', () => {
      scenario(
        'the trigger is a button with a menu popup, not expanded and controlling nothing while closed',
        async ({ mount }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
          });
          const button = trigger(mounted);
          expect(button.getAttribute('type')).toBe('button');
          expect(button.id).not.toBe('');
          expect(button.getAttribute('aria-haspopup')).toBe('menu');
          expect(button.getAttribute('aria-expanded')).toBe('false');
          for (const name of ['aria-controls', 'aria-describedby']) {
            expect(button.hasAttribute(name), name).toBe(false);
          }
          for (const name of ['data-open', 'data-entering', 'data-exiting']) {
            expectOnParts(mounted, ['trigger', 'root', 'list'], name, false);
          }
          expect(isShown(mounted)).toBe(false);
        },
        PHASE,
      );

      scenario(
        'the popup is a manual popover with role presentation and no tabindex or name; the list in it is the menu, named by the trigger',
        async ({ mount }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
          });
          const root = mounted.part('root');
          expect(root.getAttribute('popover')).toBe('manual');
          expect(root.getAttribute('role')).toBe('presentation');
          expect(root.id).not.toBe('');
          for (const name of [
            'tabindex',
            'aria-label',
            'aria-labelledby',
            'aria-describedby',
            'aria-modal',
          ]) {
            expect(root.hasAttribute(name), name).toBe(false);
          }
          const list = mounted.part('list');
          expect(list.getAttribute('role')).toBe('menu');
          expect(list.id).not.toBe('');
          expect(list.getAttribute('aria-labelledby')).toBe(
            trigger(mounted).id,
          );
          expect(list.getAttribute('aria-orientation')).toBe('vertical');
          expect(list.getAttribute('tabindex')).toBe('-1');
          expect(
            mounted.parts('item').map((each) => each.getAttribute('role')),
          ).toEqual(Array(5).fill('menuitem'));
          expect(mounted.part('empty').hidden).toBe(true);
        },
        PHASE,
      );

      scenario(
        'an aria-haspopup the consumer set on the trigger is kept',
        async ({ mount }) => {
          const mounted = await mount({
            template: menu({
              triggerAttributes: { 'aria-haspopup': 'dialog' },
            }),
            props: { items: ACTIONS },
          });
          expect(trigger(mounted).getAttribute('aria-haspopup')).toBe('dialog');
        },
        PHASE,
      );

      scenario(
        'while open, the trigger is expanded and controls the list, and every part is open',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu({ hasHeader: true }),
            props: { items: ACTIONS },
          });
          const parts = ['trigger', 'root', 'header', 'list', 'footer'];
          await openWith(mounted, keyboard);
          const button = trigger(mounted);
          expect(button.getAttribute('aria-controls')).toBe(
            mounted.part('list').id,
          );
          expectOnParts(mounted, parts, 'data-open', true);
          expect(mounted.part('header').hasAttribute('role')).toBe(false);
          await keyboard.press('Escape');
          await closed(mounted);
          expect(button.hasAttribute('aria-controls')).toBe(false);
          expectOnParts(mounted, parts, 'data-open', false);
        },
        PHASE,
      );
    });

    group('opening by keys', () => {
      for (const key of ['Enter', 'Space', 'ArrowDown']) {
        scenario(
          `${key} on the trigger opens the menu with visible focus on the first enabled item`,
          async ({ mount, keyboard }) => {
            const mounted = await mount({
              template: menu(),
              props: { items: ACTIONS, disabledKeys: ['rename'] },
              events: EVENTS,
            });
            const keys = watchKeys(mounted);
            await openWith(mounted, keyboard, key);
            keys.stop();
            expect(keys.prevented[key === 'Space' ? ' ' : key]).toBe(true);
            await expect.poll(() => focused(mounted)).toBe('duplicate');
            expect(
              item(mounted, 'duplicate').hasAttribute('data-focus-visible'),
            ).toBe(true);
            expect(opens(mounted)).toEqual([true]);
            expect(actions(mounted)).toEqual([]);
          },
          PHASE,
        );
      }

      scenario(
        'ArrowUp on the trigger opens the menu on the last enabled item',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await openWith(mounted, keyboard, 'ArrowUp');
          await expect.poll(() => focused(mounted)).toBe('archive');
          expect(opens(mounted)).toEqual([true]);
        },
        PHASE,
      );

      scenario(
        'with no enabled item, the first item takes focus',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: {
              items: ACTIONS,
              disabledKeys: ['rename', 'duplicate', 'move', 'archive'],
            },
          });
          await openWith(mounted, keyboard, 'ArrowUp');
          await expect.poll(() => focused(mounted)).toBe('rename');
        },
        PHASE,
      );

      scenario(
        'with no item, the list takes focus, described by the empty part',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: [] },
          });
          await openWith(mounted, keyboard);
          const list = mounted.part('list');
          await expect.poll(() => activeElement(mounted)).toBe(list);
          const empty = mounted.part('empty');
          expect(empty.hidden).toBe(false);
          expect(list.getAttribute('aria-describedby')).toBe(empty.id);
          expect(list.hasAttribute('data-empty')).toBe(true);
        },
        PHASE,
      );
    });

    group('pointer and touch', () => {
      scenario(
        'a mouse press on the trigger opens the menu on press start, focus on the first item without focus-visible, and its release leaves it open',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await pointer.down(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await pointer.up();
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          expect(opens(mounted)).toEqual([true]);
          expect(actions(mounted)).toEqual([]);
          expect(
            item(mounted, 'rename').hasAttribute('data-focus-visible'),
          ).toBe(false);
        },
        PHASE,
      );

      scenario(
        'a press on the trigger of an open menu closes it without opening it again',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(trigger(mounted));
          await closedOnTrigger(mounted);
          await pause(100);
          expect(isOpen(mounted)).toBe(false);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'press, drag and release over an item runs it and closes the menu',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await pointer.down(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.move(item(mounted, 'move'));
          expect(focused(mounted)).toBe('move');
          await pointer.up();
          await expect.poll(() => actions(mounted)).toEqual(['move']);
          await closedOnTrigger(mounted);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'an item that opens under the pointer is not run by the same press',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu({ popupClass: 'mc-over' }),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await pointer.down(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.up();
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        "a screen reader's click on the trigger opens the menu on the first item, and one on an item runs it",
        async ({ mount }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          trigger(mounted).click();
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('rename');
          item(mounted, 'archive').click();
          await expect.poll(() => actions(mounted)).toEqual(['archive']);
          await closedOnTrigger(mounted);
        },
        PHASE,
      );

      scenario(
        'a hovering mouse marks and focuses items, never a disabled one, and leaves keyboard focus where it is',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.move(item(mounted, 'archive'));
          expect(item(mounted, 'archive').hasAttribute('data-hovered')).toBe(
            true,
          );
          expect(focused(mounted)).toBe('archive');
          await pointer.move(item(mounted, 'delete'));
          expect(item(mounted, 'delete').hasAttribute('data-hovered')).toBe(
            false,
          );
          expect(focused(mounted)).toBe('archive');
          await keyboard.press('ArrowUp');
          expect(focused(mounted)).toBe('move');
          await pointer.move(item(mounted, 'rename'));
          expect(focused(mounted)).toBe('move');
          expect(mounted.eventNames()).toEqual(['openChange']);
        },
        PHASE,
      );

      scenario(
        'touch: a finger down opens nothing; the tap opens the menu on the first item',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await touch.down(trigger(mounted));
          await pause(100);
          expect(isOpen(mounted)).toBe(false);
          await touch.up();
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('rename');
        },
        TOUCH,
      );

      scenario(
        'touch: a tap on an item runs it and closes the menu',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await touch.tap(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await touch.tap(item(mounted, 'duplicate'));
          await expect.poll(() => actions(mounted)).toEqual(['duplicate']);
          await closed(mounted);
        },
        TOUCH,
      );
    });

    group('running items', () => {
      scenario(
        'Enter and Space on an action item run it, close the menu and return focus to the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Enter');
          expect(actions(mounted)).toEqual(['duplicate']);
          await closedOnTrigger(mounted);

          await openWith(mounted, keyboard);
          await keyboard.press('Space');
          expect(actions(mounted)).toEqual(['duplicate', 'rename']);
          await closedOnTrigger(mounted);
          expect(opens(mounted)).toEqual([true, false, true, false]);
          expect(changes(mounted)).toEqual([]);
          // An item closing the menu is no dismissal.
          expect(dismissals(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a press on an action item runs it on release and closes the menu',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.down(item(mounted, 'archive'));
          expect(actions(mounted)).toEqual([]);
          await pointer.up();
          await expect.poll(() => actions(mounted)).toEqual(['archive']);
          await closedOnTrigger(mounted);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'a checkbox item: Space toggles it and the menu stays open; Enter toggles it and closes',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('hidden');
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([['hidden']]);
          expect(actions(mounted)).toEqual(['hidden']);
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          expect(focused(mounted)).toBe('hidden');
          await keyboard.press('Enter');
          expect(changes(mounted)).toEqual([['hidden'], []]);
          await closedOnTrigger(mounted);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'a checkbox item stays open under a pointer press',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(item(mounted, 'extensions'));
          await expect.poll(() => changes(mounted)).toEqual([['extensions']]);
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          expect(opens(mounted)).toEqual([true]);
        },
        PHASE,
      );

      scenario(
        'a radio item: Space checks it and stays open; Enter and a press check it and close',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW, defaultValue: ['name'] },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          expect(focused(mounted)).toBe('name');
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([['date']]);
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          await keyboard.press('ArrowUp');
          await keyboard.press('Enter');
          expect(changes(mounted)).toEqual([['date'], ['name']]);
          await closedOnTrigger(mounted);

          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(item(mounted, 'date'));
          await expect.poll(() => changes(mounted)).toHaveLength(3);
          await closed(mounted);
          expect(mounted.state().value).toEqual(['date']);
          expect(actions(mounted)).toEqual(['date', 'name', 'date']);
        },
        PHASE,
      );

      scenario(
        'shouldCloseOnSelect true closes after Space on a checkable item',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW, shouldCloseOnSelect: true },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([['date']]);
          await closedOnTrigger(mounted);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'shouldCloseOnSelect false keeps the menu open after any item, from Enter or a press',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, shouldCloseOnSelect: false },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('Enter');
          await pointer.click(item(mounted, 'move'));
          await expect.poll(() => actions(mounted)).toEqual(['rename', 'move']);
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          expect(opens(mounted)).toEqual([true]);
        },
        PHASE,
      );

      scenario(
        'a disabled item runs nothing and the menu stays open',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(item(mounted, 'delete'));
          await keyboard.press('End');
          expect(focused(mounted)).toBe('delete');
          await keyboard.press('Enter');
          await keyboard.press('Space');
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          expect(mounted.eventNames()).toEqual(['openChange']);
        },
        PHASE,
      );

      scenario(
        'an action that moves focus keeps it there: closing returns no focus over it',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          const after = byId(mounted, 'after');
          const view = mounted.container.ownerDocument.defaultView!;
          const rename = item(mounted, 'rename');
          // A "Rename" that focuses a field, as the consumer's action
          // handler does: in the press's own task, after UniAria's handlers,
          // which a listener on the window follows in every adapter.
          const listening = new AbortController();
          view.addEventListener(
            'click',
            (event) => {
              if (rename.contains(event.target as Node)) after.focus();
            },
            { signal: listening.signal },
          );
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(rename);
          await expect.poll(() => actions(mounted)).toEqual(['rename']);
          await closed(mounted);
          await pause(100);
          listening.abort();
          expect(activeElement(mounted)).toBe(after);
        },
        PHASE,
      );

      for (const [how, choose] of [
        [
          'a key',
          (_mounted: MountedMenu, { keyboard }: Inputs) =>
            keyboard.press('Enter'),
        ],
        [
          'a press',
          (mounted: MountedMenu, { pointer }: Inputs) =>
            pointer.click(item(mounted, 'rename')),
        ],
      ] as const) {
        scenario(
          `an action's own handler moves focus to a field after ${how}: it stays there and the menu closes`,
          async ({ mount, keyboard, pointer }) => {
            // The menu is still open while the handler runs (#524).
            const mounted = await mount({
              template: menu(),
              props: {
                items: ACTIONS,
                onAction: () => byId(mounted, 'after').focus(),
              },
              events: EVENTS,
            });
            await openWith(mounted, keyboard);
            await expect.poll(() => focused(mounted)).toBe('rename');
            await choose(mounted, { keyboard, pointer });
            await expect.poll(() => actions(mounted)).toEqual(['rename']);
            await closed(mounted);
            // Past the task in which a menu returns focus.
            await pause(100);
            expect(activeElement(mounted)).toBe(byId(mounted, 'after'));
            expect(opens(mounted)).toEqual([true, false]);
            expect(dismissals(mounted)).toEqual([]);
          },
          PHASE,
        );
      }
    });

    group('links', () => {
      scenario(
        'a press on a link opens it through its own click, runs no action and closes the menu',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu({ items: LINKS }),
            props: { items: LINKS },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          expect(item(mounted, 'docs').getAttribute('href')).toBe('#docs');
          const links = watchLinkClicks(mounted);
          await pointer.click(item(mounted, 'docs'));
          await closed(mounted);
          links.stop();
          expect(links.clicks).toMatchObject([
            { key: 'docs', href: '#docs', wasPrevented: false },
          ]);
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'Enter on a link is left to the browser, and closes the menu',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu({ items: LINKS }),
            props: { items: LINKS },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          const keys = watchKeys(mounted);
          const links = watchLinkClicks(mounted);
          await keyboard.press('Enter');
          await closed(mounted);
          keys.stop();
          links.stop();
          expect(keys.prevented.Enter).toBe(false);
          expect(links.clicks).toMatchObject([
            { key: 'blog', href: '#blog', wasPrevented: false },
          ]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Space on a link clicks it with the modifiers held, and closes the menu',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu({ items: LINKS }),
            props: { items: LINKS },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          const links = watchLinkClicks(mounted);
          await chord(keyboard, ['Shift'], 'Space');
          await closed(mounted);
          links.stop();
          expect(links.clicks).toMatchObject([
            { key: 'docs', href: '#docs', shiftKey: true, wasPrevented: false },
          ]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'press, drag and release from the trigger onto a link clicks it once, with the modifiers held, and closes the menu',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: menu({ items: LINKS }),
            props: { items: LINKS },
            events: EVENTS,
          });
          await pointer.down(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          const links = watchLinkClicks(mounted);
          await pointer.move(item(mounted, 'docs'));
          // The browser's own click goes to what holds both the trigger and
          // the link, so the link's click is UniAria's.
          await keyboard.down('Shift');
          await pointer.up();
          await keyboard.up('Shift');
          await closed(mounted);
          await pause(100);
          links.stop();
          expect(links.clicks).toMatchObject([
            { key: 'docs', href: '#docs', shiftKey: true, wasPrevented: false },
          ]);
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false]);
        },
        FIXED,
      );
    });

    group('closing', () => {
      scenario(
        'Escape closes the menu without running an item and returns focus to the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Escape');
          await closedOnTrigger(mounted);
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false]);
          expect(dismissals(mounted)).toMatchObject([{ reason: 'escape' }]);
        },
        PHASE,
      );

      scenario(
        'Tab closes without running an item and moves on from the trigger; Shift+Tab to before it',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.tab();
          await closed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(byId(mounted, 'after'));

          await openWith(mounted, keyboard);
          await keyboard.tab({ isBackward: true });
          await closed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(byId(mounted, 'before'));
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false, true, false]);
        },
        PHASE,
      );

      scenario(
        'an app that holds isOpen and answers Tab later: focus waits in the menu, then moves on; Shift+Tab to before the trigger',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, isOpen: false },
            events: EVENTS,
          });
          for (const [isBackward, id] of [
            [false, 'after'],
            [true, 'before'],
          ] as const) {
            trigger(mounted).focus();
            await keyboard.press('Enter');
            await mounted.setProps({ isOpen: true });
            await expect.poll(() => focused(mounted)).toBe('rename');
            await keyboard.tab({ isBackward });
            expect(isOpen(mounted)).toBe(true);
            expect(focused(mounted)).toBe('rename');
            await mounted.setProps({ isOpen: false });
            await closed(mounted);
            await expect
              .poll(() => activeElement(mounted))
              .toBe(byId(mounted, id));
          }
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false, true, false]);
        },
        HELD,
      );

      scenario(
        'an app that refuses Tab keeps focus in the menu, and Escape gives it to the trigger then',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, isOpen: false },
            events: EVENTS,
          });
          trigger(mounted).focus();
          await mounted.setProps({ isOpen: true });
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.tab();
          await pause(100);
          expect(isOpen(mounted)).toBe(true);
          expect(focused(mounted)).toBe('rename');
          await keyboard.press('Escape');
          expect(opens(mounted)).toEqual([false, false]);
          await mounted.setProps({ isOpen: false });
          await closed(mounted);
          await expect
            .poll(() => activeElement(mounted))
            .toBe(trigger(mounted));
        },
        HELD,
      );

      for (const [how, key] of [
        ['Escape', 'Escape'],
        ['the app', null],
      ] as const) {
        scenario(
          `a menu the app opens over a modal popover, closed by ${how}: focus goes back to where it was in the popover`,
          async ({ mount, keyboard }) => {
            const mounted = await mount({
              template: [
                ...menu(),
                nested(
                  'popover',
                  { labelledBy: 'filters' },
                  h('button', { part: 'trigger', id: 'filters' }, 'Filters'),
                  h(
                    'div',
                    { part: 'root' },
                    h('button', { id: 'first' }, 'First'),
                    h('button', { id: 'second' }, 'Second'),
                  ),
                ),
              ],
              props: { items: ACTIONS, isOpen: false },
              events: EVENTS,
            });
            const second = byId(mounted, 'second');
            byId(mounted, 'filters').focus();
            await keyboard.press('Enter');
            await expect
              .poll(() => second.matches(':popover-open *'))
              .toBe(true);
            // Not its first place, where it would put focus by itself.
            await expect
              .poll(() =>
                second.closest('[popover]')!.contains(activeElement(mounted)),
              )
              .toBe(true);
            second.focus();

            await mounted.setProps({ isOpen: true });
            await expect.poll(() => focused(mounted)).toBe('rename');
            if (key) {
              await keyboard.press(key);
              expect(opens(mounted)).toEqual([false]);
            }
            await mounted.setProps({ isOpen: false });
            await closed(mounted);
            await expect.poll(() => activeElement(mounted)).toBe(second);
            expect(second.matches(':popover-open *')).toBe(true);
          },
          OVER,
        );
      }

      scenario(
        'a press outside closes the menu and reaches nothing else; focus goes back to the trigger',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          const after = byId(mounted, 'after');
          const onAfter = heard(after);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(after);
          await closedOnTrigger(mounted);
          expect(onAfter).toEqual([]);
          expect(actions(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true, false]);
          expect(dismissals(mounted)).toMatchObject([{ reason: 'outside' }]);
        },
        PHASE,
      );

      scenario(
        'a right press outside closes the menu too, reaches nothing else and opens no browser menu',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          const view = mounted.container.ownerDocument.defaultView!;
          const other = byId(mounted, 'other');
          const onOther = heard(other);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          // After UniAria's listener in the window's capture phase.
          const listening = new AbortController();
          const prevented: boolean[] = [];
          view.addEventListener(
            'contextmenu',
            (event) => prevented.push(event.defaultPrevented),
            { capture: true, signal: listening.signal },
          );
          await pointer.click(other, { button: 'right' });
          await closedOnTrigger(mounted);
          listening.abort();
          expect(prevented.every(Boolean)).toBe(true);
          expect(onOther).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'shouldBlockOutsidePress lets a press through, for every target or the ones its function returns false for',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: {
              items: ACTIONS,
              shouldBlockOutsidePress: (target: Element) =>
                target.id !== 'after',
            },
            events: EVENTS,
          });
          const after = byId(mounted, 'after');
          const other = byId(mounted, 'other');
          const onOther = heard(other);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(after);
          await closed(mounted);
          await pause(100);
          expect(activeElement(mounted)).toBe(after);

          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(other);
          await closedOnTrigger(mounted);
          expect(onOther).toEqual([]);

          await mounted.setProps({ shouldBlockOutsidePress: false });
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(other);
          await closed(mounted);
          expect(onOther).toContain('click');
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );
    });

    group('the open menu', () => {
      scenario(
        'the arrows, Home, End and typeahead move focus in the menu, disabled items included, and wrap',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('End');
          expect(focused(mounted)).toBe('delete');
          await keyboard.press('ArrowDown');
          expect(focused(mounted)).toBe('rename');
          await keyboard.press('ArrowUp');
          expect(focused(mounted)).toBe('delete');
          await keyboard.press('Home');
          expect(focused(mounted)).toBe('rename');
          await keyboard.type('ar');
          expect(focused(mounted)).toBe('archive');
          expect(isOpen(mounted)).toBe(true);
          expect(mounted.eventNames()).toEqual(['openChange']);
        },
        PHASE,
      );

      scenario(
        'a controlled menu only reports openChange, and opens on the first item when the prop says so',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, isOpen: false },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await pause(100);
          expect(opens(mounted)).toEqual([true]);
          expect(isShown(mounted)).toBe(false);
          await mounted.setProps({ isOpen: true });
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.press('Enter');
          expect(actions(mounted)).toEqual(['rename']);
          expect(opens(mounted)).toEqual([true, false]);
          expect(isOpen(mounted)).toBe(true);
          await mounted.setProps({ isOpen: false });
          await closed(mounted);
        },
        PHASE,
      );
    });

    group('long press mode', () => {
      scenario(
        "a short press runs the trigger's press and opens nothing",
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, triggerMode: 'longPress' },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await expect
            .poll(() => presses(mounted))
            .toMatchObject([{ type: 'press', pointerType: 'mouse' }]);
          await pause(100);
          expect(isOpen(mounted)).toBe(false);
          expect(opens(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'holding the trigger opens the menu on the first item, with no press',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, triggerMode: 'longPress' },
            events: EVENTS,
          });
          await pointer.down(trigger(mounted));
          await pause(200);
          expect(isOpen(mounted)).toBe(false);
          await expect
            .poll(() => isOpen(mounted), { timeout: 3000 })
            .toBe(true);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await pointer.up();
          await pause(150);
          expect(isOpen(mounted)).toBe(true);
          expect(presses(mounted)).toEqual([]);
          expect(opens(mounted)).toEqual([true]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'Enter and Space run the press; Alt+ArrowDown and Alt+ArrowUp open the menu, and ArrowDown alone does not',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, triggerMode: 'longPress' },
            events: EVENTS,
          });
          trigger(mounted).focus();
          await keyboard.press('Enter');
          await keyboard.press('Space');
          expect(presses(mounted)).toMatchObject([
            { type: 'press', pointerType: 'keyboard' },
            { type: 'press', pointerType: 'keyboard' },
          ]);
          await keyboard.press('ArrowDown');
          await pause(100);
          expect(isOpen(mounted)).toBe(false);

          await chord(keyboard, ['Alt'], 'ArrowDown');
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.press('Escape');
          await closedOnTrigger(mounted);
          await chord(keyboard, ['Alt'], 'ArrowUp');
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('archive');
          expect(presses(mounted)).toHaveLength(2);
        },
        PHASE,
      );

      scenario(
        'the trigger is described by how to open the menu, and only in long press mode',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, triggerMode: 'longPress' },
          });
          // The description is left off while the user is on a keyboard.
          await pointer.click(byId(mounted, 'before'));
          await expect
            .poll(() => referencedText(trigger(mounted), 'aria-describedby'))
            .toBe(LONG_PRESS_TEXT);
          await mounted.setProps({ triggerMode: 'press' });
          expect(trigger(mounted).hasAttribute('aria-describedby')).toBe(false);
        },
        PHASE,
      );
    });

    group('actions', () => {
      scenario(
        'open() opens the menu on the first enabled item, and close() closes it',
        async ({ mount }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, disabledKeys: ['rename'] },
            events: EVENTS,
          });
          await mounted.call('open');
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('duplicate');
          await mounted.call('close');
          await closed(mounted);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'a disabled menu opens from no press, and every part says it is disabled',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS, isDisabled: true },
            events: EVENTS,
          });
          await pointer.click(trigger(mounted));
          await pause(100);
          expect(isShown(mounted)).toBe(false);
          expect(opens(mounted)).toEqual([]);
          expectOnParts(
            mounted,
            ['trigger', 'root', 'list'],
            'data-disabled',
            true,
          );
          for (const each of mounted.parts('item')) {
            expect(each.getAttribute('aria-disabled')).toBe('true');
          }
          expect(mounted.state().isDisabled).toBe(true);
        },
        PHASE,
      );
    });

    group('state', () => {
      scenario(
        'public state follows the popup, the value and focus',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW, defaultValue: ['name'] },
          });
          expect(mounted.state()).toEqual({
            value: ['name'],
            focusedKey: null,
            isDisabled: false,
            pendingKeys: [],
            isOpen: false,
            isExiting: false,
            placement: undefined,
          });
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          expect(mounted.state()).toMatchObject({
            isOpen: true,
            focusedKey: 'date',
            placement: 'bottom',
          });
          await keyboard.press('Enter');
          await closedOnTrigger(mounted);
          expect(mounted.state()).toMatchObject({
            value: ['date'],
            focusedKey: null,
            isOpen: false,
          });
        },
        EXITING,
      );

      scenario(
        'isExiting while it closes, until its exit animation ends',
        async ({ mount }) => {
          const mounted = await mount({
            template: [HELD_EXIT, ...menu({ items: VIEW })],
            props: { items: VIEW },
          });
          await expectExitInState(mounted, mounted.part('root'));
        },
        EXITING,
      );

      scenario(
        'opening, moving, typing, hovering, running and uncontrolled checking never re-render the owner',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          await openWith(mounted, keyboard);
          await keyboard.press('ArrowDown');
          await keyboard.press('Space');
          await keyboard.press('s');
          await keyboard.press('Enter');
          await closedOnTrigger(mounted);
          await pointer.click(trigger(mounted));
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.move(item(mounted, 'extensions'));
          await pointer.click(item(mounted, 'extensions'));
          await keyboard.press('Escape');
          await closed(mounted);
          expect(changes(mounted)).toHaveLength(3);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });

    group('spoken output', () => {
      scenario(
        'reads the closed trigger as a button with a menu popup, and nothing of the menu',
        async ({ mount, spoken }) => {
          await mount({ template: menu(), props: { items: ACTIONS } });
          const phrases = await spoken();
          expect(phrases).toContain(
            'button, Actions, not expanded, has popup menu',
          );
          expect(phrases.some((phrase) => phrase.startsWith('menu'))).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        'reads only the menu while open: its name, its items with their positions, a description and a disabled item',
        async ({ mount, keyboard, spoken }) => {
          const mounted = await mount({
            template: menu({
              detailed: ['duplicate'],
              descriptions: { duplicate: 'Makes a copy' },
            }),
            props: { items: ACTIONS },
          });
          await openWith(mounted, keyboard);
          const phrases = await spoken();
          expect(phrases).toContain('menu, Actions, orientated vertically');
          expect(phrases).toContain('menuitem, Rename, position 1, set size 5');
          expect(
            phrases.some((phrase) =>
              phrase.startsWith('menuitem, Duplicate, Makes a copy, '),
            ),
          ).toBe(true);
          expect(
            phrases.some((phrase) =>
              phrase.startsWith('menuitem, Delete, disabled, '),
            ),
          ).toBe(true);
          expect(phrases.some((phrase) => phrase.startsWith('button'))).toBe(
            false,
          );
        },
        PHASE,
      );

      scenario(
        'reads groups, and radio and checkbox items with their state',
        async ({ mount, keyboard, spoken }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW, defaultValue: ['name'] },
          });
          await openWith(mounted, keyboard);
          const phrases = await spoken();
          expect(phrases).toContain('group, Sort by');
          expect(phrases).toContain(
            'menuitemradio, Name, checked, position 1, set size 2',
          );
          expect(
            phrases.some((phrase) =>
              phrase.startsWith(
                'menuitemcheckbox, Show hidden files, not checked',
              ),
            ),
          ).toBe(true);
        },
        PHASE,
      );
    });

    group('agent bridge', () => {
      /** The page's menus an agent sees under `label`. */
      const listed = (label: string) =>
        createAgent()
          .snapshot()
          .filter(
            (entry) =>
              entry.component === 'menu' &&
              entry.label === label &&
              !entry.offPage,
          );

      scenario(
        'lists the closed menu with its items, open state and actions, and its value only once it is selectable',
        async ({ mount }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
          });
          const [entry, ...others] = listed('Actions');
          expect(others).toEqual([]);
          expect(entry).toMatchObject({
            component: 'menu',
            label: 'Actions',
            open: false,
            items: [
              { value: 'rename', label: 'Rename' },
              { value: 'duplicate', label: 'Duplicate' },
              { value: 'move', label: 'Move' },
              { value: 'archive', label: 'Archive' },
              { value: 'delete', label: 'Delete' },
            ],
            actions: ['setOpen', 'activate'],
          });
          expect(entry).not.toHaveProperty('value');
          await mounted.setProps({
            selectionMode: 'multiple',
            defaultValue: ['move'],
          });
          expect(listed('Actions')[0]).toMatchObject({ value: ['move'] });
        },
        PHASE,
      );

      scenario(
        'setOpen opens and closes it as a person does, rendering nothing',
        async ({ mount }) => {
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          const opened = await createAgent().act({
            steps: [{ ref: 'Actions', action: 'setOpen', args: [true] }],
          });
          expect(opened.error).toBeUndefined();
          await expect.poll(() => isOpen(mounted)).toBe(true);
          expect(listed('Actions')[0]).toMatchObject({ open: true });
          await createAgent().act({
            steps: [{ ref: 'Actions', action: 'setOpen', args: [false] }],
          });
          await closed(mounted);
          expect(opens(mounted)).toEqual([true, false]);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'activate runs an item as a press does: an action, or a check; a disabled item refuses it',
        async ({ mount }) => {
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW, disabledKeys: ['date'] },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          const result = await createAgent().act({
            steps: [
              {
                ref: 'Actions',
                action: 'activate',
                args: ['Show hidden files'],
              },
            ],
          });
          expect(result.error).toBeUndefined();
          expect(result.ok).toBe(true);
          expect(changes(mounted)).toEqual([['hidden']]);
          expect(actions(mounted)).toEqual(['hidden']);
          expect(mounted.renderCount()).toBe(renders);

          const refused = await createAgent().act({
            steps: [{ ref: 'Actions', action: 'activate', args: ['Date'] }],
          });
          expect(refused.ok).toBe(false);
          expect(actions(mounted)).toEqual(['hidden']);
        },
        PHASE,
      );
    });

    group('real screen readers', () => {
      scenario(
        'Enter opens the menu on its first item, an arrow reads the next, End the last, and Escape reads the trigger again',
        async ({ mount, screenReader }) => {
          const heard = {
            voiceover: {
              trigger: /Actions .*pop ?up .*button/,
              opened: /Rename menu item \(1 of 5\) menu Actions/,
              focus: /Rename menu item/,
              next: /Duplicate menu item \(2 of 5\)/,
              last: /Delete dimmed menu item \(5 of 5\)/,
              closed: /Actions .*pop ?up .*button/,
            },
            nvda: {
              trigger: /Actions, menu button, collapsed/,
              opened: /Rename, 1 of 5/,
              focus: /Rename, menu item, focused, 1 of 5/,
              next: /Duplicate, 2 of 5/,
              last: /Delete, unavailable, 5 of 5/,
              closed: /Actions, menu button, focused, collapsed/,
            },
          }[screenReader.name];
          const mounted = await mount({
            template: menu(),
            props: { items: ACTIONS },
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#before')!,
          );
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.trigger);
          await screenReader.press('Enter');
          expect.soft(await screenReader.spoken()).toMatch(heard.opened);
          // The focus report has the role, which NVDA leaves out as it moves.
          expect.soft(await screenReader.readFocus()).toMatch(heard.focus);
          await screenReader.press('ArrowDown');
          expect.soft(await screenReader.spoken()).toMatch(heard.next);
          await screenReader.press('End');
          expect.soft(await screenReader.spoken()).toMatch(heard.last);
          await screenReader.press('Escape');
          // NVDA reads the page again as the menu leaves the top layer; its
          // focus report names the trigger.
          expect.soft(await screenReader.readFocus()).toMatch(heard.closed);
        },
        { ...PHASE, needs: ['screenReader'] },
      );

      scenario(
        'Space checks an item and reads it checked',
        async ({ mount, screenReader }) => {
          const heard = {
            // VoiceOver says that an item is checked as focus reaches it, and
            // not as Space changes it, in plain HTML too (#482).
            voiceover: { item: /Date menu item/, checked: /Date menu item/ },
            nvda: {
              item: /Date, .*not checked/,
              checked: /^checked$/,
            },
          }[screenReader.name];
          const mounted = await mount({
            template: menu({ items: VIEW }),
            props: { items: VIEW },
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#before')!,
          );
          await screenReader.press('Tab');
          await screenReader.press('Enter');
          // Drops what was read so far.
          await screenReader.spoken();
          // To the second item: NVDA says nothing of a Space on a checkable
          // item a menu opens on, in plain HTML too (#481).
          await screenReader.press('ArrowDown');
          expect.soft(await screenReader.spoken()).toMatch(heard.item);
          await screenReader.press('Space');
          await expect
            .poll(() => item(mounted, 'date').getAttribute('aria-checked'))
            .toBe('true');
          expect.soft(await screenReader.spoken()).toMatch(heard.checked);
        },
        { ...PHASE, needs: ['screenReader'] },
      );
    });
  },
);
