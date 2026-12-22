/**
 * ToastRegion conformance, step 1 of the spec approved by @tenphi on
 * 2026-12-22 (`packages/core/src/components/toast-region/spec.md`): the
 * region a queue's toasts show in and their parts; how many show, for how
 * long and what stops the time; closing, with its reasons and exit
 * animation; what is announced; the action and close buttons, pending ones
 * included; F8, Tab and Escape, and where focus goes; the layers below it
 * and modal dialogs; public state, render counts, spoken output and the
 * agent bridge.
 *
 * Phase 36. Every scenario here is skipped until the implementation raises
 * the adapters to it. Swiping and stacks come with steps 2 and 3.
 *
 * The queue comes from `create('createToastQueue')`, as an app creates it,
 * and the toasts are rendered from the region's `toasts` (`rows()`).
 *
 * No scenario races a toast's own time: one that must outlive its time is
 * added while the region is already paused, and one that plays an exit
 * animation plays it until the scenario ends it.
 */

import { createAgent } from '@uniaria/core/agent';
import {
  defineConformance,
  h,
  nested,
  partSelector,
  rows,
} from '@uniaria/testing';
import type {
  Mounted,
  RenderedToast,
  ScenarioContext,
  TemplateNode,
} from '@uniaria/testing';
import { expect } from 'vitest';

import {
  IDLE_ITEM,
  PENDING_ITEM,
  activeElement,
  byId,
  details,
  pause,
  pendingAttributes,
} from '../menu/fixtures';
import type {
  ToastActionDetails,
  ToastDismissDetails,
  ToastOptions,
  ToastQueue,
  ToastRegionProps,
  ToastRegionState,
} from './types';

type MountedRegion = Mounted<ToastRegionProps, ToastRegionState>;
type Context = ScenarioContext<ToastRegionProps, ToastRegionState>;

const PHASE = { phase: 36 } as const;
const TOUCH = { phase: 36, needs: ['touch'] } as const;

const COMPONENT = 'toast-region';

const EVENTS = ['toastsChange', 'dismiss'];

/** A toast's time, short enough to wait for. */
const SHORT = 200;
/** Longer than any `SHORT` toast shows. */
const LONGER = 600;

/** What an action that never finishes returns. */
const NEVER = new Promise(() => undefined);

/**
 * The region sits at the bottom right, clear of the page's own content, and
 * its toasts stack in document order. `.sc-slow` toasts exit for a minute,
 * so a scenario ends the animation itself (`endExit()`).
 */
const STYLE = h(
  'style',
  null,
  '.sc-toasts { position: fixed; inset: auto 0 0 auto; width: 220px; height: auto; margin: 0; padding: 0; border: 0; overflow: visible }' +
    ' .sc-toast { height: 40px; box-sizing: border-box; font: 12px/20px sans-serif }' +
    ' @keyframes sc-toast-fade { to { opacity: 0 } }' +
    ' .sc-slow [data-exiting] { animation: sc-toast-fade 60s linear forwards }',
);

interface RegionOptions {
  readonly hasClose?: boolean;
  /** Classes on the root besides its own. */
  readonly rootClass?: string;
  /** Called each time the toasts render. */
  readonly onRender?: () => void;
}

/** A region's root, rendering each toast with every part it needs. */
function region({
  hasClose = true,
  rootClass = '',
  onRender = () => undefined,
}: RegionOptions = {}): TemplateNode {
  const part = (toast: RenderedToast, name: string) => ({
    part: name,
    'data-key': toast.id,
  });
  return h(
    'div',
    { part: 'root', class: `sc-toasts ${rootClass}`.trim() },
    rows(({ toasts }) => {
      onRender();
      return toasts.map((toast) =>
        h(
          'div',
          { ...part(toast, 'toast'), class: 'sc-toast' },
          h('strong', part(toast, 'toastTitle'), String(toast.title)),
          ...(toast.description === undefined
            ? []
            : [
                h(
                  'span',
                  part(toast, 'toastDescription'),
                  String(toast.description),
                ),
              ]),
          ...(toast.action
            ? [
                h(
                  'button',
                  part(toast, 'toastAction'),
                  String(toast.action.label),
                ),
              ]
            : []),
          ...(hasClose ? [h('button', part(toast, 'toastClose'), '×')] : []),
        ),
      );
    }),
  );
}

/** The page: a text field, a paragraph and the region after them. */
function page(options?: RegionOptions): TemplateNode[] {
  return [
    STYLE,
    h('input', { id: 'field', 'aria-label': 'Field' }),
    h('p', { id: 'page' }, 'Page'),
    region(options),
  ];
}

interface Setup {
  readonly mounted: MountedRegion;
  readonly queue: ToastQueue;
}

/** Mounts the page with a queue of its own. */
async function setUp(
  { mount, create }: Context,
  {
    template = page(),
    props = {},
  }: {
    readonly template?: readonly TemplateNode[];
    readonly props?: Partial<ToastRegionProps>;
  } = {},
): Promise<Setup> {
  const queue = create<ToastQueue>('createToastQueue');
  const mounted = await mount({
    template,
    props: { queue, ...props },
    events: EVENTS,
  });
  return { mounted, queue };
}

/** The ids an attribute lists; empty when it is missing. */
function idList(element: Element, attribute: string): string[] {
  return element.getAttribute(attribute)?.split(' ').filter(Boolean) ?? [];
}

/** An item part's element for a toast, or `null`. */
function find(
  mounted: MountedRegion,
  part: string,
  id: string,
): HTMLElement | null {
  return mounted.container.querySelector<HTMLElement>(
    `${partSelector(COMPONENT, part)}[data-key="${id}"]`,
  );
}

/** An item part's element for a toast, once it renders. */
async function rendered(
  mounted: MountedRegion,
  part: string,
  id: string,
): Promise<HTMLElement> {
  await expect
    .poll(() => find(mounted, part, id), { message: `${part} ${id}` })
    .toBeTruthy();
  return find(mounted, part, id)!;
}

/** Adds a toast and waits until it renders. */
async function put(
  { mounted, queue }: Setup,
  toast: ToastOptions,
): Promise<{ readonly id: string; readonly element: HTMLElement }> {
  const id = queue.add(toast);
  return { id, element: await rendered(mounted, 'toast', id) };
}

/** The ids of the toasts in the page that aren't closing, in document order. */
function shownIds(mounted: MountedRegion): string[] {
  return mounted
    .parts('toast')
    .filter((element) => !element.hasAttribute('data-exiting'))
    .map((element) => element.dataset.key!);
}

const expectShown = (mounted: MountedRegion, ids: readonly string[]) =>
  expect.poll(() => shownIds(mounted)).toEqual(ids);

const dismissals = (mounted: MountedRegion) => details(mounted, 'dismiss');

/** Whether an element is shown in the top layer, or shown at all without it. */
function isInTopLayer(element: Element): boolean {
  return 'popover' in HTMLElement.prototype
    ? element.matches(':popover-open')
    : element.checkVisibility();
}

/** Ends the exit animations running in `element`. */
function endExit(element: Element): void {
  const animations = element.getAnimations({ subtree: true });
  expect(animations.length).toBeGreaterThan(0);
  for (const animation of animations) animation.finish();
}

/** Waits until an exit animation runs on `element`. */
const exits = (element: Element) =>
  expect.poll(() => element.getAnimations().length).toBe(1);

/** Long enough for an announcement to reach its live region and be heard. */
const settle = () => pause(500);

/**
 * Makes the page look hidden, as another tab does, until the returned
 * function shows it again.
 */
function hidePage(): () => void {
  const tell = () => document.dispatchEvent(new Event('visibilitychange'));
  const set = (state: DocumentVisibilityState) => {
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => state,
    });
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => state === 'hidden',
    });
  };
  set('hidden');
  tell();
  return () => {
    Reflect.deleteProperty(document, 'visibilityState');
    Reflect.deleteProperty(document, 'hidden');
    tell();
  };
}

/**
 * The page with a dialog "Settings", which holds a region of its own for
 * the same queue unless `hasRegion` is off.
 */
function withDialog(
  queue: ToastQueue,
  { hasRegion = true, rootClass = '' } = {},
): TemplateNode[] {
  return [
    ...page({ rootClass }),
    nested(
      'dialog',
      {},
      h('button', { part: 'trigger' }, 'Settings'),
      h(
        'dialog',
        { part: 'root', 'aria-label': 'Settings', class: 'sc-dialog' },
        h('input', { id: 'name', 'aria-label': 'Name' }),
        h('button', { part: 'close' }, 'Done'),
        ...(hasRegion
          ? [nested(COMPONENT, { queue }, region({ rootClass }))]
          : []),
      ),
    ),
  ];
}

interface DialogSetup extends Setup {
  readonly dialog: HTMLDialogElement;
  readonly trigger: HTMLElement;
  /** The region in the page. */
  readonly outside: HTMLElement;
}

async function setUpDialog(
  { mount, create }: Context,
  options?: { readonly hasRegion?: boolean; readonly rootClass?: string },
): Promise<DialogSetup> {
  const queue = create<ToastQueue>('createToastQueue');
  const mounted = await mount({
    template: withDialog(queue, options),
    props: { queue },
    events: EVENTS,
  });
  const dialogPart = (part: string) =>
    mounted.container.querySelector<HTMLElement>(partSelector('dialog', part))!;
  const dialog = dialogPart('root') as HTMLDialogElement;
  return {
    mounted,
    queue,
    dialog,
    trigger: dialogPart('trigger'),
    outside: mounted.parts('root').find((root) => !dialog.contains(root))!,
  };
}

/** Where a toast is rendered: in the dialog, in the page or nowhere. */
function placeOf({ mounted, dialog }: DialogSetup, id: string): string {
  const toast = find(mounted, 'toast', id);
  if (!toast) return 'nowhere';
  return dialog.contains(toast) ? 'dialog' : 'page';
}

export const toastRegionConformance = defineConformance<
  ToastRegionProps,
  ToastRegionState
>(COMPONENT, ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'an empty region is a hidden manual popover with no role and no name',
      async (context) => {
        const { mounted } = await setUp(context);
        const root = mounted.part('root');
        expect(root.getAttribute('popover')).toBe('manual');
        expect(root.hasAttribute('data-empty')).toBe(true);
        expect(isInTopLayer(root)).toBe(false);
        for (const name of [
          'role',
          'aria-label',
          'aria-keyshortcuts',
          'data-expanded',
          'data-paused',
        ]) {
          expect(root.hasAttribute(name), name).toBe(false);
        }
        expect(mounted.parts('toast')).toEqual([]);
        expect(mounted.state()).toEqual({
          toasts: [],
          isEmpty: true,
          isPaused: false,
          isExpanded: false,
        });
      },
      PHASE,
    );

    scenario(
      'with a toast it is a named region in the top layer, and back to empty without one',
      async (context) => {
        const setup = await setUp(context);
        const { mounted, queue } = setup;
        const root = mounted.part('root');
        const { id } = await put(setup, { title: 'Saved' });
        await expect.poll(() => isInTopLayer(root)).toBe(true);
        expect(root.getAttribute('role')).toBe('region');
        expect(root.getAttribute('aria-label')).toBe('Notifications');
        expect(root.getAttribute('aria-keyshortcuts')).toBe('F8');
        expect(root.hasAttribute('data-empty')).toBe(false);
        expect(mounted.state()).toMatchObject({
          isEmpty: false,
          isPaused: false,
          isExpanded: false,
        });

        queue.close(id);
        await expect.poll(() => isInTopLayer(root)).toBe(false);
        expect(root.hasAttribute('data-empty')).toBe(true);
        expect(root.hasAttribute('role')).toBe(false);
        expect(root.hasAttribute('aria-label')).toBe(false);
        expect(root.hasAttribute('aria-keyshortcuts')).toBe(false);
        expect(mounted.state().isEmpty).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a toast is a focusable group named by its title and described by its description',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { id, element } = await put(setup, {
          title: 'Saved',
          description: 'All changes are on the server',
          type: 'success',
        });
        expect(element.getAttribute('role')).toBe('group');
        expect(element.getAttribute('tabindex')).toBe('0');
        expect(element.id).not.toBe('');
        expect(idList(element, 'aria-labelledby')).toEqual([
          find(mounted, 'toastTitle', id)!.id,
        ]);
        expect(idList(element, 'aria-describedby')).toEqual([
          find(mounted, 'toastDescription', id)!.id,
        ]);
        expect(element.hasAttribute('data-front')).toBe(true);
        for (const part of [
          'toast',
          'toastTitle',
          'toastDescription',
          'toastClose',
        ]) {
          expect(find(mounted, part, id)!.getAttribute('data-type'), part).toBe(
            'success',
          );
        }

        const plain = await put(setup, { title: 'Sent' });
        expect(plain.element.hasAttribute('aria-describedby')).toBe(false);
        expect(plain.element.hasAttribute('data-type')).toBe(false);
      },
      PHASE,
    );

    scenario(
      "the action is named by its content, the close part with its toast's title",
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { id } = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo' },
        });
        const action = find(mounted, 'toastAction', id)!;
        expect(action.getAttribute('type')).toBe('button');
        expect(action.hasAttribute('aria-label')).toBe(false);
        expect(pendingAttributes(action)).toEqual(IDLE_ITEM);

        const close = find(mounted, 'toastClose', id)!;
        expect(close.getAttribute('type')).toBe('button');
        expect(close.getAttribute('aria-label')).toBe('Dismiss');
        // Its own name first: "Dismiss Message deleted".
        expect(idList(close, 'aria-labelledby')).toEqual([
          close.id,
          find(mounted, 'toastTitle', id)!.id,
        ]);
      },
      PHASE,
    );

    scenario(
      "the texts are the consumer's",
      async (context) => {
        const setup = await setUp(context, {
          props: {
            regionLabel: 'Meldungen',
            closeLabel: 'Schließen',
            shortcut: 'Alt+T',
          },
        });
        const { mounted } = setup;
        const { id } = await put(setup, { title: 'Gesichert' });
        const root = mounted.part('root');
        expect(root.getAttribute('aria-label')).toBe('Meldungen');
        expect(root.getAttribute('aria-keyshortcuts')).toBe('Alt+T');
        expect(
          find(mounted, 'toastClose', id)!.getAttribute('aria-label'),
        ).toBe('Schließen');
        await mounted.setProps({ shortcut: null });
        expect(root.hasAttribute('aria-keyshortcuts')).toBe(false);
      },
      PHASE,
    );
  });

  group('showing toasts', () => {
    scenario(
      'newest first, reported by toastsChange and the public state',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const first = await put(setup, { title: 'First' });
        const second = await put(setup, { title: 'Second' });
        await expectShown(mounted, [second.id, first.id]);
        expect(first.element.hasAttribute('data-front')).toBe(false);
        expect(second.element.hasAttribute('data-front')).toBe(true);
        expect(mounted.state().toasts.map((toast) => toast.id)).toEqual([
          second.id,
          first.id,
        ]);
        const changes = details(
          mounted,
          'toastsChange',
        ) as ToastRegionState['toasts'][];
        expect(changes.at(-1)!.map((toast) => toast.title)).toEqual([
          'Second',
          'First',
        ]);
      },
      PHASE,
    );

    scenario(
      'shows what the queue got before the region was there',
      async ({ mount, create }) => {
        const queue = create<ToastQueue>('createToastQueue');
        const id = queue.add({ title: 'Early' });
        const mounted = await mount({ template: page(), props: { queue } });
        await expectShown(mounted, [id]);
        await expect.poll(() => isInTopLayer(mounted.part('root'))).toBe(true);
      },
      PHASE,
    );

    scenario(
      'an update, also through add() with its id, changes the toast in place',
      async (context) => {
        const setup = await setUp(context);
        const { mounted, queue } = setup;
        const { id, element } = await put(setup, {
          id: 'upload',
          title: 'Uploading',
        });
        expect(id).toBe('upload');
        expect(queue.update(id, { title: 'Uploaded', type: 'success' })).toBe(
          true,
        );
        await expect
          .poll(() => find(mounted, 'toastTitle', id)!.textContent)
          .toBe('Uploaded');
        await expect
          .poll(() => element.getAttribute('data-type'))
          .toBe('success');
        expect(queue.add({ id, title: 'Ready' })).toBe(id);
        await expect
          .poll(() => find(mounted, 'toastTitle', id)!.textContent)
          .toBe('Ready');
        expect(find(mounted, 'toast', id)).toBe(element);
        expect(shownIds(mounted)).toEqual([id]);

        queue.close(id);
        expect(queue.update(id, { title: 'Too late' })).toBe(false);
        await expectShown(mounted, []);
      },
      PHASE,
    );

    scenario(
      'shows the newest maxVisible; older ones wait and come back',
      async (context) => {
        const setup = await setUp(context, { props: { maxVisible: 2 } });
        const { mounted, queue } = setup;
        const [a, b, c] = ['A', 'B', 'C'].map((title) => queue.add({ title }));
        await expectShown(mounted, [c!, b!]);
        expect(queue.toasts().map((toast) => toast.id)).toEqual([c, b, a]);

        queue.close(c!);
        await expectShown(mounted, [b!, a!]);
        await mounted.setProps({ maxVisible: 1 });
        await expectShown(mounted, [b!]);
        await mounted.setProps({ maxVisible: 3 });
        await expectShown(mounted, [b!, a!]);
        // Waiting closed nothing.
        expect(dismissals(mounted)).toEqual([{ id: c, reason: 'action' }]);
      },
      PHASE,
    );

    scenario(
      'closes a toast once its time is up, with reason timeout',
      async (context) => {
        const setup = await setUp(context);
        const { mounted, queue } = setup;
        const reasons: ToastDismissDetails[] = [];
        const { id, element } = await put(setup, {
          title: 'Saved',
          duration: SHORT,
          onDismiss: (dismissed) => reasons.push(dismissed),
        });
        expect(element.style.getPropertyValue('--toast-duration')).toBe(
          `${SHORT}ms`,
        );
        await expectShown(mounted, []);
        expect(queue.toasts()).toEqual([]);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'timeout' }]);
        expect(reasons).toHaveLength(1);
        expect(reasons[0]).toMatchObject({
          reason: 'timeout',
          source: 'programmatic',
        });
      },
      PHASE,
    );

    scenario(
      'shows for 5 seconds by default; with an action, until dismissed',
      async (context) => {
        const setup = await setUp(context);
        const plain = await put(setup, { title: 'Saved' });
        expect(plain.element.style.getPropertyValue('--toast-duration')).toBe(
          '5000ms',
        );
        const withAction = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo' },
        });
        const timed = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo' },
          duration: 9000,
        });
        expect(
          withAction.element.style.getPropertyValue('--toast-duration'),
        ).toBe('');
        expect(timed.element.style.getPropertyValue('--toast-duration')).toBe(
          '9000ms',
        );
      },
      PHASE,
    );

    scenario(
      "a waiting toast's time stands still",
      async (context) => {
        const setup = await setUp(context, { props: { maxVisible: 1 } });
        const { mounted, queue } = setup;
        const older = queue.add({ title: 'Older', duration: SHORT });
        const newer = await put(setup, { title: 'Newer', duration: null });
        await expectShown(mounted, [newer.id]);
        await pause(LONGER);
        expect(queue.toasts().map((toast) => toast.id)).toEqual([
          newer.id,
          older,
        ]);

        queue.close(newer.id);
        await expect
          .poll(() => dismissals(mounted))
          .toEqual([
            { id: newer.id, reason: 'action' },
            { id: older, reason: 'timeout' },
          ]);
      },
      PHASE,
    );
  });

  group('pauses', () => {
    /** A toast that stays, for the pointer and focus to rest on. */
    const STAYS: ToastOptions = {
      title: 'Stays',
      duration: null,
      action: { label: 'Keep', onAction: () => false },
    };

    /**
     * Mounts with the pointer away: it rests where the scenario before left
     * it, and a toast that renders under it is hovered.
     */
    const setUpAway: typeof setUp = async (context, options) => {
      const setup = await setUp(context, options);
      await context.pointer.move(byId(setup.mounted, 'page'));
      return setup;
    };

    /** Expects a short toast added now to outlive its time. */
    async function expectPaused(setup: Setup): Promise<string> {
      const { mounted } = setup;
      const { id, element } = await put(setup, {
        title: 'Short',
        duration: SHORT,
      });
      expect(mounted.state().isPaused).toBe(true);
      expect(mounted.part('root').hasAttribute('data-paused')).toBe(true);
      await expect.poll(() => element.hasAttribute('data-paused')).toBe(true);
      await pause(LONGER);
      expect(shownIds(mounted)).toContain(id);
      return id;
    }

    /** Expects the timers to run again, and close the short toast. */
    async function expectRunning({ mounted }: Setup, id: string) {
      await expect.poll(() => mounted.state().isPaused).toBe(false);
      expect(mounted.part('root').hasAttribute('data-paused')).toBe(false);
      await expect.poll(() => shownIds(mounted)).not.toContain(id);
    }

    scenario(
      'the pointer over the region, which also expands it',
      async (context) => {
        const setup = await setUpAway(context);
        const { mounted } = setup;
        const stays = await put(setup, STAYS);
        const root = mounted.part('root');
        await context.pointer.move(stays.element);
        await expect.poll(() => mounted.state().isExpanded).toBe(true);
        expect(root.hasAttribute('data-expanded')).toBe(true);
        expect(stays.element.hasAttribute('data-expanded')).toBe(true);
        // It has no time of its own to pause.
        expect(stays.element.hasAttribute('data-paused')).toBe(false);
        const id = await expectPaused(setup);

        await context.pointer.move(byId(mounted, 'page'));
        await expectRunning(setup, id);
        expect(mounted.state().isExpanded).toBe(false);
        expect(root.hasAttribute('data-expanded')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'shouldPauseOnHover false: the pointer only expands it',
      async (context) => {
        const setup = await setUpAway(context, {
          props: { shouldPauseOnHover: false },
        });
        const { mounted } = setup;
        const stays = await put(setup, STAYS);
        await context.pointer.move(stays.element);
        await expect.poll(() => mounted.state().isExpanded).toBe(true);
        expect(mounted.state().isPaused).toBe(false);
        const { id } = await put(setup, { title: 'Short', duration: SHORT });
        await expect.poll(() => shownIds(mounted)).not.toContain(id);
      },
      PHASE,
    );

    scenario(
      'keyboard focus in the region, which also expands it',
      async (context) => {
        const setup = await setUpAway(context);
        const { mounted } = setup;
        const stays = await put(setup, STAYS);
        byId(mounted, 'field').focus();
        await context.keyboard.press('F8');
        expect(activeElement(mounted)).toBe(stays.element);
        expect(mounted.state().isExpanded).toBe(true);
        const id = await expectPaused(setup);

        await context.keyboard.press('F8');
        await expectRunning(setup, id);
        expect(mounted.state().isExpanded).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a mouse press on a button does not hold the timers once the pointer left',
      async (context) => {
        const setup = await setUpAway(context);
        const { mounted } = setup;
        const stays = await put(setup, STAYS);
        await context.pointer.click(find(mounted, 'toastAction', stays.id)!);
        await context.pointer.move(byId(mounted, 'page'));
        await expect.poll(() => mounted.state().isExpanded).toBe(false);
        expect(mounted.state().isPaused).toBe(false);
        const { id } = await put(setup, { title: 'Short', duration: SHORT });
        await expect.poll(() => shownIds(mounted)).not.toContain(id);
        expect(shownIds(mounted)).toEqual([stays.id]);
      },
      PHASE,
    );

    scenario(
      'the window losing focus, unless shouldPauseOnWindowBlur is off',
      async (context) => {
        const setup = await setUpAway(context);
        const { mounted } = setup;
        await put(setup, STAYS);
        window.dispatchEvent(new FocusEvent('blur'));
        await expect.poll(() => mounted.state().isPaused).toBe(true);
        expect(mounted.state().isExpanded).toBe(false);
        const id = await expectPaused(setup);
        window.dispatchEvent(new FocusEvent('focus'));
        await expectRunning(setup, id);

        await mounted.setProps({ shouldPauseOnWindowBlur: false });
        window.dispatchEvent(new FocusEvent('blur'));
        const { id: short } = await put(setup, {
          title: 'Short',
          duration: SHORT,
        });
        await expect.poll(() => shownIds(mounted)).not.toContain(short);
        window.dispatchEvent(new FocusEvent('focus'));
      },
      PHASE,
    );

    scenario(
      'a hidden page, also from the start',
      async (context) => {
        const setup = await setUpAway(context, {
          props: { shouldPauseOnWindowBlur: false },
        });
        const show = hidePage();
        try {
          const id = await expectPaused(setup);
          show();
          await expectRunning(setup, id);
        } finally {
          show();
        }
      },
      PHASE,
    );

    scenario(
      'each reason ends on its own',
      async (context) => {
        const setup = await setUpAway(context);
        const { mounted } = setup;
        const stays = await put(setup, STAYS);
        await context.pointer.move(stays.element);
        await expect.poll(() => mounted.state().isPaused).toBe(true);
        window.dispatchEvent(new FocusEvent('blur'));
        window.dispatchEvent(new FocusEvent('focus'));
        const id = await expectPaused(setup);
        await context.pointer.move(byId(mounted, 'page'));
        await expectRunning(setup, id);
      },
      PHASE,
    );

    scenario(
      'a tap neither expands nor pauses',
      async (context) => {
        const setup = await setUpAway(context);
        const { mounted } = setup;
        const stays = await put(setup, STAYS);
        await context.touch.tap(find(mounted, 'toastTitle', stays.id)!);
        await pause(100);
        expect(mounted.state()).toMatchObject({
          isExpanded: false,
          isPaused: false,
        });
      },
      TOUCH,
    );
  });

  group('closing', () => {
    scenario(
      'the close part closes its toast, also one that is not dismissable',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const reasons: ToastDismissDetails[] = [];
        const stays = await put(setup, { title: 'Stays' });
        const { id } = await put(setup, {
          title: 'Saved',
          isDismissable: false,
          onDismiss: (dismissed) => reasons.push(dismissed),
        });
        await context.pointer.click(find(mounted, 'toastClose', id)!);
        await expectShown(mounted, [stays.id]);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'close' }]);
        expect(reasons).toHaveLength(1);
        expect(reasons[0]).toMatchObject({ reason: 'close', source: 'mouse' });
      },
      PHASE,
    );

    scenario(
      'a tap on the close part closes its toast',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { id } = await put(setup, { title: 'Saved' });
        await context.touch.tap(find(mounted, 'toastClose', id)!);
        await expectShown(mounted, []);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'close' }]);
      },
      TOUCH,
    );

    scenario(
      'close() and closeAll() close with reason action',
      async (context) => {
        const setup = await setUp(context);
        const { mounted, queue } = setup;
        const [a, b, c] = ['A', 'B', 'C'].map((title) => queue.add({ title }));
        await expectShown(mounted, [c!, b!, a!]);
        queue.close(b!);
        await expectShown(mounted, [c!, a!]);
        queue.closeAll();
        await expectShown(mounted, []);
        expect(dismissals(mounted)).toHaveLength(3);
        expect(dismissals(mounted)).toEqual(
          expect.arrayContaining(
            [a, b, c].map((id) => ({ id, reason: 'action' })),
          ),
        );
      },
      PHASE,
    );

    scenario(
      'a closed toast is inert and stays in toasts until its exit animation ends',
      async (context) => {
        const setup = await setUp(context, {
          template: page({ rootClass: 'sc-slow' }),
        });
        const { mounted, queue } = setup;
        const root = mounted.part('root');
        const older = await put(setup, { title: 'Older' });
        const { id, element } = await put(setup, { title: 'Saved' });
        queue.close(id);
        await exits(element);
        expect(element.hasAttribute('data-exiting')).toBe(true);
        expect(element.inert).toBe(true);
        // Reported at once, gone from the queue, and no longer the front one.
        expect(dismissals(mounted)).toEqual([{ id, reason: 'action' }]);
        expect(queue.toasts().map((toast) => toast.id)).toEqual([older.id]);
        expect(element.hasAttribute('data-front')).toBe(false);
        expect(older.element.hasAttribute('data-front')).toBe(true);
        expect(mounted.state().toasts.map((toast) => toast.id)).toEqual([
          id,
          older.id,
        ]);

        endExit(element);
        await expect.poll(() => find(mounted, 'toast', id)).toBeNull();
        expect(mounted.state().toasts.map((toast) => toast.id)).toEqual([
          older.id,
        ]);

        // The last one keeps the region shown until it has left.
        queue.close(older.id);
        await exits(older.element);
        expect(isInTopLayer(root)).toBe(true);
        expect(mounted.state().isEmpty).toBe(false);
        endExit(older.element);
        await expect.poll(() => isInTopLayer(root)).toBe(false);
        expect(mounted.state().isEmpty).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a toast closing under the pointer keeps the region expanded until it has left',
      async (context) => {
        const setup = await setUp(context, {
          template: page({ rootClass: 'sc-slow' }),
        });
        const { mounted } = setup;
        const stays = await put(setup, { title: 'Stays' });
        const { id, element } = await put(setup, { title: 'Saved' });
        await context.pointer.click(find(mounted, 'toastClose', id)!);
        await exits(element);
        await pause(100);
        expect(mounted.state().isExpanded).toBe(true);
        endExit(element);
        await expect.poll(() => find(mounted, 'toast', id)).toBeNull();
        // The region is one toast shorter now, so the pointer is off it.
        await context.pointer.move(byId(mounted, 'page'));
        await expect.poll(() => mounted.state().isExpanded).toBe(false);
        expect(shownIds(mounted)).toEqual([stays.id]);
      },
      PHASE,
    );
  });

  group('announcements', () => {
    scenario(
      'reads the title and the description once, politely; an error assertively',
      async (context) => {
        const { queue } = await setUp(context);
        const heard = await context.listen();
        queue.add({ title: 'Saved' });
        await expect.poll(heard).toEqual(['polite: Saved']);
        queue.add({
          title: 'Saved',
          description: 'All changes are on the server',
        });
        queue.add({ title: 'Upload failed', type: 'error' });
        await expect
          .poll(async () => [...(await heard())].sort())
          .toEqual([
            'assertive: Upload failed',
            'polite: Saved',
            'polite: Saved. All changes are on the server',
          ]);
        await settle();
        expect(await heard()).toHaveLength(3);
      },
      PHASE,
    );

    scenario(
      'politeness decides over the type',
      async (context) => {
        const { queue } = await setUp(context);
        const heard = await context.listen();
        queue.add({ title: 'Lost', type: 'error', politeness: 'polite' });
        await expect.poll(heard).toEqual(['polite: Lost']);
        queue.add({ title: 'Back', politeness: 'assertive' });
        await expect.poll(heard).toEqual(['polite: Lost', 'assertive: Back']);
      },
      PHASE,
    );

    scenario(
      'says that there is an action, and how to get to it',
      async (context) => {
        const { mounted, queue } = await setUp(context);
        const heard = await context.listen();
        queue.add({ title: 'Message deleted', action: { label: 'Undo' } });
        await expect
          .poll(heard)
          .toEqual(['polite: Message deleted. Undo available, press F8']);
        await mounted.setProps({
          actionAnnouncement: (label, shortcut) => `${label} mit ${shortcut}`,
        });
        queue.add({ title: 'Weg', action: { label: 'Zurück' } });
        await expect.poll(heard).toContain('polite: Weg. Zurück mit F8');
        await mounted.setProps({ actionAnnouncement: () => '' });
        queue.add({ title: 'Silent', action: { label: 'Undo' } });
        await expect.poll(heard).toContain('polite: Silent');
      },
      PHASE,
    );

    scenario(
      'reads an update again only when its title, description or type changed',
      async (context) => {
        const { mounted, queue } = await setUp(context);
        const heard = await context.listen();
        const id = queue.add({ title: 'Uploading', duration: null });
        await expect.poll(heard).toEqual(['polite: Uploading']);
        queue.update(id, { data: 50, duration: 9000 });
        await settle();
        expect(await heard()).toEqual(['polite: Uploading']);
        queue.update(id, { title: 'Uploaded' });
        await expect
          .poll(heard)
          .toEqual(['polite: Uploading', 'polite: Uploaded']);
        queue.update(id, { type: 'error' });
        await expect
          .poll(heard)
          .toEqual([
            'polite: Uploading',
            'polite: Uploaded',
            'assertive: Uploaded',
          ]);
        expect(shownIds(mounted)).toEqual([id]);
      },
      PHASE,
    );

    scenario(
      'reads a toast that waits when it first shows, and one that comes back not again',
      async (context) => {
        const { mounted, queue } = await setUp(context, {
          props: { maxVisible: 1 },
        });
        const heard = await context.listen();
        const first = queue.add({ title: 'First' });
        const second = queue.add({ title: 'Second' });
        await expect.poll(heard).toEqual(['polite: Second']);
        queue.close(second);
        await expect.poll(heard).toEqual(['polite: Second', 'polite: First']);

        const third = queue.add({ title: 'Third' });
        await expect.poll(heard).toContain('polite: Third');
        queue.close(third);
        await expectShown(mounted, [first]);
        await settle();
        expect(await heard()).toEqual([
          'polite: Second',
          'polite: First',
          'polite: Third',
        ]);
      },
      PHASE,
    );
  });

  group('buttons', () => {
    scenario(
      'the action runs with its details, then closes the toast',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const runs: ToastActionDetails[] = [];
        const { id } = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo', onAction: (run) => void runs.push(run) },
        });
        await context.pointer.click(find(mounted, 'toastAction', id)!);
        await expectShown(mounted, []);
        expect(runs).toHaveLength(1);
        expect(runs[0]!.source).toBe('mouse');
        expect(dismissals(mounted)).toEqual([{ id, reason: 'press' }]);
      },
      PHASE,
    );

    scenario(
      'an action that returns false keeps the toast; one without a handler closes it',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const kept = await put(setup, {
          title: 'Kept',
          action: { label: 'Keep', onAction: () => false },
        });
        await context.pointer.click(find(mounted, 'toastAction', kept.id)!);
        await pause(100);
        expect(shownIds(mounted)).toEqual([kept.id]);
        const plain = await put(setup, {
          title: 'Plain',
          action: { label: 'OK' },
        });
        await context.pointer.click(find(mounted, 'toastAction', plain.id)!);
        await expectShown(mounted, [kept.id]);
        expect(dismissals(mounted)).toEqual([
          { id: plain.id, reason: 'press' },
        ]);
      },
      PHASE,
    );

    scenario(
      'a Promise keeps the toast open, its time still and the button pending',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        let runs = 0;
        let finish!: (value?: unknown) => void;
        const { id, element } = await put(setup, {
          title: 'Message deleted',
          duration: 60_000,
          action: {
            label: 'Undo',
            onAction() {
              runs++;
              return new Promise((resolve) => (finish = resolve));
            },
          },
        });
        const action = find(mounted, 'toastAction', id)!;
        await context.pointer.click(action);
        expect(pendingAttributes(action)).toEqual(PENDING_ITEM);
        await context.pointer.move(byId(mounted, 'page'));
        await expect.poll(() => mounted.state().isPaused).toBe(false);
        expect(element.hasAttribute('data-paused')).toBe(true);
        // Pressing it again runs nothing.
        await context.pointer.click(action);
        expect(runs).toBe(1);
        expect(shownIds(mounted)).toEqual([id]);

        finish();
        await expectShown(mounted, []);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'press' }]);
      },
      PHASE,
    );

    scenario(
      'a Promise that rejects, or resolves with false, leaves the toast open',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const settled = [
          () => Promise.reject(new Error('offline')),
          () => Promise.resolve(false),
        ];
        const { id } = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo', onAction: () => settled.shift()!() },
        });
        const action = find(mounted, 'toastAction', id)!;
        for (let left = 1; left >= 0; left--) {
          await context.pointer.click(action);
          await expect.poll(() => settled.length).toBe(left);
          await expect.poll(() => pendingAttributes(action)).toEqual(IDLE_ITEM);
          await pause(50);
          expect(shownIds(mounted)).toEqual([id]);
        }
        expect(dismissals(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'an action pending for a second is announced',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { id } = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo', onAction: () => NEVER },
        });
        const heard = await context.listen();
        await context.pointer.click(find(mounted, 'toastAction', id)!);
        await expect
          .poll(async () => (await heard()).includes('polite: Loading'), {
            timeout: 5000,
          })
          .toBe(true);
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'F8 goes to the newest toast and back, also from a text field',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { keyboard } = context;
        await put(setup, { title: 'Older' });
        const newest = await put(setup, { title: 'Newest' });
        const field = byId(mounted, 'field');
        field.focus();
        await keyboard.press('F8');
        expect(activeElement(mounted)).toBe(newest.element);
        expect(newest.element.hasAttribute('data-focused')).toBe(true);
        expect(newest.element.hasAttribute('data-focus-visible')).toBe(true);
        await keyboard.press('F8');
        expect(activeElement(mounted)).toBe(field);
        expect(newest.element.hasAttribute('data-focused')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'without toasts, or with shortcut null, F8 is the page’s',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { keyboard } = context;
        const prevented: boolean[] = [];
        const onKeyDown = (event: KeyboardEvent) => {
          prevented.push(event.defaultPrevented);
        };
        // The window hears a key after every listener on the document.
        window.addEventListener('keydown', onKeyDown);
        try {
          const field = byId(mounted, 'field');
          field.focus();
          await keyboard.press('F8');
          expect(prevented).toEqual([false]);

          await put(setup, { title: 'Saved' });
          await mounted.setProps({ shortcut: null });
          await keyboard.press('F8');
          expect(prevented).toEqual([false, false]);
          expect(activeElement(mounted)).toBe(field);

          await mounted.setProps({ shortcut: 'F9' });
          await keyboard.press('F9');
          expect(activeElement(mounted)).not.toBe(field);
        } finally {
          window.removeEventListener('keydown', onKeyDown);
        }
      },
      PHASE,
    );

    scenario(
      'after F8, Tab goes through each toast and its buttons, then back',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { keyboard } = context;
        const older = await put(setup, { title: 'Older' });
        const newest = await put(setup, {
          title: 'Newest',
          action: { label: 'Undo' },
        });
        const field = byId(mounted, 'field');
        field.focus();
        await keyboard.press('F8');
        for (const [part, id] of [
          ['toastAction', newest.id],
          ['toastClose', newest.id],
          ['toast', older.id],
          ['toastClose', older.id],
        ] as const) {
          await keyboard.tab();
          expect(activeElement(mounted), `${part} ${id}`).toBe(
            find(mounted, part, id),
          );
        }
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(field);

        await keyboard.press('F8');
        expect(activeElement(mounted)).toBe(newest.element);
        await keyboard.tab({ isBackward: true });
        expect(activeElement(mounted)).toBe(field);
      },
      PHASE,
    );

    scenario(
      'Escape closes the focused toast if it is dismissable',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { keyboard } = context;
        const { id } = await put(setup, { title: 'Saved' });
        const fixed = await put(setup, {
          title: 'Fixed',
          isDismissable: false,
        });
        byId(mounted, 'field').focus();
        // Outside the region it closes nothing.
        await keyboard.press('Escape');
        await keyboard.press('F8');
        await keyboard.press('Escape');
        await pause(100);
        expect(shownIds(mounted)).toEqual([fixed.id, id]);
        // From a button in the toast too.
        await keyboard.tab();
        await keyboard.tab();
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(find(mounted, 'toastClose', id));
        await keyboard.press('Escape');
        await expectShown(mounted, [fixed.id]);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'escape' }]);
      },
      PHASE,
    );

    scenario(
      'Enter and Space press a button',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { keyboard } = context;
        const sources: string[] = [];
        const older = await put(setup, { title: 'Older' });
        const newest = await put(setup, {
          title: 'Newest',
          action: {
            label: 'Undo',
            onAction: (run) => void sources.push(run.source),
          },
        });
        byId(mounted, 'field').focus();
        await keyboard.press('F8');
        await keyboard.tab();
        await keyboard.press('Enter');
        await expectShown(mounted, [older.id]);
        expect(sources).toEqual(['keyboard']);
        await expect.poll(() => activeElement(mounted)).toBe(older.element);
        await keyboard.tab();
        await keyboard.press('Space');
        await expectShown(mounted, []);
        expect(dismissals(mounted)).toEqual([
          { id: newest.id, reason: 'press' },
          { id: older.id, reason: 'close' },
        ]);
      },
      PHASE,
    );
  });

  group('focus', () => {
    scenario(
      'a new toast never takes focus',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const field = byId(mounted, 'field');
        field.focus();
        await put(setup, { title: 'Upload failed', type: 'error' });
        await pause(100);
        expect(activeElement(mounted)).toBe(field);
      },
      PHASE,
    );

    scenario(
      'closing the focused toast moves to the next, else the one before, else back',
      async (context) => {
        const setup = await setUp(context, {
          template: page({ hasClose: false }),
        });
        const { mounted } = setup;
        const { keyboard } = context;
        const oldest = await put(setup, { title: 'Oldest' });
        const middle = await put(setup, { title: 'Middle' });
        const newest = await put(setup, { title: 'Newest' });
        const field = byId(mounted, 'field');
        field.focus();
        await keyboard.press('F8');
        await keyboard.tab();
        expect(activeElement(mounted)).toBe(middle.element);
        for (const next of [oldest.element, newest.element, field]) {
          await keyboard.press('Escape');
          await expect.poll(() => activeElement(mounted)).toBe(next);
        }
        await expectShown(mounted, []);
      },
      PHASE,
    );

    scenario(
      'after a mouse press it goes straight back',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const stays = await put(setup, { title: 'Stays' });
        const { id } = await put(setup, { title: 'Saved' });
        const field = byId(mounted, 'field');
        field.focus();
        await context.pointer.click(find(mounted, 'toastClose', id)!);
        await expectShown(mounted, [stays.id]);
        await expect.poll(() => activeElement(mounted)).toBe(field);
      },
      PHASE,
    );

    scenario(
      'with nowhere to go back to, it leaves the region',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const { element } = await put(setup, { title: 'Saved' });
        (activeElement(mounted) as HTMLElement | null)?.blur();
        await context.keyboard.press('F8');
        expect(activeElement(mounted)).toBe(element);
        await context.keyboard.press('Escape');
        await expectShown(mounted, []);
        await expect.poll(() => activeElement(mounted)).toBe(document.body);
      },
      PHASE,
    );
  });

  group('over other layers', () => {
    scenario(
      'a popover below stays open for a press, focus and Escape in a toast',
      async (context) => {
        const popover = nested(
          'popover',
          {},
          h('button', { part: 'trigger' }, 'Size'),
          h(
            'div',
            { part: 'root', 'aria-label': 'Size' },
            h('input', { id: 'width', 'aria-label': 'Width' }),
          ),
        );
        const setup = await setUp(context, { template: [popover, ...page()] });
        const { mounted } = setup;
        const { keyboard, pointer } = context;
        const partOf = (part: string) =>
          mounted.container.querySelector<HTMLElement>(
            partSelector('popover', part),
          )!;
        const first = await put(setup, { title: 'First' });
        await pointer.click(partOf('trigger'));
        const panel = partOf('root');
        await expect.poll(() => isInTopLayer(panel)).toBe(true);
        const width = byId(mounted, 'width');
        width.focus();

        const second = await put(setup, { title: 'Second' });
        await pointer.click(find(mounted, 'toastClose', second.id)!);
        await expectShown(mounted, [first.id]);
        expect(isInTopLayer(panel)).toBe(true);

        width.focus();
        await keyboard.press('F8');
        expect(activeElement(mounted)).toBe(first.element);
        expect(isInTopLayer(panel)).toBe(true);
        await keyboard.press('Escape');
        await expectShown(mounted, []);
        await pause(100);
        expect(isInTopLayer(panel)).toBe(true);
        expect(activeElement(mounted)).toBe(width);
      },
      PHASE,
    );
  });

  group('over a modal dialog', () => {
    scenario(
      'toasts move into the region of an open dialog and back, playing no animation and keeping focus where the dialog put it',
      async (context) => {
        const setup = await setUpDialog(context, { rootClass: 'sc-slow' });
        const { mounted, dialog, trigger, outside } = setup;
        const { id } = await put(setup, { title: 'Saved' });
        expect(placeOf(setup, id)).toBe('page');

        await context.pointer.click(trigger);
        await expect.poll(() => placeOf(setup, id)).toBe('dialog');
        expect(mounted.parts('toast')).toHaveLength(1);
        expect(outside.hasAttribute('data-empty')).toBe(true);
        expect(isInTopLayer(outside)).toBe(false);
        const inside = dialog.querySelector(partSelector(COMPONENT, 'root'))!;
        expect(isInTopLayer(inside)).toBe(true);
        expect(inside.contains(activeElement(mounted))).toBe(false);
        expect(dialog.contains(activeElement(mounted))).toBe(true);

        const added = await put(setup, { title: 'Sent' });
        expect(placeOf(setup, added.id)).toBe('dialog');

        await context.keyboard.press('Escape');
        await expect.poll(() => placeOf(setup, id)).toBe('page');
        expect(mounted.parts('toast')).toHaveLength(2);
        expect(inside.hasAttribute('data-empty')).toBe(true);
        expect(dismissals(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a toast in the dialog can be pressed and focused, and its Escape leaves the dialog open',
      async (context) => {
        const setup = await setUpDialog(context);
        const { mounted, dialog, trigger } = setup;
        const { keyboard, pointer } = context;
        await pointer.click(trigger);
        await expect.poll(() => dialog.matches(':modal')).toBe(true);
        const reasons: string[] = [];
        const onDismiss = ({ reason }: ToastDismissDetails) =>
          reasons.push(reason);
        const first = await put(setup, { title: 'First', onDismiss });
        const second = await put(setup, { title: 'Second', onDismiss });
        await pointer.click(find(mounted, 'toastClose', second.id)!);
        await expectShown(mounted, [first.id]);
        expect(dialog.matches(':modal')).toBe(true);

        const name = byId(mounted, 'name');
        name.focus();
        await keyboard.press('F8');
        expect(activeElement(mounted)).toBe(first.element);
        await keyboard.press('Escape');
        await expectShown(mounted, []);
        await expect.poll(() => activeElement(mounted)).toBe(name);
        expect(dialog.matches(':modal')).toBe(true);
        expect(reasons).toEqual(['close', 'escape']);
      },
      PHASE,
    );

    scenario(
      'a toast is read once, wherever it moves, and is heard over the dialog',
      async (context) => {
        const setup = await setUpDialog(context);
        const { mounted, queue, dialog, trigger } = setup;
        const heard = await context.listen();
        const { id } = await put(setup, { title: 'Saved' });
        await expect.poll(heard).toEqual(['polite: Saved']);
        await context.pointer.click(trigger);
        await expect.poll(() => placeOf(setup, id)).toBe('dialog');
        queue.add({ title: 'Sent' });
        await expect.poll(heard).toEqual(['polite: Saved', 'polite: Sent']);
        await context.pointer.click(
          dialog.querySelector(partSelector('dialog', 'close'))!,
        );
        await expect.poll(() => placeOf(setup, id)).toBe('page');
        await settle();
        expect(await heard()).toEqual(['polite: Saved', 'polite: Sent']);
        expect(mounted.parts('toast')).toHaveLength(2);
      },
      PHASE,
    );

    scenario(
      'without a region in the dialog, a toast is read and waits in the page',
      async (context) => {
        const setup = await setUpDialog(context, { hasRegion: false });
        const { mounted, dialog, trigger, queue } = setup;
        const { keyboard } = context;
        await context.pointer.click(trigger);
        await expect.poll(() => dialog.matches(':modal')).toBe(true);
        const heard = await context.listen();
        const id = queue.add({ title: 'Saved', duration: SHORT });
        await expect.poll(heard).toEqual(['polite: Saved']);
        await pause(LONGER);
        expect(placeOf(setup, id)).toBe('page');
        expect(mounted.state().isPaused).toBe(true);
        // Nothing to go to: the page is inert.
        await keyboard.press('F8');
        expect(dialog.contains(activeElement(mounted))).toBe(true);

        await keyboard.press('Escape');
        await expect
          .poll(() => dismissals(mounted))
          .toEqual([{ id, reason: 'timeout' }]);
      },
      PHASE,
    );

    scenario(
      'a native dialog the page opens itself counts too',
      async (context) => {
        const { mount, create } = context;
        const queue = create<ToastQueue>('createToastQueue');
        const mounted = await mount({
          template: [
            ...page(),
            h(
              'dialog',
              { id: 'native', 'aria-label': 'Native' },
              h('input', { id: 'inside', 'aria-label': 'Inside' }),
              nested(COMPONENT, { queue }, region()),
            ),
          ],
          props: { queue },
          events: EVENTS,
        });
        const native = byId(mounted, 'native') as HTMLDialogElement;
        native.showModal();
        const id = queue.add({ title: 'Saved' });
        await rendered(mounted, 'toast', id);
        expect(native.contains(find(mounted, 'toast', id))).toBe(true);
        native.close();
        await expect
          .poll(() => {
            const toast = find(mounted, 'toast', id);
            return toast !== null && !native.contains(toast);
          })
          .toBe(true);
      },
      PHASE,
    );
  });

  group('rendering', () => {
    scenario(
      "a change of toasts never renders the region's owner; hover, focus and pauses render nothing",
      async (context) => {
        let rowRenders = 0;
        const setup = await setUp(context, {
          template: page({ onRender: () => rowRenders++ }),
        });
        const { mounted, queue } = setup;
        const { keyboard, pointer } = context;
        const renders = mounted.renderCount();
        const { id, element } = await put(setup, { title: 'Saved' });
        await expect
          .poll(() => element.hasAttribute('data-entering'))
          .toBe(false);
        const rowsAfterAdding = rowRenders;

        await pointer.move(element);
        await expect.poll(() => mounted.state().isPaused).toBe(true);
        await pointer.move(byId(mounted, 'page'));
        await expect.poll(() => mounted.state().isPaused).toBe(false);
        byId(mounted, 'field').focus();
        await keyboard.press('F8');
        await keyboard.press('F8');
        window.dispatchEvent(new FocusEvent('blur'));
        window.dispatchEvent(new FocusEvent('focus'));
        await pause(100);
        expect(rowRenders).toBe(rowsAfterAdding);

        queue.close(id);
        await expectShown(mounted, []);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads the region, each toast and its buttons',
      async (context) => {
        const setup = await setUp(context);
        await put(setup, { title: 'Saved' });
        await put(setup, {
          title: 'Message deleted',
          description: 'It was a draft',
          action: { label: 'Undo' },
        });
        const phrases = await context.spoken();
        for (const phrase of [
          'region, Notifications, key shortcuts F8',
          'group, Message deleted, It was a draft',
          'button, Undo',
          'button, Dismiss Message deleted',
          'group, Saved',
          'button, Dismiss Saved',
        ]) {
          expect(phrases).toContain(phrase);
        }
      },
      PHASE,
    );

    scenario(
      'reads no empty region, and a pending action as disabled and busy',
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        expect((await context.spoken()).join('\n')).not.toContain('region');
        const { id } = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo', onAction: () => NEVER },
        });
        await context.pointer.click(find(mounted, 'toastAction', id)!);
        const phrases = await context.spoken();
        const undo = phrases.find((phrase) =>
          phrase.startsWith('button, Undo'),
        );
        expect(undo).toContain('disabled');
        expect(undo).toContain('busy');
      },
      PHASE,
    );
  });

  group('agent bridge', () => {
    const listed = () =>
      createAgent()
        .snapshot()
        .filter((entry) => entry.component === COMPONENT && !entry.offPage);

    scenario(
      'lists the region only while it has toasts, which are its items',
      async (context) => {
        const setup = await setUp(context);
        expect(listed()).toEqual([]);
        const saved = await put(setup, { title: 'Saved' });
        expect(listed()).toHaveLength(1);
        expect(listed()[0]).toMatchObject({
          label: 'Notifications',
          items: [{ value: saved.id, label: 'Saved' }],
          actions: ['close'],
        });
        const deleted = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo' },
        });
        expect(listed()[0]).toMatchObject({
          items: [
            { value: deleted.id, label: 'Message deleted' },
            { value: saved.id, label: 'Saved' },
          ],
          actions: ['close', 'press'],
        });
      },
      PHASE,
    );

    scenario(
      "takes an agent's close and press; one that isn't dismissable refuses",
      async (context) => {
        const setup = await setUp(context);
        const { mounted } = setup;
        const runs: string[] = [];
        const reasons: ToastDismissDetails[] = [];
        const saved = await put(setup, {
          title: 'Saved',
          onDismiss: (dismissed) => reasons.push(dismissed),
        });
        const deleted = await put(setup, {
          title: 'Message deleted',
          action: {
            label: 'Undo',
            onAction: (run) => void runs.push(run.source),
          },
        });
        const fixed = await put(setup, {
          title: 'Fixed',
          isDismissable: false,
        });
        const act = (action: string, title: string) =>
          createAgent().act({
            steps: [{ ref: 'Notifications', action, args: [title] }],
          });

        expect((await act('close', 'Saved')).ok).toBe(true);
        await expectShown(mounted, [fixed.id, deleted.id]);
        expect(reasons[0]).toMatchObject({ reason: 'action', source: 'agent' });

        expect((await act('press', 'Message deleted')).ok).toBe(true);
        await expectShown(mounted, [fixed.id]);
        expect(runs).toEqual(['agent']);

        expect((await act('close', 'Fixed')).ok).toBe(false);
        expect(dismissals(mounted)).toEqual([
          { id: saved.id, reason: 'action' },
          { id: deleted.id, reason: 'press' },
        ]);
      },
      PHASE,
    );
  });

  group('real screen readers', () => {
    scenario(
      'reads a new toast with focus elsewhere, and Tab reads it and its buttons',
      async (context) => {
        const { screenReader } = context;
        const heard = {
          voiceover: {
            toast: /Message deleted,? group/,
            action: /Undo,? button/,
            close: /Dismiss Message deleted,? button/,
          },
          nvda: {
            toast: /Message deleted, grouping/,
            action: /Undo, button/,
            close: /Dismiss Message deleted, button/,
          },
        }[screenReader.name];
        const setup = await setUp(context);
        const field = byId(setup.mounted, 'field');
        await screenReader.startFrom(field);

        const { element } = await put(setup, {
          title: 'Message deleted',
          action: { label: 'Undo' },
        });
        // No key was pressed, so nothing waits for the speech.
        let spoken = '';
        await expect
          .poll(async () => (spoken += await screenReader.spoken()), {
            timeout: 10_000,
          })
          .toMatch(/Message deleted\. Undo available, press F8/);
        expect(document.activeElement).toBe(field);

        await screenReader.press('Tab');
        expect(document.activeElement).toBe(element);
        expect.soft(await screenReader.spoken()).toMatch(heard.toast);
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.action);
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.close);
      },
      { ...PHASE, needs: ['screenReader'] },
    );
  });
});
