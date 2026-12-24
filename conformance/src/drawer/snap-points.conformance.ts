/**
 * Drawer's snap points and handle, step 2 of the spec approved by @tenphi on
 * 2026-12-24 (`packages/core/src/components/drawer/spec.md`): the sizes a
 * drawer rests at, where a drag and its release take it, the handle as a
 * slider with its keys and its tap, what is below the screen, an owner of
 * `snapPoint` that refuses, starting over once closed, `side: 'none'`, the
 * agent bridge, render counts and spoken output.
 *
 * Phase 53. Every scenario is skipped until the implementation raises the
 * adapters to it.
 *
 * Phase 55 (owner, 2026-12-24, #530): at the right edge the handle says it is
 * vertical, and Arrow Up and Down go by its value, so VoiceOver's "more" makes
 * the drawer larger there too.
 *
 * Phase 56 (owner, 2026-12-24, #530): the same at the left edge of a
 * right-to-left page. "More" is Arrow Left on a device in a right-to-left
 * language, which would make that drawer smaller.
 *
 * Not here, but in the implementation's own tests: a flick that passes a snap
 * point, a second finger, sizes that change under a finger, the reasons of
 * `snapPointChange`, and the element's `snap-points` attribute.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h } from '@uniaria/testing';
import type { PointerInput } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  EDGES,
  GLIDE,
  HELD,
  LIST,
  PARTS,
  SIZE,
  byId,
  closed,
  details,
  dismissals,
  letGo,
  page,
  pause,
  pull,
  restsAt,
  root,
  shift,
  spotsFrom,
} from './fixtures';
import type { MountedDrawer } from './fixtures';
import type { DrawerProps, DrawerState, SnapPoint } from './types';

const PHASE = { phase: 53 } as const;
/** VoiceOver's "more" at the right edge (#530). */
const PHASE_55 = { phase: 55 } as const;
/** And at the left edge of a right-to-left page (#530). */
const PHASE_56 = { phase: 56 } as const;
const TOUCH = { ...PHASE, needs: ['touch'] } as const;
const READER = { ...PHASE, needs: ['screenReader'] } as const;

/** A third, two thirds and all of the drawer's 300 px. */
const POINTS: readonly SnapPoint[] = ['100px', '200px', 'full'];

const EVENTS = ['openChange', 'dismiss', 'snapPointChange'];

const handleOf = (mounted: MountedDrawer) => mounted.part('handle');

const changes = (mounted: MountedDrawer) => details(mounted, 'snapPointChange');

/** The share of the screen's height that `size` px are, in whole percent. */
const percent = (size: number) => Math.round((size / window.innerHeight) * 100);

/** `aria-valuenow`, `aria-valuemin` and `aria-valuemax`. */
const values = (handle: Element) =>
  ['now', 'min', 'max'].map((name) =>
    Number(handle.getAttribute(`aria-value${name}`)),
  );

function expectBar(handle: Element): void {
  expect(handle.getAttribute('aria-hidden')).toBe('true');
  for (const name of ['role', 'tabindex', 'aria-valuenow', 'aria-valuetext']) {
    expect(handle.hasAttribute(name), name).toBe(false);
  }
}

/** Opens a drawer at the bottom that rests with `size` px on the screen. */
async function openAt(
  mounted: MountedDrawer,
  pointer: PointerInput,
  size: number,
): Promise<HTMLDialogElement> {
  await pointer.click(mounted.part('trigger'));
  const drawer = root(mounted);
  await expect.poll(() => drawer.open).toBe(true);
  await restsAt(drawer, 0, SIZE - size);
  return drawer;
}

/** The keys that make a drawer larger and smaller, by edge. */
const KEYS = {
  bottom: ['ArrowUp', 'ArrowDown'],
  top: ['ArrowDown', 'ArrowUp'],
  left: ['ArrowRight', 'ArrowLeft'],
  right: ['ArrowLeft', 'ArrowRight'],
} as const;

export const drawerSnapPointsConformance = defineConformance<
  DrawerProps,
  DrawerState
>('drawer', ({ scenario, group }) => {
  group('snap points', () => {
    scenario(
      'it opens at the first in the list, whatever its size, and every part says which',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: ['200px', 'full', '100px'] },
          events: EVENTS,
        });
        expect(mounted.state().snapPoint).toBe('200px');
        await openAt(mounted, pointer, 200);
        for (const name of PARTS) {
          expect(mounted.part(name).getAttribute('data-snap-point'), name).toBe(
            '200px',
          );
        }
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a percentage counts from the screen, and rem from the page’s font size',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: ['10%', '10rem', 'full'] },
        });
        const drawer = await openAt(mounted, pointer, window.innerHeight / 10);
        await mounted.setProps({ snapPoints: ['10rem', 'full'] });
        const rem = Number.parseFloat(
          getComputedStyle(document.documentElement).fontSize,
        );
        await restsAt(drawer, 0, SIZE - 10 * rem);
      },
      PHASE,
    );

    scenario(
      'the gap to the edge counts too',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size', css: 'bottom: 8px' }),
          props: { snapPoints: ['100px', 'full'] },
        });
        await pointer.click(mounted.part('trigger'));
        const drawer = root(mounted);
        await expect.poll(() => drawer.open).toBe(true);
        // 100 px from the screen's edge to the drawer's top: 8 of them are
        // the gap, which the drawer passes over.
        await restsAt(drawer, 0, SIZE + 8 - 100);
      },
      PHASE,
    );

    scenario(
      'one larger than the drawer counts as its full size',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: ['2000px', '100px'] },
        });
        await openAt(mounted, pointer, SIZE);
        expect(mounted.state().snapPoint).toBe('2000px');
        expect(values(handleOf(mounted))).toEqual([
          percent(SIZE),
          percent(100),
          percent(SIZE),
        ]);
      },
      PHASE,
    );

    scenario(
      'defaultSnapPoint opens it there, and one that isn’t in the list counts as the first',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS, defaultSnapPoint: '200px' },
        });
        const drawer = await openAt(mounted, pointer, 200);
        await mounted.setProps({ snapPoints: ['100px', 'full'] });
        await restsAt(drawer, 0, 200);
        expect(mounted.state().snapPoint).toBe('100px');
      },
      PHASE,
    );

    scenario(
      'when the drawer changes size it keeps its snap point, and its edge stays',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: ['100px', 'full'] },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        drawer.style.height = '200px';
        await restsAt(drawer, 0, 100);
        await expect
          .poll(() => values(handleOf(mounted)))
          .toEqual([percent(100), percent(100), percent(200)]);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'once closed it starts over, at the first in the list',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
        });
        const drawer = await openAt(mounted, pointer, 100);
        handleOf(mounted).focus();
        await keyboard.press('End');
        await restsAt(drawer, 0, 0);
        await pointer.click(mounted.part('close'));
        await closed(drawer);
        await expect.poll(() => mounted.state().snapPoint).toBe('100px');
        await openAt(mounted, pointer, 100);
      },
      PHASE,
    );
  });

  group('dragging', () => {
    /** Drags the handle by `distance` px down the screen, and lets go. */
    async function drag(
      mounted: MountedDrawer,
      pointer: PointerInput,
      distance: number,
    ): Promise<void> {
      const handle = handleOf(mounted);
      const spot = spotsFrom(mounted, handle);
      await pointer.down(handle);
      await pointer.move(spot(0, distance / 2));
      await pointer.move(spot(0, distance));
      await letGo(pointer);
    }

    scenario(
      'let go, it goes to the nearest snap point, and past one if that is where it is',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        await drag(mounted, pointer, -30);
        await restsAt(drawer, 0, 200);
        expect(changes(mounted)).toEqual([]);

        await drag(mounted, pointer, -90);
        await restsAt(drawer, 0, 100);
        expect(changes(mounted)).toEqual(['200px']);
        expect(mounted.state().snapPoint).toBe('200px');

        await drag(mounted, pointer, -80);
        await restsAt(drawer, 0, 0);
        await drag(mounted, pointer, 190);
        await restsAt(drawer, 0, 200);
        expect(changes(mounted)).toEqual(['200px', 'full', '100px']);
        expect(details(mounted, 'openChange')).toEqual([true]);
      },
      PHASE,
    );

    scenario(
      'let go nearer to the edge than to its smallest size, it closes',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        await drag(mounted, pointer, 75);
        await closed(drawer);
        expect(dismissals(mounted)).toEqual([
          { reason: 'drag', returnValue: '' },
        ]);
      },
      PHASE,
    );

    scenario(
      'isDismissable false: below its smallest size it resists, and goes back there',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS, isDismissable: false },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        const handle = handleOf(mounted);
        const spot = spotsFrom(mounted, handle);
        await pointer.down(handle);
        await pointer.move(spot(0, 80));
        await expect.poll(() => shift(drawer).y).toBeGreaterThan(200);
        expect(shift(drawer).y).toBeLessThan(250);
        await letGo(pointer);
        await restsAt(drawer, 0, 200);
        expect(drawer.open).toBe(true);
        expect(changes(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'its progress is its share of the largest size',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: ['100px', '200px'] },
        });
        const drawer = await openAt(mounted, pointer, 100);
        const progress = () =>
          Number(
            getComputedStyle(drawer).getPropertyValue('--drawer-progress'),
          );
        expect(progress()).toBeCloseTo(0.5, 1);
        handleOf(mounted).focus();
        await keyboard.press('ArrowUp');
        await restsAt(drawer, 0, 100);
        expect(progress()).toBeCloseTo(1, 1);
      },
      PHASE,
    );

    scenario(
      'below its largest size a finger on its content grows it, and at the largest scrolls the content',
      async ({ mount, pointer, touch }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size', content: [LIST] }),
          props: { snapPoints: ['200px', 'full'] },
        });
        const drawer = await openAt(mounted, pointer, 200);
        const list = byId(mounted, 'list');
        const spot = spotsFrom(mounted, drawer);
        // The list's first rows are on the screen.
        const start = -SIZE / 2 + 130;
        await touch.down(spot(0, start));
        await pull(touch, (x, y) => spot(x, start + y), -80);
        await expect.poll(() => shift(drawer).y).toBeLessThan(60);
        expect(list.scrollTop).toBe(0);
        await letGo(touch);
        await restsAt(drawer, 0, 0);

        await touch.down(list);
        await pull(touch, spotsFrom(mounted, list), -80);
        await expect.poll(() => list.scrollTop).toBeGreaterThan(30);
        await letGo(touch);
        await restsAt(drawer, 0, 0);
      },
      TOUCH,
    );
  });

  group('the handle', () => {
    scenario(
      'once open it is a slider: the share of the screen the drawer covers, as a percentage',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
        });
        const handle = handleOf(mounted);
        // Nothing is measured yet.
        expectBar(handle);
        const drawer = await openAt(mounted, pointer, 100);
        expect(handle.getAttribute('role')).toBe('slider');
        expect(handle.getAttribute('tabindex')).toBe('0');
        expect(handle.hasAttribute('aria-hidden')).toBe(false);
        expect(handle.getAttribute('aria-label')).toBe('Size');
        expect(handle.getAttribute('aria-orientation')).toBe('vertical');
        expect(values(handle)).toEqual([
          percent(100),
          percent(100),
          percent(SIZE),
        ]);
        expect(handle.getAttribute('aria-valuetext')).toBe(`${percent(100)}%`);
        // The first focus isn't the handle's.
        expect(document.activeElement).toBe(drawer);
      },
      PHASE,
    );

    scenario(
      'getSnapPointText says it in the consumer’s words',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: {
            snapPoints: ['100px', 'full'],
            getSnapPointText: (snapPoint, share) =>
              snapPoint === 'full' ? 'All of it' : `${share} of 100`,
          },
        });
        await openAt(mounted, pointer, 100);
        const handle = handleOf(mounted);
        expect(handle.getAttribute('aria-valuetext')).toBe(
          `${percent(100)} of 100`,
        );
        handle.focus();
        await keyboard.press('End');
        expect(handle.getAttribute('aria-valuetext')).toBe('All of it');
      },
      PHASE,
    );

    for (const snapPoints of [['full'], ['100%', 'full']] as const) {
      scenario(
        `${snapPoints.join(' and ')}: with nothing to set it stays a bar, and a tap does nothing`,
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { snapPoints },
            events: EVENTS,
          });
          const drawer = await openAt(mounted, pointer, SIZE);
          expectBar(handleOf(mounted));
          await pointer.click(handleOf(mounted));
          await pause(50);
          await restsAt(drawer, 0, 0);
          expect(changes(mounted)).toEqual([]);
        },
        PHASE,
      );
    }

    scenario(
      'when it stops being a slider, its focus moves to the drawer',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
        });
        const drawer = await openAt(mounted, pointer, 100);
        handleOf(mounted).focus();
        expect(document.activeElement).toBe(handleOf(mounted));
        await mounted.setProps({ snapPoints: ['full'] });
        await restsAt(drawer, 0, 0);
        expectBar(handleOf(mounted));
        expect(document.activeElement).toBe(drawer);
      },
      PHASE,
    );

    for (const [side, dir, x, y] of EDGES) {
      const edge =
        x === 0 ? (y > 0 ? 'bottom' : 'top') : x < 0 ? 'left' : 'right';
      const [larger, smaller] = KEYS[edge];
      const isLeftInRtl = edge === 'left' && dir === 'rtl';
      scenario(
        `side ${side}, ${dir}: ${larger} makes it larger, ${smaller} smaller, and never closes it`,
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page({ side, dir, handleName: 'Size' }),
            props: { side, snapPoints: ['100px', 'full'] },
            events: EVENTS,
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          await restsAt(drawer, x * 200, y * 200);
          const handle = handleOf(mounted);
          expect(handle.getAttribute('aria-orientation')).toBe(
            // None at the top, and vertical at the right and in a
            // right-to-left page, for VoiceOver's "more" (#530).
            {
              bottom: 'vertical',
              top: null,
              left: isLeftInRtl ? 'vertical' : 'horizontal',
              right: 'vertical',
            }[edge],
          );
          handle.focus();
          await keyboard.press(larger);
          await restsAt(drawer, 0, 0);
          await keyboard.press(larger);
          await keyboard.press(smaller);
          await restsAt(drawer, x * 200, y * 200);
          await keyboard.press(smaller);
          await pause(50);
          await restsAt(drawer, x * 200, y * 200);
          expect(changes(mounted)).toEqual(['full', '100px']);
          expect(drawer.open).toBe(true);
          expect(document.activeElement).toBe(handle);
        },
        edge === 'right' ? PHASE_55 : isLeftInRtl ? PHASE_56 : PHASE,
      );
    }

    for (const [dir, larger, smaller] of [
      ['ltr', 'ArrowRight', 'ArrowLeft'],
      ['rtl', 'ArrowLeft', 'ArrowRight'],
    ] as const) {
      scenario(
        `at the top, ${dir}: ${larger} makes it larger too, and ${smaller} smaller`,
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page({ side: 'top', dir, handleName: 'Size' }),
            props: { side: 'top', snapPoints: ['100px', 'full'] },
            events: EVENTS,
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          await restsAt(drawer, 0, -200);
          handleOf(mounted).focus();
          await keyboard.press(larger);
          await restsAt(drawer, 0, 0);
          await keyboard.press(smaller);
          await restsAt(drawer, 0, -200);
          expect(changes(mounted)).toEqual(['full', '100px']);
        },
        PHASE,
      );
    }

    for (const [side, dir, x] of [
      ['end', 'ltr', 200],
      ['start', 'rtl', 200],
      ['end', 'rtl', -200],
    ] as const) {
      scenario(
        `at the ${x > 0 ? 'right' : 'left'}, side ${side}, ${dir}: ArrowUp makes it larger too, and ArrowDown smaller`,
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page({ side, dir, handleName: 'Size' }),
            props: { side, snapPoints: ['100px', 'full'] },
            events: EVENTS,
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          await restsAt(drawer, x, 0);
          handleOf(mounted).focus();
          await keyboard.press('ArrowUp');
          await restsAt(drawer, 0, 0);
          await keyboard.press('ArrowDown');
          await restsAt(drawer, x, 0);
          await keyboard.press('ArrowDown');
          await pause(50);
          await restsAt(drawer, x, 0);
          expect(changes(mounted)).toEqual(['full', '100px']);
          expect(drawer.open).toBe(true);
        },
        x > 0 ? PHASE_55 : PHASE_56,
      );
    }

    scenario(
      'each arrow goes one size, Home and End to the smallest and the largest, and the other arrows nowhere',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          // By size, not by their order here.
          props: { snapPoints: ['100px', 'full', '200px'] },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        const handle = handleOf(mounted);
        handle.focus();
        for (const [key, size] of [
          ['ArrowUp', 200],
          ['ArrowUp', 300],
          ['Home', 100],
          ['End', 300],
          ['ArrowDown', 200],
        ] as const) {
          await keyboard.press(key);
          expect(values(handle)[0], key).toBe(percent(size));
          await restsAt(drawer, 0, SIZE - size);
        }
        await keyboard.press('ArrowLeft');
        await keyboard.press('ArrowRight');
        await pause(50);
        await restsAt(drawer, 0, 100);
        expect(changes(mounted)).toEqual([
          '200px',
          'full',
          '100px',
          'full',
          '200px',
        ]);
      },
      PHASE,
    );

    scenario(
      'a click goes to the next larger size, and from the largest to the smallest',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        for (const size of [200, 300, 100]) {
          await pointer.click(handleOf(mounted));
          await restsAt(drawer, 0, SIZE - size);
        }
        expect(changes(mounted)).toEqual(['200px', 'full', '100px']);
      },
      PHASE,
    );

    scenario(
      'a tap does too',
      async ({ mount, pointer, touch }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        await touch.tap(handleOf(mounted));
        await restsAt(drawer, 0, 100);
        expect(changes(mounted)).toEqual(['200px']);
      },
      TOUCH,
    );

    scenario(
      'isDragDisabled: no drag moves it, and its keys and a click still do',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS, isDragDisabled: true },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        const space = byId(mounted, 'space');
        await pointer.down(space);
        await pointer.move(spotsFrom(mounted, space)(0, -80));
        await pause(50);
        await restsAt(drawer, 0, 200);
        await letGo(pointer);
        expect(changes(mounted)).toEqual([]);
        await pointer.click(handleOf(mounted));
        await restsAt(drawer, 0, 100);
        handleOf(mounted).focus();
        await keyboard.press('ArrowUp');
        await restsAt(drawer, 0, 0);
      },
      PHASE,
    );
  });

  scenario(
    'closed is where a handle that hangs above the drawer is out of sight too',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: page({
          css: 'overflow: visible',
          rules: '.sc-handle { position: absolute; top: -30px; width: 100% }',
        }),
        props: { spring: HELD },
      });
      await pointer.click(mounted.part('trigger'));
      const drawer = root(mounted);
      await expect.poll(() => drawer.open).toBe(true);
      expect(shift(drawer).y).toBeGreaterThan(SIZE + 26);
    },
    PHASE,
  );

  group('below the screen', () => {
    scenario(
      'focus that lands there grows the drawer to the smallest size that shows it',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({
            handleName: 'Size',
            content: [
              h('button', { id: 'near', style: 'display: block' }, 'Near'),
              h('div', { style: 'height: 100px' }),
            ],
          }),
          props: { snapPoints: POINTS },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        await keyboard.press('Tab');
        expect(document.activeElement).toBe(handleOf(mounted));
        await keyboard.press('Tab');
        expect(document.activeElement).toBe(byId(mounted, 'near'));
        await restsAt(drawer, 0, 100);
        await keyboard.press('Tab');
        expect(document.activeElement).toBe(mounted.part('close'));
        await restsAt(drawer, 0, 0);
        expect(changes(mounted)).toEqual(['200px', 'full']);

        // What shows already changes nothing.
        await keyboard.tab({ isBackward: true });
        await pause(50);
        await restsAt(drawer, 0, 0);
        expect(changes(mounted)).toEqual(['200px', 'full']);
      },
      PHASE,
    );

    scenario(
      '--drawer-hidden-size is how much is there, once the drawer rests',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
        });
        const drawer = root(mounted);
        const hidden = () =>
          drawer.style.getPropertyValue('--drawer-hidden-size');
        expect(hidden()).toBe('');
        await openAt(mounted, pointer, 100);
        await expect.poll(() => Number.parseFloat(hidden())).toBe(200);

        const handle = handleOf(mounted);
        await pointer.down(handle);
        await pointer.move(spotsFrom(mounted, handle)(0, -60));
        await expect.poll(() => shift(drawer).y).toBeLessThan(160);
        expect(Number.parseFloat(hidden())).toBe(200);
        await letGo(pointer);
        await restsAt(drawer, 0, 100);
        await expect.poll(() => Number.parseFloat(hidden())).toBe(100);

        handle.focus();
        await keyboard.press('End');
        await expect.poll(() => Number.parseFloat(hidden()), GLIDE).toBe(0);
        await pointer.click(mounted.part('close'));
        await closed(drawer);
        expect(hidden()).toBe('');
      },
      PHASE,
    );
  });

  group('a controlled snapPoint', () => {
    scenario(
      'moves the drawer, and a key and a drag only ask',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS, snapPoint: '100px' },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, 100);
        const handle = handleOf(mounted);
        handle.focus();
        await keyboard.press('ArrowUp');
        expect(changes(mounted)).toEqual(['200px']);
        expect(mounted.state().snapPoint).toBe('100px');
        expect(values(handle)[0]).toBe(percent(100));
        // Longer than an owner has to answer.
        await pause(800);
        await restsAt(drawer, 0, 200);

        await pointer.down(handle);
        await pointer.move(spotsFrom(mounted, handle)(0, -90));
        await letGo(pointer);
        expect(changes(mounted)).toEqual(['200px', '200px']);
        await pause(800);
        await restsAt(drawer, 0, 200);

        await mounted.setProps({ snapPoint: 'full' });
        await restsAt(drawer, 0, 0);
        expect(values(handle)[0]).toBe(percent(SIZE));
        expect(changes(mounted)).toEqual(['200px', '200px']);
      },
      PHASE,
    );

    scenario(
      'is asked to start over once the drawer has closed',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS, snapPoint: 'full' },
          events: EVENTS,
        });
        const drawer = await openAt(mounted, pointer, SIZE);
        await pointer.click(mounted.part('close'));
        await closed(drawer);
        await expect.poll(() => changes(mounted)).toEqual(['100px']);
        expect(mounted.state().snapPoint).toBe('full');
      },
      PHASE,
    );
  });

  scenario(
    'side none: no snap points and no slider, and back at an edge it is where it was',
    async ({ mount, pointer, keyboard }) => {
      const mounted = await mount({
        template: page({ handleName: 'Size' }),
        props: { snapPoints: POINTS },
        events: EVENTS,
      });
      const drawer = await openAt(mounted, pointer, 100);
      handleOf(mounted).focus();
      await keyboard.press('ArrowUp');
      await restsAt(drawer, 0, 100);

      await mounted.setProps({ side: 'none' });
      expect(shift(drawer)).toEqual({ x: 0, y: 0 });
      expectBar(handleOf(mounted));
      expect(document.activeElement).toBe(drawer);
      expect(mounted.state().snapPoint).toBe('200px');

      await mounted.setProps({ side: 'bottom' });
      await restsAt(drawer, 0, 100);
      expect(handleOf(mounted).getAttribute('role')).toBe('slider');
      expect(changes(mounted)).toEqual(['200px']);
    },
    PHASE,
  );

  scenario(
    'an agent sees the snap point, and sets it',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: page({ handleName: 'Size' }),
        props: { snapPoints: POINTS },
        events: EVENTS,
      });
      const drawer = await openAt(mounted, pointer, 100);
      const listed = () =>
        createAgent()
          .snapshot()
          .find((entry) => entry.component === 'drawer' && !entry.offPage)!;
      expect(listed()).toMatchObject({ open: true, snapPoint: '100px' });
      expect(listed().actions).toContain('setSnapPoint');
      await createAgent().act({
        steps: [{ ref: listed().ref, action: 'setSnapPoint', args: ['full'] }],
      } as never);
      await restsAt(drawer, 0, 0);
      expect(listed()).toMatchObject({ snapPoint: 'full' });
      expect(changes(mounted)).toEqual(['full']);
    },
    PHASE,
  );

  scenario(
    'keys, a click and a drag to another size render nothing',
    async ({ mount, pointer, keyboard }) => {
      const mounted = await mount({
        template: page({ handleName: 'Size' }),
        props: { snapPoints: POINTS },
      });
      const before = mounted.renderCount();
      const drawer = await openAt(mounted, pointer, 100);
      const handle = handleOf(mounted);
      handle.focus();
      await keyboard.press('ArrowUp');
      await restsAt(drawer, 0, 100);
      await pointer.click(handle);
      await restsAt(drawer, 0, 0);
      await pointer.down(handle);
      await pointer.move(spotsFrom(mounted, handle)(0, 90));
      await letGo(pointer);
      await restsAt(drawer, 0, 100);
      expect(mounted.renderCount()).toBe(before);
    },
    PHASE,
  );

  scenario(
    'the handle is read as a slider with its name and its size',
    async ({ mount, pointer, spoken }) => {
      const mounted = await mount({
        template: page({ handleName: 'Size' }),
        props: { snapPoints: POINTS },
      });
      await openAt(mounted, pointer, 100);
      expect(await spoken()).toContain(
        `slider, Size, orientated vertically, max value ${percent(SIZE)}, min value ${percent(100)}, current value ${percent(100)}%`,
      );
    },
    PHASE,
  );

  group('real screen readers', () => {
    scenario(
      'Tab reads the handle with its name and size, and an arrow the new size',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: page({ handleName: 'Size' }),
          props: { snapPoints: POINTS },
        });
        const drawer = root(mounted);
        const [first, second] = [percent(100), percent(200)];
        const heard = {
          voiceover: {
            handle: new RegExp(`${first}% Size vertical slider`),
            moved: new RegExp(`${second}%`),
          },
          nvda: {
            handle: new RegExp(`Size, slider, ${first} percent`),
            moved: new RegExp(`${second} percent`),
          },
        }[screenReader.name];
        await screenReader.startFrom(byId(mounted, 'before'));
        await screenReader.press('Tab');
        await screenReader.press('Enter');
        await expect.poll(() => drawer.open, GLIDE).toBe(true);
        await restsAt(drawer, 0, 200);
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(heard.handle);
        await screenReader.press('ArrowUp');
        expect.soft(await screenReader.spoken()).toMatch(heard.moved);
        await restsAt(drawer, 0, 100);
      },
      READER,
    );
  });
});
