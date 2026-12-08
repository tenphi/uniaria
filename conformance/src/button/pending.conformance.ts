/**
 * Button's pending state, from the Button spec's Pending section (owner,
 * 2026-12-08, #362; decision D1) and the change details spec's Action
 * events. A Promise that `onPress` returns, or passes to
 * `details.waitUntil()`, makes the button pending until it settles; so does
 * `isPending`. While pending it is `aria-disabled` and `aria-busy`, keeps
 * focus, refuses presses, submits no form and follows no link, and a wait
 * that outlasts a second is announced.
 *
 * Phase 25. Scenarios pass the consumer's handler as `onPress`: React and
 * Vue pass it as the callback, and custom elements call it from a `press`
 * listener with the event as its details, handing a Promise it returns to
 * `event.waitUntil()`, as their consumers do.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { TemplateAttrs } from '@uniaria/testing';
import { expect } from 'vitest';

import type { ActionDetails, ButtonProps, ButtonState } from './types';

const PHASE = { phase: 25 } as const;

const PRESS_EVENTS = ['pressStart', 'pressEnd', 'press'];

const save = (attrs: TemplateAttrs = {}) =>
  h('button', { part: 'root', ...attrs }, 'Save');

const docs = (attrs: TemplateAttrs = {}) =>
  h('a', { part: 'root', ...attrs }, 'Docs');

interface Deferred {
  readonly promise: Promise<void>;
  resolve(): void;
  reject(reason: unknown): void;
}

function deferred(): Deferred {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The attributes pending writes on the root, as the spec's ARIA table has them. */
function pendingAttributes(root: HTMLElement) {
  return {
    ariaDisabled: root.getAttribute('aria-disabled'),
    ariaBusy: root.getAttribute('aria-busy'),
    hasDataPending: root.hasAttribute('data-pending'),
  };
}

const PENDING = {
  ariaDisabled: 'true',
  ariaBusy: 'true',
  hasDataPending: true,
};

const IDLE = { ariaDisabled: null, ariaBusy: null, hasDataPending: false };

/** The live-region phrases heard so far that carry `text`. */
async function heardOf(
  heard: () => Promise<string[]>,
  text: string,
): Promise<string[]> {
  return (await heard()).filter((phrase) => phrase.includes(text));
}

/** Records whether each event of `type` reached the document prevented. */
function watchDefault(type: string, shouldPreventAfterwards = false) {
  const log: boolean[] = [];
  const listener = (event: Event) => {
    log.push(event.defaultPrevented);
    if (shouldPreventAfterwards) event.preventDefault();
  };
  document.addEventListener(type, listener);
  return {
    log,
    stop: () => document.removeEventListener(type, listener),
  };
}

export const buttonPendingConformance = defineConformance<
  ButtonProps,
  ButtonState
>('button', ({ scenario, group }) => {
  group('waiting', () => {
    scenario(
      'a Promise onPress returns keeps the button pending until it resolves: aria-disabled, aria-busy and data-pending, with focus and the tab order kept',
      async ({ mount, keyboard }) => {
        const work = deferred();
        const mounted = await mount({
          template: save(),
          props: { onPress: () => work.promise },
          events: ['press'],
        });
        const root = mounted.part();
        expect(pendingAttributes(root)).toEqual(IDLE);
        expect(mounted.state().isPending).toBe(false);

        root.focus();
        await keyboard.press('Enter');
        expect(mounted.eventNames()).toEqual(['press']);
        expect(pendingAttributes(root)).toEqual(PENDING);
        expect(mounted.state()).toMatchObject({
          isPending: true,
          isDisabled: false,
        });
        // Pending isn't disabled: the element stays focusable and in the
        // tab order, and keeps focus.
        expect(root.hasAttribute('disabled')).toBe(false);
        expect(root.hasAttribute('data-disabled')).toBe(false);
        expect(root.getAttribute('tabindex')).toBe('0');
        expect(document.activeElement).toBe(root);

        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
        expect(pendingAttributes(root)).toEqual(IDLE);
        expect(document.activeElement).toBe(root);
      },
      PHASE,
    );

    scenario(
      'details.waitUntil() keeps it pending as a returned Promise does; several waits settle together, and a call after the handler returned throws',
      async ({ mount, keyboard, pointer }) => {
        const first = deferred();
        const second = deferred();
        const sources: string[] = [];
        let late: ActionDetails | undefined;
        const mounted = await mount({
          template: save(),
          props: {
            onPress: (_event, details) => {
              sources.push(details.source);
              if (late) return;
              late = details;
              details.waitUntil(first.promise);
              details.waitUntil(second.promise);
            },
          },
        });
        const root = mounted.part();
        root.focus();
        await keyboard.press('Enter');
        expect(sources).toEqual(['keyboard']);
        expect(mounted.state().isPending).toBe(true);
        expect(() => late!.waitUntil(Promise.resolve())).toThrow();

        first.resolve();
        await pause(100);
        expect(mounted.state().isPending).toBe(true);
        expect(pendingAttributes(root)).toEqual(PENDING);
        second.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);

        await pointer.click(root);
        expect(sources).toEqual(['keyboard', 'mouse']);
        expect(mounted.state().isPending).toBe(false);
      },
      PHASE,
    );

    scenario(
      'presses are refused while pending: no press events and no data-pressed, from the pointer, Enter or Space',
      async ({ mount, keyboard, pointer }) => {
        const work = deferred();
        let calls = 0;
        const mounted = await mount({
          template: save(),
          props: {
            onPress: () => {
              calls++;
              return work.promise;
            },
          },
          events: PRESS_EVENTS,
        });
        const root = mounted.part();
        await pointer.click(root);
        expect(mounted.eventNames()).toEqual([
          'pressStart',
          'pressEnd',
          'press',
        ]);
        expect(mounted.state().isPending).toBe(true);
        mounted.clearEvents();

        await pointer.down(root);
        expect(root.hasAttribute('data-pressed')).toBe(false);
        expect(mounted.state().isPressed).toBe(false);
        await pointer.up();
        root.focus();
        await keyboard.down('Enter');
        expect(root.hasAttribute('data-pressed')).toBe(false);
        await keyboard.up('Enter');
        await keyboard.press('Space');
        expect(mounted.eventNames()).toEqual([]);
        expect(calls).toBe(1);

        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
        await keyboard.press('Enter');
        expect(mounted.eventNames()).toEqual([
          'pressStart',
          'pressEnd',
          'press',
        ]);
        expect(calls).toBe(2);
      },
      PHASE,
    );

    scenario(
      'a rejection ends pending, never surfaces as an unhandled rejection, and the next press runs',
      async ({ mount, keyboard }) => {
        let work = deferred();
        const mounted = await mount({
          template: save(),
          props: { onPress: () => work.promise },
          events: ['press'],
        });
        const root = mounted.part();
        root.focus();
        await keyboard.press('Enter');
        expect(mounted.state().isPending).toBe(true);

        const failed = work;
        work = deferred();
        failed.reject(new Error('Offline'));
        await expect.poll(() => mounted.state().isPending).toBe(false);
        expect(pendingAttributes(root)).toEqual(IDLE);

        await keyboard.press('Enter');
        expect(mounted.eventNames()).toEqual(['press', 'press']);
        expect(mounted.state().isPending).toBe(true);
        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
      },
      PHASE,
    );

    scenario(
      'isPending makes it pending while true, and it stays pending while either the prop or a wait holds',
      async ({ mount, keyboard }) => {
        const work = deferred();
        const mounted = await mount({
          template: save(),
          props: { isPending: true, onPress: () => work.promise },
          events: ['press'],
        });
        const root = mounted.part();
        expect(pendingAttributes(root)).toEqual(PENDING);
        expect(mounted.state().isPending).toBe(true);
        root.focus();
        await keyboard.press('Enter');
        expect(mounted.eventNames()).toEqual([]);

        await mounted.setProps({ isPending: false });
        expect(pendingAttributes(root)).toEqual(IDLE);
        expect(mounted.state().isPending).toBe(false);

        await keyboard.press('Enter');
        expect(mounted.eventNames()).toEqual(['press']);
        await mounted.setProps({ isPending: true });
        work.resolve();
        await pause(100);
        expect(mounted.state().isPending).toBe(true);
        expect(pendingAttributes(root)).toEqual(PENDING);
        await mounted.setProps({ isPending: false });
        expect(mounted.state().isPending).toBe(false);
        expect(pendingAttributes(root)).toEqual(IDLE);
      },
      PHASE,
    );

    scenario(
      'a press under way when isPending turns true is cancelled',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: save(),
          events: PRESS_EVENTS,
        });
        const root = mounted.part();
        await pointer.down(root);
        await mounted.setProps({ isPending: true });
        expect(mounted.eventNames()).toEqual(['pressStart', 'pressEnd']);
        expect(root.hasAttribute('data-pressed')).toBe(false);
        await pointer.up();
        expect(mounted.eventNames()).toEqual(['pressStart', 'pressEnd']);
      },
      PHASE,
    );

    scenario(
      'a disabled button that is pending reads disabled, with aria-busy and data-pending',
      async ({ mount }) => {
        const mounted = await mount({
          template: save(),
          props: { isDisabled: true, isPending: true },
        });
        const root = mounted.part();
        expect(root.hasAttribute('disabled')).toBe(true);
        expect(root.hasAttribute('data-disabled')).toBe(true);
        expect(root.getAttribute('aria-busy')).toBe('true');
        expect(root.hasAttribute('data-pending')).toBe(true);
        expect(mounted.state()).toMatchObject({
          isDisabled: true,
          isPending: true,
        });
      },
      PHASE,
    );

    scenario(
      'going pending and back renders the owner zero times',
      async ({ mount, keyboard }) => {
        const work = deferred();
        const mounted = await mount({
          template: save(),
          props: { onPress: () => work.promise },
          events: ['press'],
        });
        const renders = mounted.renderCount();
        mounted.part().focus();
        await keyboard.press('Enter');
        expect(mounted.state().isPending).toBe(true);
        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  group('forms and links', () => {
    scenario(
      'a pending submit button submits its form once: a press, Enter on it and Enter in a field submit nothing more',
      async ({ mount, keyboard, pointer }) => {
        const work = deferred();
        const mounted = await mount({
          template: h(
            'form',
            null,
            h('input', { id: 'title', 'aria-label': 'Title' }),
            save(),
          ),
          props: { type: 'submit', onPress: () => work.promise },
          events: ['press'],
        });
        const root = mounted.part();
        const form = mounted.container.querySelector('form')!;
        const field = mounted.container.querySelector<HTMLElement>('#title')!;
        let submits = 0;
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submits++;
        });

        root.focus();
        await keyboard.press('Enter');
        expect(submits).toBe(1);
        expect(mounted.state().isPending).toBe(true);

        await keyboard.press('Enter');
        await keyboard.press('Space');
        await pointer.click(root);
        // Implicit submission clicks the form's submit button.
        field.focus();
        await keyboard.press('Enter');
        expect(submits).toBe(1);
        expect(mounted.eventNames()).toEqual(['press']);

        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
        root.focus();
        await keyboard.press('Enter');
        expect(submits).toBe(2);
      },
      PHASE,
    );

    scenario(
      'a pending link keeps its href and follows no click until it settles',
      async ({ mount, keyboard, pointer }) => {
        const work = deferred();
        const mounted = await mount({
          template: docs(),
          props: { href: '#uni-docs', onPress: () => work.promise },
          events: ['press'],
        });
        const root = mounted.part();
        // Records whether UniAria prevented the link's click, then stops the
        // navigation itself so the test page stays put.
        const click = watchDefault('click', true);
        root.focus();
        await keyboard.press('Enter');
        expect(mounted.eventNames()).toEqual(['press']);
        expect(click.log).toEqual([false]);
        expect(mounted.state().isPending).toBe(true);
        expect(root.getAttribute('href')).toBe('#uni-docs');
        expect(pendingAttributes(root)).toEqual(PENDING);

        await keyboard.press('Enter');
        await pointer.click(root);
        expect(mounted.eventNames()).toEqual(['press']);
        // The pointer's click at least reached the document, prevented; a
        // key may cause none.
        expect(click.log.length).toBeGreaterThan(1);
        expect(click.log.slice(1)).not.toContain(false);

        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
        const settled = click.log.length;
        await pointer.click(root);
        click.stop();
        expect(click.log.slice(settled)).toEqual([false]);
        expect(mounted.eventNames()).toEqual(['press', 'press']);
      },
      PHASE,
    );
  });

  // Each scenario says its own text, so a late announcement from another
  // can't count.
  group('announcement', () => {
    scenario(
      'once pending for a second, it says "Loading" politely, once, and nothing on settle',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const work = deferred();
        const mounted = await mount({
          template: save(),
          props: { onPress: () => work.promise },
        });
        mounted.part().focus();
        await keyboard.press('Enter');
        await pause(600);
        expect(await heardOf(heard, 'Loading')).toEqual([]);
        await expect
          .poll(() => heardOf(heard, 'Loading'), { timeout: 2000 })
          .toEqual(['polite: Loading']);
        await pause(1200);
        expect(await heardOf(heard, 'Loading')).toEqual(['polite: Loading']);

        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
        await pause(500);
        expect(await heard()).toEqual(['polite: Loading']);
      },
      PHASE,
    );

    scenario(
      'a wait that settles within a second says nothing',
      async ({ mount, keyboard, listen }) => {
        const heard = await listen();
        const work = deferred();
        const mounted = await mount({
          template: save(),
          props: {
            pendingAnnouncement: 'Saving quickly',
            onPress: () => work.promise,
          },
        });
        mounted.part().focus();
        await keyboard.press('Enter');
        await pause(300);
        work.resolve();
        await expect.poll(() => mounted.state().isPending).toBe(false);
        await pause(1500);
        expect(await heardOf(heard, 'Saving quickly')).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'pendingAnnouncement changes what it says, for isPending too, and an empty one says nothing',
      async ({ mount, listen }) => {
        const heard = await listen();
        const named = await mount({
          template: save(),
          props: { pendingAnnouncement: 'Saving the draft' },
        });
        const silent = await mount({
          template: save(),
          props: { pendingAnnouncement: '' },
        });
        await named.setProps({ isPending: true });
        await silent.setProps({ isPending: true });
        await expect
          .poll(() => heardOf(heard, 'Saving the draft'), { timeout: 2500 })
          .toEqual(['polite: Saving the draft']);
        await pause(500);
        expect(await heard()).toEqual(['polite: Saving the draft']);
        await named.setProps({ isPending: false });
        await silent.setProps({ isPending: false });
      },
      PHASE,
    );
  });

  group('spoken output', () => {
    scenario(
      'reads a pending button as busy and disabled, and as before once it settles',
      async ({ mount, spoken }) => {
        const mounted = await mount({
          template: save(),
          props: { isPending: true },
        });
        expect(await spoken()).toContain('button, Save, busy, disabled');
        await mounted.setProps({ isPending: false });
        const phrases = await spoken();
        expect(phrases).toContain('button, Save');
        expect(
          phrases.some(
            (phrase) => phrase.includes('busy') || phrase.includes('disabled'),
          ),
        ).toBe(false);
      },
      PHASE,
    );

    scenario(
      'reads a pending link as a busy, disabled link',
      async ({ mount, spoken }) => {
        await mount({
          template: docs(),
          props: { href: '/docs', isPending: true },
        });
        expect(await spoken()).toContain('link, Docs, busy, disabled');
      },
      PHASE,
    );
  });
});
