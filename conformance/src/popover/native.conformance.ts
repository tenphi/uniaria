/**
 * Native popover markup, from the spec approved by @tenphi on 2026-12-21
 * (`packages/core/src/components/popover/native.md`, #448): buttons whose
 * `popovertarget` names the root act through UniAria's state, not the
 * browser's toggle. `toggle` opens and closes (reason `'trigger'`), `show`
 * only opens, `hide` closes (reason `'close'`), from the pointer, Enter and
 * Space; a controlled popover only reports; `isDisabled` keeps them from
 * opening it; focus returns to the invoker that opened it, which a
 * non-modal popover follows in the Tab order. The trigger and the close part
 * may carry `popovertarget` too: the browser toggles nothing behind them. A
 * script's `showPopover()` is asked of the state, a script's
 * `hidePopover()` followed (`'browser'`), and a controlled popover the
 * consumer keeps open is shown again. An inline root has no `popover`, and
 * invokers open nothing. Escape in a native popover inside the root closes
 * only it (#447). Phase 35: the adapters reach it with the implementation.
 *
 * Not here: markup `popover="auto"` on the root and a root already open
 * when UniAria starts (React and Vue render the root's `popover`, and the
 * mount contract has no step before UniAria starts); the elements' browser
 * tests cover them.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import type { PopoverDismissEvent, PopoverProps, PopoverState } from './types';

type MountedPopover = Mounted<PopoverProps, PopoverState>;

const PHASE = { phase: 35 } as const;

const EVENTS = ['openChange', 'dismiss'];

/** An exit animation long enough to see the closing phase. */
const EXIT = 400;

/**
 * Fixed places: the drawer 200px wide along the left edge, the toggle and
 * the page's button `#below` to its right, a native popover's panel at the
 * bottom right. The drawer's place is `!important`, since a trigger part
 * makes UniAria place the root against it (Popover spec, Positioning),
 * which would put the drawer over the trigger.
 */
const LAYOUT = h(
  'style',
  null,
  `.sc-drawer { position: fixed !important; inset: 0 auto 0 0 !important; width: 200px; height: 100vh; margin: 0; padding: 0; border: 0; box-sizing: border-box }
   .sc-toggle { position: fixed; left: 300px; top: 20px; width: 100px; height: 30px; margin: 0 }
   .sc-below { position: fixed; left: 300px; top: 100px; width: 120px; height: 40px; margin: 0 }
   .sc-languages { position: fixed; inset: auto 0 0 auto; width: 120px; margin: 0; padding: 0; border: 0 }`,
);

const EXIT_ANIMATION = h(
  'style',
  null,
  `@keyframes sc-native-fade { to { opacity: 0 } }
   .sc-drawer[data-exiting] { animation: sc-native-fade ${EXIT}ms linear forwards }`,
);

/** An invoker's `popovertarget` and, when given, `popovertargetaction`. */
function invoking(action?: 'toggle' | 'show' | 'hide'): Record<string, string> {
  return {
    popovertarget: 'docs',
    ...(action ? { popovertargetaction: action } : {}),
  };
}

interface DrawerOptions {
  /** The toggle's `popovertargetaction`; the browser's default without it. */
  readonly action?: 'toggle' | 'show' | 'hide';
  /** The toggle is the trigger part, still with `popovertarget`. */
  readonly hasTrigger?: boolean;
  /** The drawer's Close button is the close part, with `popovertarget`. */
  readonly hasClosePart?: boolean;
  /** More content at the end of the drawer. */
  readonly content?: readonly TemplateNode[];
  /** Markup before the page content, such as a stylesheet. */
  readonly head?: readonly TemplateNode[];
}

/**
 * A toggle "Menu" whose `popovertarget` names the drawer, then the drawer: a
 * `<nav id="docs">` "Docs" with a Close button that hides it through its
 * own `popovertarget`, and an Intro button; then the page's button "Below".
 * The plain buttons have a tabindex: WebKit tabs to a button only with one,
 * as macOS.
 */
function drawer({
  action,
  hasTrigger = false,
  hasClosePart = false,
  content = [],
  head = [],
}: DrawerOptions = {}): TemplateNode[] {
  return [
    LAYOUT,
    ...head,
    h(
      'button',
      {
        ...(hasTrigger ? { part: 'trigger' } : { id: 'menu', tabindex: '0' }),
        class: 'sc-toggle',
        ...invoking(action),
      },
      'Menu',
    ),
    h(
      'nav',
      { part: 'root', id: 'docs', class: 'sc-drawer', 'aria-label': 'Docs' },
      h(
        'button',
        {
          ...(hasClosePart ? { part: 'close' } : { id: 'hide' }),
          tabindex: '0',
          ...invoking('hide'),
        },
        'Close',
      ),
      h('button', { id: 'intro', tabindex: '0' }, 'Intro'),
      ...content,
    ),
    h('button', { id: 'below', class: 'sc-below', tabindex: '0' }, 'Below'),
  ];
}

/** A native `auto` popover inside the drawer, opened by its own invoker. */
const LANGUAGES = [
  h(
    'button',
    { id: 'language', tabindex: '0', popovertarget: 'languages' },
    'Language',
  ),
  h(
    'div',
    {
      id: 'languages',
      class: 'sc-languages',
      popover: 'auto',
      'aria-label': 'Languages',
    },
    h('button', { id: 'english', tabindex: '0' }, 'English'),
  ),
];

function byId(mounted: MountedPopover, id: string): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#${id}`)!;
}

function root(mounted: MountedPopover): HTMLElement {
  return mounted.part('root');
}

const isInTopLayer = (element: Element) => element.matches(':popover-open');

const isShown = (element: Element) => element.getClientRects().length > 0;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function closed(popover: Element): Promise<void> {
  await expect.poll(() => isShown(popover)).toBe(false);
}

function openChanges(mounted: MountedPopover): unknown[] {
  return mounted.events
    .filter((event) => event.name === 'openChange')
    .map((event) => event.detail);
}

function reasons(mounted: MountedPopover): PopoverDismissEvent['reason'][] {
  return mounted.events
    .filter((event) => event.name === 'dismiss')
    .map((event) => (event.detail as PopoverDismissEvent).reason);
}

function activeElement(mounted: MountedPopover): Element | null {
  return mounted.container.ownerDocument.activeElement;
}

export const popoverNativeConformance = defineConformance<
  PopoverProps,
  PopoverState
>('popover', ({ scenario, group }) => {
  group('invokers', () => {
    scenario(
      'an invoker outside the root opens it through the state and focus moves in; pressed again, it closes it once with reason trigger, and focus returns to it',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: drawer(), events: EVENTS });
        const popover = root(mounted);
        const menu = byId(mounted, 'menu');

        await pointer.click(menu);
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        expect(mounted.state().isOpen).toBe(true);
        expect(openChanges(mounted)).toEqual([true]);
        expect(popover.contains(activeElement(mounted))).toBe(true);
        // The browser's own toggle didn't hide it again.
        await pause(100);
        expect(isInTopLayer(popover)).toBe(true);

        await pointer.click(menu);
        await closed(popover);
        expect(reasons(mounted)).toEqual(['trigger']);
        expect(openChanges(mounted)).toEqual([true, false]);
        await expect.poll(() => activeElement(mounted)).toBe(menu);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(false);
        expect(mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );

    scenario(
      'Enter and Space on an invoker open it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: drawer(), events: EVENTS });
        const popover = root(mounted);
        const menu = byId(mounted, 'menu');

        await keyboard.tab();
        expect(activeElement(mounted)).toBe(menu);
        await keyboard.press('Enter');
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        expect(openChanges(mounted)).toEqual([true]);

        await keyboard.press('Escape');
        await closed(popover);
        expect(reasons(mounted)).toEqual(['escape']);
        await expect.poll(() => activeElement(mounted)).toBe(menu);

        await keyboard.press('Space');
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        expect(openChanges(mounted)).toEqual([true, false, true]);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a show invoker opens it, and does nothing while it is open',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: drawer({ action: 'show' }),
          events: EVENTS,
        });
        const popover = root(mounted);
        const menu = byId(mounted, 'menu');

        await pointer.click(menu);
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        expect(openChanges(mounted)).toEqual([true]);
        mounted.clearEvents();

        await pointer.click(menu);
        await pause(100);
        expect(mounted.events).toEqual([]);
        expect(isInTopLayer(popover)).toBe(true);
        expect(mounted.state().isOpen).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a hide invoker inside the root closes it with reason close, and focus returns to the invoker that opened it',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: drawer(), events: EVENTS });
        const popover = root(mounted);
        const menu = byId(mounted, 'menu');

        await pointer.click(menu);
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        mounted.clearEvents();

        await pointer.click(byId(mounted, 'hide'));
        await closed(popover);
        expect(reasons(mounted)).toEqual(['close']);
        expect(openChanges(mounted)).toEqual([false]);
        await expect.poll(() => activeElement(mounted)).toBe(menu);
      },
      PHASE,
    );

    scenario(
      'non-modal, opened by an invoker: Shift+Tab from its first element goes to the invoker and leaves it open, and Tab goes back in',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: drawer(),
          props: { isNonModal: true },
          events: EVENTS,
        });
        const popover = root(mounted);
        const menu = byId(mounted, 'menu');
        const hide = byId(mounted, 'hide');

        await keyboard.tab();
        expect(activeElement(mounted)).toBe(menu);
        await keyboard.press('Enter');
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(hide);
        mounted.clearEvents();

        await keyboard.tab({ isBackward: true });
        expect(activeElement(mounted)).toBe(menu);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(true);
        expect(mounted.events).toEqual([]);

        await keyboard.tab();
        expect(activeElement(mounted)).toBe(hide);
      },
      PHASE,
    );

    scenario(
      'controlled, an invoker only reports; the consumer opens and closes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: drawer(),
          props: { isOpen: false },
          events: EVENTS,
        });
        const popover = root(mounted);
        const menu = byId(mounted, 'menu');

        await pointer.click(menu);
        expect(openChanges(mounted)).toEqual([true]);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(false);

        await mounted.setProps({ isOpen: true });
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        mounted.clearEvents();

        await pointer.click(menu);
        expect(reasons(mounted)).toEqual(['trigger']);
        expect(openChanges(mounted)).toEqual([false]);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(true);

        await mounted.setProps({ isOpen: false });
        await closed(popover);
      },
      PHASE,
    );

    scenario(
      'isDisabled: an invoker opens nothing, and the browser doesn’t either',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: drawer(),
          props: { isDisabled: true },
          events: EVENTS,
        });
        await pointer.click(byId(mounted, 'menu'));
        await pause(100);
        expect(isInTopLayer(root(mounted))).toBe(false);
        expect(mounted.events).toEqual([]);
        expect(mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a trigger with popovertarget opens it with one press and it stays open; a second press closes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: drawer({ hasTrigger: true }),
          events: EVENTS,
        });
        const popover = root(mounted);
        const trigger = mounted.part('trigger');

        await pointer.click(trigger);
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(true);
        expect(mounted.state().isOpen).toBe(true);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(openChanges(mounted)).toEqual([true]);

        await pointer.click(trigger);
        await closed(popover);
        expect(reasons(mounted)).toEqual(['trigger']);
        expect(openChanges(mounted)).toEqual([true, false]);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a close part with popovertarget closes it once, through its closing phase',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: drawer({ hasClosePart: true, head: [EXIT_ANIMATION] }),
          events: EVENTS,
        });
        const popover = root(mounted);

        await pointer.click(byId(mounted, 'menu'));
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        mounted.clearEvents();

        await pointer.click(mounted.part('close'));
        expect(reasons(mounted)).toEqual(['close']);
        // Still shown while it exits: the browser didn't hide it.
        expect(popover.hasAttribute('data-exiting')).toBe(true);
        expect(isInTopLayer(popover)).toBe(true);
        await closed(popover);
        expect(openChanges(mounted)).toEqual([false]);
      },
      PHASE,
    );
  });

  group('shows and hides UniAria didn’t make', () => {
    scenario(
      'a script’s showPopover() opens it through the state, and Escape closes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: drawer(), events: EVENTS });
        const popover = root(mounted);

        expect(() => popover.showPopover()).not.toThrow();
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        await expect.poll(() => openChanges(mounted)).toEqual([true]);
        expect(mounted.state().isOpen).toBe(true);
        await expect
          .poll(() => popover.contains(activeElement(mounted)))
          .toBe(true);

        await keyboard.press('Escape');
        await closed(popover);
        expect(reasons(mounted)).toEqual(['escape']);
        expect(mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );

    scenario(
      'controlled, a script’s showPopover() only reports openChange(true): the root stays hidden',
      async ({ mount }) => {
        const mounted = await mount({
          template: drawer(),
          props: { isOpen: false },
          events: EVENTS,
        });
        const popover = root(mounted);

        expect(() => popover.showPopover()).not.toThrow();
        await expect.poll(() => openChanges(mounted)).toEqual([true]);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(false);
        expect(mounted.state().isOpen).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a script’s hidePopover() is followed: dismiss with reason browser, openChange(false), and focus returns to the invoker',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: drawer(), events: EVENTS });
        const popover = root(mounted);
        const menu = byId(mounted, 'menu');

        await pointer.click(menu);
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        mounted.clearEvents();

        popover.hidePopover();
        expect(isInTopLayer(popover)).toBe(false);
        await expect.poll(() => reasons(mounted)).toEqual(['browser']);
        expect(openChanges(mounted)).toEqual([false]);
        expect(mounted.state().isOpen).toBe(false);
        await expect.poll(() => activeElement(mounted)).toBe(menu);
        expect(popover.hasAttribute('data-open')).toBe(false);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(false);
      },
      PHASE,
    );

    scenario(
      'controlled, a script’s hidePopover() is reported, and the popover is shown again while the consumer keeps it open',
      async ({ mount }) => {
        const mounted = await mount({
          template: drawer(),
          props: { isOpen: true },
          events: EVENTS,
        });
        const popover = root(mounted);
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        mounted.clearEvents();

        popover.hidePopover();
        await expect.poll(() => reasons(mounted)).toEqual(['browser']);
        expect(openChanges(mounted)).toEqual([false]);
        await expect.poll(() => isInTopLayer(popover)).toBe(true);

        await mounted.setProps({ isOpen: false });
        await closed(popover);
      },
      PHASE,
    );
  });

  group('inline', () => {
    scenario(
      'an inline root has no popover attribute, and an invoker opens nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: drawer(),
          props: { isInline: true },
          events: EVENTS,
        });
        const popover = root(mounted);
        expect(popover.hasAttribute('popover')).toBe(false);

        await pointer.click(byId(mounted, 'menu'));
        await pause(100);
        expect(mounted.events).toEqual([]);
        expect(mounted.state().isOpen).toBe(false);
        expect(popover.hasAttribute('popover')).toBe(false);
        expect(isShown(popover)).toBe(true);
      },
      PHASE,
    );
  });

  group('native popovers inside', () => {
    scenario(
      'Escape in a native popover inside the root closes only it; the next Escape closes the root',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: drawer({ content: LANGUAGES }),
          events: EVENTS,
        });
        const popover = root(mounted);
        const languages = byId(mounted, 'languages');

        await pointer.click(byId(mounted, 'menu'));
        await expect.poll(() => isInTopLayer(popover)).toBe(true);
        await pointer.click(byId(mounted, 'language'));
        await expect.poll(() => isInTopLayer(languages)).toBe(true);
        mounted.clearEvents();

        await keyboard.press('Escape');
        await expect.poll(() => isInTopLayer(languages)).toBe(false);
        await pause(100);
        expect(isInTopLayer(popover)).toBe(true);
        expect(mounted.events).toEqual([]);

        await keyboard.press('Escape');
        await closed(popover);
        expect(reasons(mounted)).toEqual(['escape']);
      },
      PHASE,
    );
  });
});
