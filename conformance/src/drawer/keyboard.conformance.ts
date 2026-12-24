/**
 * Drawer and a phone's on-screen keyboard, step 3 of the spec approved by
 * @tenphi on 2026-12-24 (`packages/core/src/components/drawer/spec.md`): what
 * the drawer tells the consumer's CSS, sizes that count from the keyboard's top
 * once that CSS lifts the drawer above it, and a field that stays in view.
 *
 * Phase 54. Every scenario is skipped until the implementation raises the
 * adapters to it. The keyboard is made by the page (`fakeKeyboard()`).
 *
 * Not here, but in the implementation's own tests: a page that gets smaller
 * itself or that iOS has panned, a keyboard that opens under a finger or while
 * the drawer comes in, a pressed field, what is hidden, closing with the
 * keyboard open, and the other edges.
 */

import { defineConformance, h } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  GLIDE,
  byId,
  closed,
  details,
  fakeKeyboard,
  page,
  pause,
  root,
} from './fixtures';
import type { MountedDrawer } from './fixtures';
import type { DrawerProps, DrawerState } from './types';

const PHASE = { phase: 54 } as const;

const EVENTS = ['openChange', 'snapPointChange'];

/** The consumer's CSS that keeps the drawer above the keyboard. */
const LIFTED = 'bottom: var(--keyboard-inset, 0px)';

/** The keyboard: a third of the screen, whatever its height is here. */
const keyboardSize = () => Math.round(window.innerHeight / 3);

/** A drawer of six tenths of the screen, so it fits above the keyboard. */
const drawerSize = () => Math.round(window.innerHeight * 0.6);

/** A field; near the drawer's top, so it shows at any size, by default. */
const name = (style = 'position: absolute; top: 40px; left: 0') =>
  h('input', { id: 'name', 'aria-label': 'Name', style });

const drawerPage = (css: string, field = name()) =>
  page({
    handleName: 'Size',
    css: `height: ${drawerSize()}px; ${css}`,
    content: [field],
  });

/** Waits until `size` px of the drawer show above `edge`, and it is still. */
const shows = (drawer: Element, size: number, edge: number) =>
  expect
    .poll(
      () =>
        Math.round(Math.abs(edge - drawer.getBoundingClientRect().top - size)) +
        drawer.getAnimations().length,
      GLIDE,
    )
    .toBe(0);

const valueNow = (mounted: MountedDrawer) =>
  Number(mounted.part('handle').getAttribute('aria-valuenow'));

const variable = (drawer: HTMLElement, key: string) =>
  drawer.style.getPropertyValue(key);

export const drawerKeyboardConformance = defineConformance<
  DrawerProps,
  DrawerState
>('drawer', ({ scenario }) => {
  scenario(
    'while it is open it tells the CSS how much the keyboard covers, and nothing once closed',
    async ({ mount, pointer }) => {
      const keyboard = fakeKeyboard();
      try {
        const mounted = await mount({ template: drawerPage(LIFTED) });
        const drawer = root(mounted);
        expect(variable(drawer, '--keyboard-inset')).toBe('');
        await pointer.click(mounted.part('trigger'));
        const screen = window.innerHeight;
        await shows(drawer, drawerSize(), screen);
        expect(variable(drawer, '--keyboard-inset')).toBe('0px');
        expect(drawer.hasAttribute('data-keyboard')).toBe(false);

        const size = keyboardSize();
        byId(mounted, 'name').focus();
        keyboard.open(size);
        expect(variable(drawer, '--keyboard-inset')).toBe(`${size}px`);
        expect(variable(drawer, '--visual-viewport-height')).toBe(
          `${screen - size}px`,
        );
        expect(drawer.hasAttribute('data-keyboard')).toBe(true);
        await shows(drawer, drawerSize(), screen - size);

        keyboard.close();
        expect(drawer.hasAttribute('data-keyboard')).toBe(false);
        await pointer.click(mounted.part('close'));
        await closed(drawer);
        expect(variable(drawer, '--keyboard-inset')).toBe('');
        expect(variable(drawer, '--visual-viewport-height')).toBe('');
      } finally {
        keyboard.restore();
      }
    },
    PHASE,
  );

  for (const snapPoint of ['100px', '50%', 'full'] as const) {
    scenario(
      `lifted above the keyboard, ${snapPoint} counts from the keyboard’s top, and from the screen again once it closes`,
      async ({ mount, pointer }) => {
        const keyboard = fakeKeyboard();
        try {
          const mounted = await mount({
            template: drawerPage(LIFTED),
            props: {
              snapPoints: ['100px', '50%', 'full'],
              defaultSnapPoint: snapPoint,
            },
            events: EVENTS,
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          const sizeOf = (screen: number) =>
            snapPoint === 'full'
              ? drawerSize()
              : snapPoint === '50%'
                ? screen / 2
                : 100;
          const isAt = async (edge: number) => {
            await shows(drawer, sizeOf(edge), edge);
            // Its share of what is above the keyboard, so 50% stays 50.
            await expect
              .poll(() => valueNow(mounted))
              .toBe(Math.round((sizeOf(edge) / edge) * 100));
          };
          const screen = window.innerHeight;
          await isAt(screen);

          byId(mounted, 'name').focus();
          keyboard.open(keyboardSize());
          await isAt(screen - keyboardSize());
          keyboard.close();
          await isAt(screen);
          expect(details(mounted, 'snapPointChange')).toEqual([]);
          expect(mounted.state().snapPoint).toBe(snapPoint);
        } finally {
          keyboard.restore();
        }
      },
      PHASE,
    );
  }

  scenario(
    'a field the keyboard would hide grows the drawer, and shows above it',
    async ({ mount, pointer }) => {
      const keyboard = fakeKeyboard();
      try {
        const screen = window.innerHeight;
        // In view at half of the screen, and not at half of what is left.
        const top = Math.round(screen * 0.42);
        const mounted = await mount({
          template: drawerPage(
            LIFTED,
            name(
              `position: absolute; top: ${top}px; left: 0; height: 24px; box-sizing: border-box`,
            ),
          ),
          props: { snapPoints: ['50%', 'full'] },
          events: EVENTS,
        });
        await pointer.click(mounted.part('trigger'));
        const drawer = root(mounted);
        await shows(drawer, screen / 2, screen);
        const field = byId(mounted, 'name');
        field.focus();
        await pause(50);
        expect(details(mounted, 'snapPointChange')).toEqual([]);

        const edge = screen - keyboardSize();
        keyboard.open(keyboardSize());
        await shows(drawer, drawerSize(), edge);
        await expect
          .poll(() => field.getBoundingClientRect().bottom, GLIDE)
          .toBeLessThanOrEqual(edge);
        expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
        expect(details(mounted, 'snapPointChange')).toEqual(['full']);
        expect(document.activeElement).toBe(field);
      } finally {
        keyboard.restore();
      }
    },
    PHASE,
  );

  scenario(
    'with CSS that doesn’t lift the drawer, its sizes stay the screen’s, and the CSS still hears of the keyboard',
    async ({ mount, pointer }) => {
      const keyboard = fakeKeyboard();
      try {
        const mounted = await mount({
          template: drawerPage(''),
          props: { snapPoints: ['50%', 'full'] },
          events: EVENTS,
        });
        await pointer.click(mounted.part('trigger'));
        const drawer = root(mounted);
        const screen = window.innerHeight;
        await shows(drawer, screen / 2, screen);
        byId(mounted, 'name').focus();
        keyboard.open(keyboardSize());
        expect(variable(drawer, '--keyboard-inset')).toBe(
          `${keyboardSize()}px`,
        );
        await pause(100);
        await shows(drawer, screen / 2, screen);
        expect(valueNow(mounted)).toBe(50);
        expect(details(mounted, 'snapPointChange')).toEqual([]);
      } finally {
        keyboard.restore();
      }
    },
    PHASE,
  );

  scenario(
    'side none: it is a plain dialog, and hears of no keyboard',
    async ({ mount, pointer }) => {
      const keyboard = fakeKeyboard();
      try {
        const mounted = await mount({
          template: page({ side: 'none', content: [name()] }),
          props: { side: 'none' },
        });
        await pointer.click(mounted.part('trigger'));
        const drawer = root(mounted);
        await expect.poll(() => drawer.open).toBe(true);
        byId(mounted, 'name').focus();
        keyboard.open(keyboardSize());
        expect(variable(drawer, '--keyboard-inset')).toBe('');
        expect(drawer.hasAttribute('data-keyboard')).toBe(false);
      } finally {
        keyboard.restore();
      }
    },
    PHASE,
  );
});
