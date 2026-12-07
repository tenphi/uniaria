/**
 * Menu's context menus, from the Menu spec approved by @tenphi on 2026-12-07
 * (`packages/core/src/components/menu/spec.md`), step 2 of its Phases: a
 * `target` part whose context menu opens the menu at the point asked. The
 * target gets no attributes; a right press opens the menu at the pointer,
 * Shift+F10 and the Menu key at the center of what has focus in the target;
 * focus goes to the first enabled item, and back to where it was when the
 * menu opened; a press outside, a right one on the target included, closes
 * it and reaches nothing else, unless `shouldBlockOutsidePress` lets it
 * through, when a context menu on the target moves the menu and a right
 * press elsewhere closes it and opens the browser's menu; placing at a
 * point in both positioning modes, with the `anchor` part moved to it in
 * CSS mode; while disabled, the browser's menu opens; the actions, render
 * counts, spoken output and the agent bridge.
 *
 * Phase 18. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * Firefox and WebKit under Playwright send no `contextmenu` for Shift+F10
 * or the Menu key; real ones do, from the operating system, and Chromium
 * does under Playwright too (probed: Chromium 158, Firefox 155, WebKit
 * 26.6). Where none arrives, the scenarios send the one the browser would,
 * on the focused element at its center, right after the key. A long touch
 * through Playwright sends none either, and the iOS hold runs only on iOS,
 * so touch is `createContextMenu`'s own test.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h } from '@uniaria/testing';
import type { KeyboardInput, Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  ACTIONS,
  ITEM_STYLE,
  activeElement,
  byId,
  chord,
  details,
  focusedItem,
  itemMarkup,
  itemPart,
  pause,
} from './fixtures';
import type { ItemMarkupOptions } from './fixtures';
import type { MenuItem, MenuProps, MenuState } from './types';

type MountedMenu = Mounted<MenuProps, MenuState>;

const PHASE = { phase: 18 } as const;

const COMPONENT = 'menu';

const EVENTS = ['action', 'valueChange', 'openChange', 'dismiss', 'press'];

/** UniAria's page-wide settings: `positioning` picks the mode (Popover spec, Positioning). */
const SETTINGS = Symbol.for('@uniaria/settings/v1');

/**
 * Fixed places: the target 300×200 at (20, 60), with `#spot` (10×10) 40px
 * and 30px into it and `#row` (100×30, focusable by script only) 160px and
 * 150px into it; the popup 160px wide with a 4px gap above, its items 24px
 * tall; `#before` above-left, `#after` and `#other` below. `.mc-low` puts
 * the target against the viewport's bottom edge, its spot 5px from it;
 * `.mc-edge` against its right edge, its spot 5px from it.
 */
const LAYOUT = h(
  'style',
  null,
  `.mc-before { position: fixed; left: 0; top: 0; width: 100px }
   .mc-target { position: fixed; left: 20px; top: 60px; width: 300px; height: 200px; margin: 0; padding: 0 }
   .mc-target.mc-low { top: auto; bottom: 0; height: 40px }
   .mc-target.mc-edge { left: auto; right: 0 }
   .mc-spot { position: absolute; left: 40px; top: 30px; width: 10px; height: 10px }
   .mc-edge .mc-spot { left: auto; right: 0 }
   .mc-row { position: absolute; left: 160px; top: 150px; width: 100px; height: 30px; margin: 0 }
   .mc-pop { width: 160px; margin: 4px 0 0; padding: 0; border: 0 }
   .mc-pop header, .mc-pop p { margin: 0; height: 20px }
   .mc-after { position: fixed; left: 0; top: 400px; width: 100px }
   .mc-other { position: fixed; left: 0; top: 440px }`,
);

interface ContextOptions extends ItemMarkupOptions {
  readonly items?: readonly MenuItem[];
  /** Styles for the positioning mode, from `onEachMode()`. */
  readonly head?: readonly TemplateNode[];
  /** Render the anchor part, which CSS mode moves to the point. */
  readonly hasAnchor?: boolean;
  /** Render a header in the popup, `#ctx-title`, for `labelledBy`. */
  readonly hasHeader?: boolean;
  /** A class that places the target elsewhere (see `LAYOUT`). */
  readonly targetClass?: string;
}

/**
 * A context menu on a group "Files": the target with `#spot` and `#row` in
 * it, the anchor part, then the popup with the list and the empty part;
 * `#before` before it, `#after` and `#other` after it. No trigger.
 */
function contextMenu({
  items = ACTIONS,
  head = [],
  hasAnchor = true,
  hasHeader = false,
  targetClass = '',
  ...markup
}: ContextOptions = {}): TemplateNode[] {
  return [
    LAYOUT,
    ITEM_STYLE,
    ...head,
    h('input', { id: 'before', class: 'mc-before', 'aria-label': 'Before' }),
    h(
      'div',
      {
        part: 'target',
        class: `mc-target ${targetClass}`.trim(),
        role: 'group',
        'aria-label': 'Files',
        tabindex: '0',
      },
      h('span', { id: 'spot', class: 'mc-spot' }),
      h('div', { id: 'row', class: 'mc-row', tabindex: '-1' }, 'Report.pdf'),
    ),
    ...(hasAnchor ? [h('div', { part: 'anchor', class: 'mc-anchor' })] : []),
    h(
      'div',
      { part: 'root', class: 'mc-pop' },
      ...(hasHeader
        ? [h('header', { part: 'header', id: 'ctx-title' }, 'File actions')]
        : []),
      h(
        'div',
        { part: 'list', class: 'mc-list' },
        ...itemMarkup(items, markup),
      ),
      h('p', { part: 'empty' }, 'No actions'),
    ),
    h('input', { id: 'after', class: 'mc-after', 'aria-label': 'After' }),
    h('button', { id: 'other', class: 'mc-other' }, 'Other'),
  ];
}

const item = (mounted: MountedMenu, key: string) =>
  itemPart(mounted, COMPONENT, 'item', key);
const focused = (mounted: MountedMenu) => focusedItem(mounted, COMPONENT);
const actions = (mounted: MountedMenu) => details(mounted, 'action');
const opens = (mounted: MountedMenu) => details(mounted, 'openChange');
const dismissals = (mounted: MountedMenu) => details(mounted, 'dismiss');

const target = (mounted: MountedMenu) => mounted.part('target');

/** The popup is in the top layer. */
function isOpen(mounted: MountedMenu): boolean {
  return mounted.part('root').matches(':popover-open');
}

/** Waits until the popup has finished closing. */
async function closed(mounted: MountedMenu): Promise<void> {
  await expect.poll(() => isOpen(mounted)).toBe(false);
}

/** Waits until the menu has closed and focus is on `element`. */
async function closedOn(mounted: MountedMenu, element: Element): Promise<void> {
  await closed(mounted);
  await expect.poll(() => activeElement(mounted)).toBe(element);
}

const rect = (element: Element) => element.getBoundingClientRect();

/** The center of an element, in the viewport. */
function center(element: Element): { x: number; y: number } {
  const box = rect(element);
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

/** Layout positions agree to a pixel: engines round subpixels differently. */
function expectNear(actual: number, expected: number, what: string): void {
  expect(
    Math.abs(actual - expected),
    `${what}: ${actual} ≈ ${expected}`,
  ).toBeLessThanOrEqual(1);
}

/** The popup sits below the point, from its start edge, 4px away. */
function expectBelow(
  mounted: MountedMenu,
  point: { x: number; y: number },
  what: string,
): void {
  const popup = rect(mounted.part('root'));
  expectNear(popup.left, point.x, `${what}: left`);
  expectNear(popup.top, point.y + 4, `${what}: top`);
}

/**
 * Runs `run` once per positioning mode, with UniAria's setting for it. In
 * CSS mode the consumer's anchor positioning places the popup, as Menu's
 * defaults would: `css()` gives that rule, and nothing in script mode.
 */
async function onEachMode(
  run: (mode: string, css: () => TemplateNode[]) => Promise<void>,
): Promise<void> {
  for (const mode of ['script', 'css'] as const) {
    Reflect.set(globalThis, SETTINGS, { positioning: mode });
    try {
      await run(mode, () =>
        mode === 'script'
          ? []
          : [
              h(
                'style',
                null,
                `.mc-pop { inset: auto; position-area: block-end span-inline-end; position-try-fallbacks: flip-block, flip-inline }`,
              ),
            ],
      );
    } finally {
      Reflect.deleteProperty(globalThis, SETTINGS);
    }
  }
}

/** Closes the menu and hides the mount, so the next one has the page. */
async function retire(mounted: MountedMenu): Promise<void> {
  await mounted.setProps({ isOpen: false });
  await closed(mounted);
  mounted.container.hidden = true;
}

/**
 * Asks for the focused element's context menu with keys: Shift+F10, or the
 * Menu key. Where the browser sends no `contextmenu` for them (Firefox and
 * WebKit under Playwright), it sends the one the browser would: on the
 * focused element, at its center, right after the key.
 */
async function askByKey(
  mounted: MountedMenu,
  keyboard: KeyboardInput,
  key: 'Shift+F10' | 'ContextMenu' = 'Shift+F10',
): Promise<void> {
  const doc = mounted.container.ownerDocument;
  const view = doc.defaultView!;
  let hasEvent = false;
  const listening = new AbortController();
  view.addEventListener(
    'contextmenu',
    () => {
      hasEvent = true;
    },
    { capture: true, signal: listening.signal },
  );
  if (key === 'Shift+F10') await chord(keyboard, ['Shift'], 'F10');
  else await keyboard.press('ContextMenu');
  listening.abort();
  if (hasEvent) return;
  const element = doc.activeElement as HTMLElement;
  const { x, y } = center(element);
  element.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: x,
      clientY: y,
      view,
    }),
  );
}

/**
 * Whether each `contextmenu` was prevented once every listener on its path
 * had it, until `stop()`. Each is prevented after that, so the browser's
 * own menu stays shut while the scenario runs.
 */
function watchMenus(mounted: MountedMenu): {
  readonly prevented: boolean[];
  stop(): void;
} {
  const prevented: boolean[] = [];
  const view = mounted.container.ownerDocument.defaultView!;
  const listening = new AbortController();
  view.addEventListener(
    'contextmenu',
    (event) => {
      prevented.push(event.defaultPrevented);
      event.preventDefault();
    },
    { signal: listening.signal },
  );
  return { prevented, stop: () => listening.abort() };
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

/** The press events that reach `element` from now on, by type. */
function heard(element: EventTarget): string[] {
  const types: string[] = [];
  for (const type of PRESS_EVENTS) {
    element.addEventListener(type, (event) => types.push(event.type));
  }
  return types;
}

/** The ARIA a menu trigger has, and the target must not. */
const TRIGGER_ARIA = [
  'aria-haspopup',
  'aria-expanded',
  'aria-controls',
  'aria-describedby',
  'aria-labelledby',
];

/** The attributes UniAria writes on the parts it owns. */
const STATE_ATTRIBUTES = [
  'data-open',
  'data-entering',
  'data-exiting',
  'data-disabled',
  'data-hovered',
  'data-pressed',
  'data-focused',
  'data-focus-visible',
];

/** The target has none of a trigger's ARIA or Menu's state attributes. */
function expectBareTarget(mounted: MountedMenu, what: string): void {
  const element = target(mounted);
  for (const name of [...TRIGGER_ARIA, ...STATE_ATTRIBUTES]) {
    expect(element.hasAttribute(name), `${what}: ${name}`).toBe(false);
  }
  expect(element.getAttribute('role'), what).toBe('group');
  expect(element.getAttribute('tabindex'), what).toBe('0');
}

export const menuContextConformance = defineConformance<MenuProps, MenuState>(
  COMPONENT,
  ({ scenario, group }) => {
    group('context menus: anatomy', () => {
      scenario(
        'the target gets no attributes, closed or open, and the list is named only by labelledBy',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: contextMenu({ hasHeader: true }),
            props: { items: ACTIONS },
          });
          expectBareTarget(mounted, 'closed');
          const list = mounted.part('list');
          expect(list.getAttribute('role')).toBe('menu');
          expect(list.hasAttribute('aria-labelledby')).toBe(false);
          expect(mounted.part('root').getAttribute('role')).toBe(
            'presentation',
          );

          await pointer.click(byId(mounted, 'spot'), { button: 'right' });
          await expect.poll(() => isOpen(mounted)).toBe(true);
          expectBareTarget(mounted, 'open');
          expect(mounted.part('root').hasAttribute('data-open')).toBe(true);
          expect(list.hasAttribute('data-open')).toBe(true);

          await mounted.setProps({ labelledBy: 'ctx-title' });
          expect(list.getAttribute('aria-labelledby')).toBe('ctx-title');
        },
        PHASE,
      );
    });

    group('context menus: opening', () => {
      scenario(
        'a right press on the target opens the menu at the pointer, on its first enabled item without focus-visible, and keeps the browser’s menu shut',
        async ({ mount, pointer }) => {
          await onEachMode(async (mode, css) => {
            const mounted = await mount({
              template: contextMenu({ head: css() }),
              props: { items: ACTIONS, disabledKeys: ['rename'] },
              events: EVENTS,
            });
            const spot = byId(mounted, 'spot');
            const anchor = mounted.part('anchor');
            const menus = watchMenus(mounted);
            const point = center(spot);
            await pointer.click(spot, { button: 'right' });
            await expect
              .poll(() => isOpen(mounted), { message: mode })
              .toBe(true);
            await expect.poll(() => focused(mounted)).toBe('duplicate');
            expect(
              item(mounted, 'duplicate').hasAttribute('data-focus-visible'),
              mode,
            ).toBe(false);
            expectBelow(mounted, point, mode);
            expect(mounted.part('root').getAttribute('data-placement')).toBe(
              'bottom',
            );
            expect(mounted.state()).toMatchObject({
              isOpen: true,
              placement: 'bottom',
              focusedKey: 'duplicate',
            });
            expect(menus.prevented, mode).toEqual([true]);
            expect(opens(mounted), mode).toEqual([true]);
            expect(actions(mounted), mode).toEqual([]);
            if (mode === 'css') {
              // Moved to the point while open (spec, Positioning).
              const box = rect(anchor);
              expectNear(box.left, point.x, `${mode}: anchor left`);
              expectNear(box.top, point.y, `${mode}: anchor top`);
              expect(box.width, `${mode}: anchor width`).toBe(0);
              expect(box.height, `${mode}: anchor height`).toBe(0);
            } else {
              expect(anchor.style.position, mode).toBe('');
              expect(anchor.style.left, mode).toBe('');
            }
            menus.stop();
            await mounted.setProps({ isOpen: false });
            await closed(mounted);
            expect(anchor.style.position, `${mode}: closed`).toBe('');
            expect(anchor.style.left, `${mode}: closed`).toBe('');
            expect(anchor.style.top, `${mode}: closed`).toBe('');
            mounted.container.hidden = true;
          });
        },
        PHASE,
      );

      scenario(
        'Shift+F10 on the focused target opens it at the target’s center, on the first enabled item with focus-visible',
        async ({ mount, keyboard }) => {
          await onEachMode(async (mode, css) => {
            const mounted = await mount({
              template: contextMenu({ head: css() }),
              props: { items: ACTIONS },
              events: EVENTS,
            });
            const menus = watchMenus(mounted);
            target(mounted).focus();
            const point = center(target(mounted));
            await askByKey(mounted, keyboard);
            await expect
              .poll(() => isOpen(mounted), { message: mode })
              .toBe(true);
            await expect.poll(() => focused(mounted)).toBe('rename');
            expect(
              item(mounted, 'rename').hasAttribute('data-focus-visible'),
              mode,
            ).toBe(true);
            expectBelow(mounted, point, mode);
            expect(menus.prevented, mode).toEqual([true]);
            menus.stop();
            await keyboard.press('Escape');
            await closedOn(mounted, target(mounted));
            expect(opens(mounted), mode).toEqual([true, false]);
            mounted.container.hidden = true;
          });
        },
        PHASE,
      );

      scenario(
        'the Menu key opens it too, and from an element focused inside the target, at that element’s center',
        async ({ mount, keyboard }) => {
          await onEachMode(async (mode, css) => {
            const mounted = await mount({
              template: contextMenu({ head: css() }),
              props: { items: ACTIONS },
              events: EVENTS,
            });
            const row = byId(mounted, 'row');
            row.focus();
            const point = center(row);
            await askByKey(mounted, keyboard, 'ContextMenu');
            await expect
              .poll(() => isOpen(mounted), { message: mode })
              .toBe(true);
            await expect.poll(() => focused(mounted)).toBe('rename');
            expectBelow(mounted, point, mode);
            await keyboard.press('Escape');
            await closedOn(mounted, row);
            mounted.container.hidden = true;
          });
        },
        PHASE,
      );

      scenario(
        'while disabled, neither a right press nor a key opens it, and the browser’s menu is left alone',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: contextMenu(),
            props: { items: ACTIONS, isDisabled: true },
            events: EVENTS,
          });
          const menus = watchMenus(mounted);
          await pointer.click(byId(mounted, 'spot'), { button: 'right' });
          target(mounted).focus();
          await askByKey(mounted, keyboard);
          await pause(100);
          menus.stop();
          expect(isOpen(mounted)).toBe(false);
          expect(menus.prevented).toEqual([false, false]);
          expect(opens(mounted)).toEqual([]);
          expect(activeElement(mounted)).toBe(target(mounted));
          expectBareTarget(mounted, 'disabled');
        },
        PHASE,
      );
    });

    group('context menus: closing', () => {
      scenario(
        'an item that runs closes the menu, and focus goes back to where it was when the menu opened',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: contextMenu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          const row = byId(mounted, 'row');
          row.focus();
          await askByKey(mounted, keyboard);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.press('ArrowDown');
          await keyboard.press('Enter');
          await closedOn(mounted, row);
          expect(actions(mounted)).toEqual(['duplicate']);

          await pointer.click(byId(mounted, 'spot'), { button: 'right' });
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(item(mounted, 'move'));
          await closedOn(mounted, target(mounted));
          expect(actions(mounted)).toEqual(['duplicate', 'move']);
          expect(opens(mounted)).toEqual([true, false, true, false]);
        },
        PHASE,
      );

      scenario(
        'Tab closes it and moves on from where focus was when it opened, and Shift+Tab moves back',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: contextMenu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          target(mounted).focus();
          await askByKey(mounted, keyboard);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.tab();
          await closedOn(mounted, byId(mounted, 'after'));

          target(mounted).focus();
          await askByKey(mounted, keyboard);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.tab({ isBackward: true });
          await closedOn(mounted, byId(mounted, 'before'));
          expect(opens(mounted)).toEqual([true, false, true, false]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a right press on the target while it is open closes it, reaches nothing else and opens no new menu',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: contextMenu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          const view = mounted.container.ownerDocument.defaultView!;
          const row = byId(mounted, 'row');
          const onRow = heard(row);
          await pointer.click(byId(mounted, 'spot'), { button: 'right' });
          await expect.poll(() => isOpen(mounted)).toBe(true);
          // After UniAria's listener in the window's capture phase.
          const listening = new AbortController();
          const prevented: boolean[] = [];
          view.addEventListener(
            'contextmenu',
            (event) => prevented.push(event.defaultPrevented),
            { capture: true, signal: listening.signal },
          );
          await pointer.click(row, { button: 'right' });
          await closedOn(mounted, target(mounted));
          await pause(100);
          listening.abort();
          expect(isOpen(mounted)).toBe(false);
          expect(prevented).toEqual([true]);
          expect(onRow).toEqual([]);
          expect(opens(mounted)).toEqual([true, false]);
          expect(dismissals(mounted)).toMatchObject([{ reason: 'outside' }]);
        },
        PHASE,
      );

      scenario(
        'with shouldBlockOutsidePress false, a context menu on the target moves the open menu there, and a right press elsewhere closes it and leaves the browser’s menu alone',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: contextMenu(),
            props: { items: ACTIONS, shouldBlockOutsidePress: false },
            events: EVENTS,
          });
          const row = byId(mounted, 'row');
          const after = byId(mounted, 'after');
          const menus = watchMenus(mounted);
          await pointer.click(byId(mounted, 'spot'), { button: 'right' });
          await expect.poll(() => isOpen(mounted)).toBe(true);

          await pointer.click(row, { button: 'right' });
          await expect.poll(() => focused(mounted)).toBe('rename');
          expect(isOpen(mounted)).toBe(true);
          expectBelow(mounted, center(row), 'moved');
          expect(opens(mounted)).toEqual([true]);
          // Focus still goes back to where it was when the menu opened.
          await keyboard.press('Escape');
          await closedOn(mounted, target(mounted));

          await pointer.click(byId(mounted, 'spot'), { button: 'right' });
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await pointer.click(after, { button: 'right' });
          await closed(mounted);
          await pause(100);
          menus.stop();
          expect(activeElement(mounted)).toBe(after);
          expect(menus.prevented).toEqual([true, true, true, false]);
          expect(opens(mounted)).toEqual([true, false, true, false]);
          expect(dismissals(mounted)).toMatchObject([
            { reason: 'escape' },
            { reason: 'outside' },
          ]);
          expect(actions(mounted)).toEqual([]);
        },
        PHASE,
      );
    });

    group('context menus: positioning', () => {
      scenario(
        'near the viewport’s bottom or right edge, it flips to the other side of the point',
        async ({ mount, pointer }) => {
          await onEachMode(async (mode, css) => {
            const low = await mount({
              template: contextMenu({ head: css(), targetClass: 'mc-low' }),
              props: { items: ACTIONS },
            });
            let spot = byId(low, 'spot');
            let point = center(spot);
            await pointer.click(spot, { button: 'right' });
            await expect
              .poll(() => low.part('root').getAttribute('data-placement'), {
                message: `${mode}: bottom edge`,
              })
              .toBe('top');
            let popup = rect(low.part('root'));
            expectNear(popup.bottom, point.y - 4, `${mode}: above, bottom`);
            expectNear(popup.left, point.x, `${mode}: above, left`);
            await retire(low);

            const edge = await mount({
              template: contextMenu({ head: css(), targetClass: 'mc-edge' }),
              props: { items: ACTIONS },
            });
            spot = byId(edge, 'spot');
            point = center(spot);
            await pointer.click(spot, { button: 'right' });
            await expect
              .poll(() => isOpen(edge), { message: `${mode}: right edge` })
              .toBe(true);
            await expect
              .poll(() => rect(edge.part('root')).right, {
                message: `${mode}: before the point`,
              })
              .toBeLessThanOrEqual(point.x + 1);
            popup = rect(edge.part('root'));
            expectNear(popup.right, point.x, `${mode}: before, right`);
            expectNear(popup.top, point.y + 4, `${mode}: before, top`);
            expect(edge.part('root').getAttribute('data-placement')).toBe(
              'bottom',
            );
            await retire(edge);
          });
        },
        PHASE,
      );

      scenario(
        'in CSS mode without an anchor part, it opens against the target',
        async ({ mount, pointer }) => {
          Reflect.set(globalThis, SETTINGS, { positioning: 'css' });
          try {
            const mounted = await mount({
              template: contextMenu({
                hasAnchor: false,
                head: [
                  h(
                    'style',
                    null,
                    `.mc-pop { inset: auto; position-area: block-end span-inline-end; position-try-fallbacks: flip-block, flip-inline }`,
                  ),
                ],
              }),
              props: { items: ACTIONS },
            });
            await pointer.click(byId(mounted, 'spot'), { button: 'right' });
            await expect.poll(() => isOpen(mounted)).toBe(true);
            const box = rect(target(mounted));
            const popup = rect(mounted.part('root'));
            expectNear(popup.top, box.bottom + 4, 'top');
            expectNear(popup.left, box.left, 'left');
            await retire(mounted);
          } finally {
            Reflect.deleteProperty(globalThis, SETTINGS);
          }
        },
        PHASE,
      );
    });

    group('context menus: actions and state', () => {
      scenario(
        'open() opens it at the target’s center on the first enabled item, and close() closes it, focus going back to where it was',
        async ({ mount }) => {
          const mounted = await mount({
            template: contextMenu(),
            props: { items: ACTIONS, disabledKeys: ['rename'] },
            events: EVENTS,
          });
          const before = byId(mounted, 'before');
          before.focus();
          await mounted.call('open');
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await expect.poll(() => focused(mounted)).toBe('duplicate');
          expectBelow(mounted, center(target(mounted)), 'open()');
          await mounted.call('close');
          await closedOn(mounted, before);
          expect(opens(mounted)).toEqual([true, false]);
        },
        PHASE,
      );

      scenario(
        'opening by a right press and by keys, moving, running and closing never re-render the owner',
        async ({ mount, keyboard, pointer }) => {
          const mounted = await mount({
            template: contextMenu(),
            props: { items: ACTIONS },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          await pointer.click(byId(mounted, 'spot'), { button: 'right' });
          await expect.poll(() => isOpen(mounted)).toBe(true);
          await keyboard.press('Escape');
          await closedOn(mounted, target(mounted));
          await askByKey(mounted, keyboard);
          await expect.poll(() => focused(mounted)).toBe('rename');
          await keyboard.press('ArrowDown');
          await keyboard.press('Enter');
          await closedOn(mounted, target(mounted));
          expect(actions(mounted)).toEqual(['duplicate']);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });

    group('context menus: spoken output', () => {
      scenario(
        'reads the target with no popup or expanded state, and the open menu by its labelledBy name',
        async ({ mount, keyboard, spoken }) => {
          const mounted = await mount({
            template: contextMenu({ hasHeader: true }),
            props: { items: ACTIONS, labelledBy: 'ctx-title' },
          });
          const closedPhrases = await spoken();
          expect(closedPhrases).toContain('group, Files');
          expect(
            closedPhrases.filter(
              (phrase) =>
                phrase.includes('popup') || phrase.includes('expanded'),
            ),
          ).toEqual([]);

          target(mounted).focus();
          await askByKey(mounted, keyboard);
          await expect.poll(() => focused(mounted)).toBe('rename');
          const openPhrases = await spoken();
          expect(openPhrases).toContain(
            'menu, File actions, orientated vertically',
          );
          expect(openPhrases).toContain(
            'menuitem, Rename, position 1, set size 5',
          );
          expect(
            openPhrases.some((phrase) => phrase.startsWith('group, Files')),
          ).toBe(false);
        },
        PHASE,
      );
    });

    group('context menus: agent bridge', () => {
      /** The page's menus an agent sees. */
      const listed = () =>
        createAgent()
          .snapshot()
          .filter((entry) => entry.component === 'menu' && !entry.offPage);

      scenario(
        'lists the closed context menu with its items; setOpen opens it at the target’s center and closes it, and activate runs an item',
        async ({ mount }) => {
          const mounted = await mount({
            template: contextMenu({ hasHeader: true }),
            props: { items: ACTIONS, labelledBy: 'ctx-title' },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          const [entry, ...others] = listed();
          expect(others).toEqual([]);
          expect(entry).toMatchObject({
            component: 'menu',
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
          const ref = entry!.ref;

          const opened = await createAgent().act({
            steps: [{ ref, action: 'setOpen', args: [true] }],
          });
          expect(opened.error).toBeUndefined();
          await expect.poll(() => isOpen(mounted)).toBe(true);
          expectBelow(mounted, center(target(mounted)), 'setOpen');
          expect(listed()[0]).toMatchObject({ open: true });
          await createAgent().act({
            steps: [{ ref, action: 'setOpen', args: [false] }],
          });
          await closed(mounted);

          const ran = await createAgent().act({
            steps: [{ ref, action: 'activate', args: ['Move'] }],
          });
          expect(ran.ok).toBe(true);
          expect(actions(mounted)).toEqual(['move']);
          expect(isOpen(mounted)).toBe(false);
          expect(opens(mounted)).toEqual([true, false]);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });
  },
);
