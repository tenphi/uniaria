/**
 * ToastRegion conformance, step 2 of the spec approved by @tenphi on
 * 2026-12-22 (`packages/core/src/components/toast-region/spec.md`, Pointer
 * and touch): swiping a toast away. Where a swipe starts, how the toast
 * follows the pointer, when letting go closes it, what puts it back, and
 * what it leaves to the browser: text selection, scrolling and buttons.
 *
 * Phase 37. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 *
 * No scenario flicks: a flick is a matter of milliseconds, which real input
 * doesn't keep on a busy machine, so the implementation's own tests check
 * it. A pointer that should let go without one rests first (`letGo()`).
 */

import { defineConformance, h } from '@uniaria/testing';
import type { PointerInput, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import { byId, pause } from '../menu/fixtures';
import {
  COMPONENT,
  dismissals,
  endExit,
  exits,
  expectShown,
  find,
  page,
  put,
  setUp,
  shownIds,
} from './fixtures';
import type { MountedRegion, RegionOptions } from './fixtures';
import type {
  ToastDismissDetails,
  ToastRegionProps,
  ToastRegionState,
  ToastSwipeDirection,
} from './types';

const PHASE = { phase: 37 } as const;
const TOUCH = { phase: 37, needs: ['touch'] } as const;

/** The centre of the newest toast, which is 220 by 40 px. */
const X = 207;
const Y = 220;

/** Where the pointer goes, in px from that centre. */
const STOPS = [
  [6, 0],
  [60, 0],
  [130, 0],
  [-60, 0],
  [-130, 0],
  [0, 60],
  [0, -60],
] as const;

type Stop = (typeof STOPS)[number];

const stopId = ([x, y]: Stop) => `stop-${x}-${y}`;

/**
 * The page with the region away from the viewport's edges, so a pointer has
 * room to go every way, and toasts that follow it as a consumer's would.
 */
function swipePage(options: RegionOptions = {}): TemplateNode[] {
  return [
    ...page({ ...options, rootClass: `sc-middle ${options.rootClass ?? ''}` }),
    h(
      'style',
      null,
      `.sc-middle { inset: ${Y - 20}px auto auto ${X - 110}px }` +
        ' .sc-middle .sc-toast { translate: var(--swipe-x, 0) var(--swipe-y, 0) }' +
        ' .sc-stop { position: fixed; width: 2px; height: 2px; pointer-events: none }',
    ),
    ...STOPS.map((stop) =>
      h('div', {
        id: stopId(stop),
        class: 'sc-stop',
        style: `left: ${X + stop[0] - 1}px; top: ${Y + stop[1] - 1}px`,
      }),
    ),
  ];
}

const to = (mounted: MountedRegion, ...stop: Stop) =>
  byId(mounted, stopId(stop));

/** How far a toast was moved, in px. */
function moved(toast: Element): { readonly x: number; readonly y: number } {
  const style = getComputedStyle(toast);
  const px = (name: string) =>
    Number.parseFloat(style.getPropertyValue(name) || '0');
  return { x: px('--swipe-x'), y: px('--swipe-y') };
}

const isSwiping = (toast: Element) => toast.hasAttribute('data-swiping');

/** A toast at rest where the region puts it, and not closing. */
function expectAtRest(toast: Element): void {
  expect(isSwiping(toast)).toBe(false);
  expect(moved(toast)).toEqual({ x: 0, y: 0 });
  expect(toast.hasAttribute('data-exiting')).toBe(false);
}

/** Lets go once the pointer has rested, so it isn't a flick. */
async function letGo(pointer: Pick<PointerInput, 'up'>): Promise<void> {
  await pause(150);
  await pointer.up();
}

export const toastRegionSwipeConformance = defineConformance<
  ToastRegionProps,
  ToastRegionState
>(COMPONENT, ({ scenario, group }) => {
  group('swiping', () => {
    scenario(
      'after 8 px a toast follows the pointer, and let go past half its width it closes with reason drag',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, {
          template: swipePage({ rootClass: 'sc-slow' }),
        });
        const { mounted } = setup;
        const other = await put(setup, { title: 'Sent' });
        const heard: ToastDismissDetails[] = [];
        const { id, element } = await put(setup, {
          title: 'Saved',
          onDismiss: (details) => heard.push(details),
        });

        await pointer.down(element);
        await pointer.move(to(mounted, 6, 0));
        expectAtRest(element);

        await pointer.move(to(mounted, 60, 0));
        expect(isSwiping(element)).toBe(true);
        expect(moved(element).x).toBeCloseTo(60, 0);
        expect(moved(element).y).toBe(0);
        expect(isSwiping(other.element)).toBe(false);

        await pointer.move(to(mounted, 130, 0));
        expect(moved(element).x).toBeCloseTo(130, 0);
        expect(dismissals(mounted)).toEqual([]);

        await letGo(pointer);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'drag' }]);
        expect(heard).toHaveLength(1);
        expect(heard[0]).toMatchObject({ reason: 'drag' });

        // The exit animation goes on from where the pointer left it.
        await exits(element);
        expect(element.hasAttribute('data-exiting')).toBe(true);
        expect(element.inert).toBe(true);
        expect(isSwiping(element)).toBe(false);
        expect(element.getAttribute('data-swipe')).toBe('end');
        expect(moved(element).x).toBeCloseTo(130, 0);
        endExit(element);
        await expect.poll(() => find(mounted, 'toast', id)).toBe(null);
        await expectShown(mounted, [other.id]);
      },
      PHASE,
    );

    scenario(
      'let go before half its width, it goes back',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { id, element } = await put(setup, { title: 'Saved' });
        await pointer.down(element);
        await pointer.move(to(mounted, 60, 0));
        expect(isSwiping(element)).toBe(true);
        await letGo(pointer);
        expectAtRest(element);
        expect(element.hasAttribute('data-swipe')).toBe(false);
        expect(dismissals(mounted)).toEqual([]);
        expect(shownIds(mounted)).toEqual([id]);
      },
      PHASE,
    );

    const ways: readonly (readonly [ToastSwipeDirection, Stop])[] = [
      ['start', [-130, 0]],
      ['up', [0, -60]],
      ['down', [0, 60]],
    ];
    for (const [direction, stop] of ways) {
      scenario(
        `swipeDirections ['${direction}']: that way closes it`,
        async (context) => {
          const { pointer } = context;
          const setup = await setUp(context, {
            template: swipePage({ rootClass: 'sc-slow' }),
            props: { swipeDirections: [direction] },
          });
          const { mounted } = setup;
          const { id, element } = await put(setup, { title: 'Saved' });
          await pointer.down(element);
          await pointer.move(to(mounted, ...stop));
          expect(moved(element).x).toBeCloseTo(stop[0], 0);
          expect(moved(element).y).toBeCloseTo(stop[1], 0);
          await letGo(pointer);
          expect(dismissals(mounted)).toEqual([{ id, reason: 'drag' }]);
          expect(element.getAttribute('data-swipe')).toBe(direction);
          endExit(element);
        },
        PHASE,
      );
    }

    scenario(
      'right to left, the end is on the left',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, {
          template: [h('div', { dir: 'rtl' }, ...swipePage())],
        });
        const { mounted } = setup;
        const { id, element } = await put(setup, { title: 'Saved' });
        await pointer.down(element);
        await pointer.move(to(mounted, -130, 0));
        expect(moved(element).x).toBeCloseTo(-130, 0);
        await letGo(pointer);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'drag' }]);
      },
      PHASE,
    );

    scenario(
      'against the allowed direction it resists, and goes back',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { id, element } = await put(setup, { title: 'Saved' });
        await pointer.down(element);
        await pointer.move(to(mounted, -130, 0));
        expect(isSwiping(element)).toBe(true);
        expect(moved(element).x).toBeLessThan(0);
        expect(moved(element).x).toBeGreaterThan(-65);
        await letGo(pointer);
        expectAtRest(element);
        expect(shownIds(mounted)).toEqual([id]);
      },
      PHASE,
    );

    scenario(
      'a drag that starts the other way, up or down here, moves nothing',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { id, element } = await put(setup, { title: 'Saved' });
        await pointer.down(element);
        await pointer.move(to(mounted, 0, 60));
        expectAtRest(element);
        await pointer.move(to(mounted, 130, 0));
        expectAtRest(element);
        await letGo(pointer);
        expect(shownIds(mounted)).toEqual([id]);
      },
      PHASE,
    );

    scenario(
      'with no directions, or a toast that is not dismissable, a drag closes nothing',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, {
          template: swipePage(),
          props: { swipeDirections: [] },
        });
        const { mounted } = setup;
        const drag = async (toast: Element) => {
          await pointer.down(toast);
          await pointer.move(to(mounted, 130, 0));
          await letGo(pointer);
          expectAtRest(toast);
        };
        const first = await put(setup, { title: 'Saved' });
        await drag(first.element);

        await mounted.setProps({ swipeDirections: ['end'] });
        const second = await put(setup, {
          title: 'Offline',
          isDismissable: false,
        });
        await drag(second.element);
        expect(dismissals(mounted)).toEqual([]);
        expect(shownIds(mounted)).toEqual([second.id, first.id]);
      },
      PHASE,
    );

    scenario(
      'a swiping toast pauses the timers, without the pointer’s hover doing it',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, {
          template: swipePage(),
          props: { shouldPauseOnHover: false },
        });
        const { mounted } = setup;
        const { element } = await put(setup, {
          title: 'Saved',
          duration: 60_000,
        });
        await pointer.down(element);
        expect(mounted.state().isPaused).toBe(false);
        await pointer.move(to(mounted, 60, 0));
        expect(mounted.state().isPaused).toBe(true);
        expect(mounted.part('root').hasAttribute('data-paused')).toBe(true);
        await letGo(pointer);
        expect(mounted.state().isPaused).toBe(false);
        expect(mounted.part('root').hasAttribute('data-paused')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'swiping renders nothing',
      async (context) => {
        const { pointer } = context;
        let renders = 0;
        const setup = await setUp(context, {
          template: swipePage({ onRender: () => (renders += 1) }),
        });
        const { mounted } = setup;
        const { element } = await put(setup, { title: 'Saved' });
        const before = { count: mounted.renderCount(), renders };
        await pointer.down(element);
        await pointer.move(to(mounted, 60, 0));
        await pointer.move(to(mounted, 130, 0));
        await pointer.move(to(mounted, 60, 0));
        await letGo(pointer);
        expectAtRest(element);
        expect({ count: mounted.renderCount(), renders }).toEqual(before);
      },
      PHASE,
    );
  });

  group('swipes that end without closing', () => {
    scenario(
      'Escape puts the toast back, and closes nothing',
      async (context) => {
        const { pointer, keyboard } = context;
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { id, element } = await put(setup, { title: 'Saved' });
        await pointer.down(element);
        await pointer.move(to(mounted, 130, 0));
        expect(isSwiping(element)).toBe(true);
        await keyboard.press('Escape');
        expectAtRest(element);
        await pointer.move(to(mounted, 60, 0));
        expectAtRest(element);
        await letGo(pointer);
        expect(dismissals(mounted)).toEqual([]);
        expect(shownIds(mounted)).toEqual([id]);
      },
      PHASE,
    );

    scenario(
      'a cancelled pointer puts the toast back',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { id, element } = await put(setup, { title: 'Saved' });
        let pointerId = 0;
        element.addEventListener(
          'pointerdown',
          (event) => (pointerId = event.pointerId),
          { once: true },
        );
        await pointer.down(element);
        await pointer.move(to(mounted, 130, 0));
        expect(isSwiping(element)).toBe(true);
        // No input we can send makes a browser cancel the mouse's pointer.
        element.dispatchEvent(
          new PointerEvent('pointercancel', {
            bubbles: true,
            isPrimary: true,
            pointerId,
            pointerType: 'mouse',
          }),
        );
        expectAtRest(element);
        await letGo(pointer);
        expect(dismissals(mounted)).toEqual([]);
        expect(shownIds(mounted)).toEqual([id]);
      },
      PHASE,
    );
  });

  group('what a swipe leaves alone', () => {
    scenario(
      'a drag from a button or a text field',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, {
          template: swipePage({ hasField: true }),
        });
        const { mounted } = setup;
        const { id, element } = await put(setup, {
          title: 'Saved',
          action: { label: 'Undo' },
        });
        for (const target of element.querySelectorAll('button, input')) {
          await pointer.down(target);
          await pointer.move(to(mounted, 130, 0));
          expectAtRest(element);
          await letGo(pointer);
        }
        expect(dismissals(mounted)).toEqual([]);
        expect(shownIds(mounted)).toEqual([id]);
      },
      PHASE,
    );

    scenario(
      'the text, which a mouse selects',
      async (context) => {
        const { pointer } = context;
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { id, element } = await put(setup, {
          title: 'Message deleted',
        });
        await pointer.down(find(mounted, 'toastTitle', id)!);
        await pointer.move(to(mounted, 130, 0));
        expectAtRest(element);
        expect(String(document.getSelection())).not.toBe('');
        await letGo(pointer);
        expect(shownIds(mounted)).toEqual([id]);
        document.getSelection()!.removeAllRanges();
      },
      PHASE,
    );

    scenario(
      'a finger swipes from the text too',
      async (context) => {
        const { touch } = context;
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { id } = await put(setup, { title: 'Message deleted' });
        await touch.down(find(mounted, 'toastTitle', id)!);
        await touch.move(to(mounted, 60, 0));
        await touch.move(to(mounted, 130, 0));
        await letGo(touch);
        expect(dismissals(mounted)).toEqual([{ id, reason: 'drag' }]);
      },
      TOUCH,
    );

    scenario(
      'touches the other way scroll the page: touch-action allows only those',
      async (context) => {
        const setup = await setUp(context, { template: swipePage() });
        const { mounted } = setup;
        const { element } = await put(setup, { title: 'Saved' });
        const allowed = () => {
          const value = getComputedStyle(element).touchAction.split(' ');
          return { x: value.includes('pan-x'), y: value.includes('pan-y') };
        };
        expect(allowed()).toEqual({ x: false, y: true });
        await mounted.setProps({ swipeDirections: ['up'] });
        expect(allowed()).toEqual({ x: true, y: false });
        await mounted.setProps({ swipeDirections: ['end', 'up'] });
        expect(allowed()).toEqual({ x: false, y: false });
      },
      PHASE,
    );

    scenario(
      'an inline touch-action of the consumer’s',
      async (context) => {
        const setup = await setUp(context, {
          template: swipePage({ toastStyle: 'touch-action: manipulation' }),
        });
        const { element } = await put(setup, { title: 'Saved' });
        expect(element.style.touchAction).toBe('manipulation');
      },
      PHASE,
    );
  });
});
