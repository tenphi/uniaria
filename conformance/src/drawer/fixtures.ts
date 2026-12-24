/**
 * What Drawer's suites share (`./drawer.conformance.ts`,
 * `./snap-points.conformance.ts` and `./keyboard.conformance.ts`): a page with
 * a drawer of 300 by 300 px, where it is on the screen, a pointer that moves by
 * px, and a phone's keyboard.
 */

import { h } from '@uniaria/testing';
import type {
  Mounted,
  PointerInput,
  TemplateNode,
  TouchInput,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type {
  DrawerDismissEvent,
  DrawerProps,
  DrawerSide,
  DrawerSpring,
  DrawerState,
} from './types';

export type MountedDrawer = Mounted<DrawerProps, DrawerState>;

/** The drawer's width and height, in px. */
export const SIZE = 300;

/** A spring so slow that a scenario reads where it started. */
export const HELD: DrawerSpring = { response: 60, dampingRatio: 1 };

/** The edges, with where the drawer goes to be out of sight. */
export const EDGES = [
  ['bottom', 'ltr', 0, 1],
  ['top', 'ltr', 0, -1],
  ['start', 'ltr', -1, 0],
  ['end', 'ltr', 1, 0],
  ['start', 'rtl', 1, 0],
  ['end', 'rtl', -1, 0],
] as const satisfies readonly (readonly [
  DrawerSide,
  'ltr' | 'rtl',
  number,
  number,
])[];

/** Where the consumer's CSS puts it, by edge. */
const PLACES: Record<DrawerSide, string> = {
  bottom: 'inset: auto auto 0 0',
  top: 'inset: 0 auto auto 0',
  start: 'inset-block: 0 auto; inset-inline: 0 auto',
  end: 'inset-block: 0 auto; inset-inline: auto 0',
  none: 'inset: 0; margin: auto',
};

const ROW = 40;

/** Twenty rows in 120 px: content that scrolls. */
export const LIST = h(
  'div',
  { id: 'list', class: 'sc-list' },
  ...Array.from({ length: 20 }, (_, index) =>
    h('div', { class: 'sc-row' }, `Row ${index + 1}`),
  ),
);

interface PageOptions {
  readonly side?: DrawerSide;
  readonly dir?: 'ltr' | 'rtl';
  readonly content?: readonly TemplateNode[];
  /** More of the consumer's CSS for the drawer. */
  readonly css?: string;
  /** More rules of the consumer's. */
  readonly rules?: string;
  /** The handle's `aria-label`, for a drawer with snap points. */
  readonly handleName?: string;
}

/**
 * A page that scrolls and a "Filters" drawer: a 20 px handle, a title, and 60
 * px of empty space (`#space`). `#spot` is where the pointer goes next (`at()`).
 */
export function page({
  side = 'bottom',
  dir = 'ltr',
  content = [],
  css = '',
  rules = '',
  handleName,
}: PageOptions = {}): TemplateNode[] {
  return [
    h(
      'style',
      null,
      `.sc-drawer { position: fixed; box-sizing: border-box; margin: 0;
         width: ${SIZE}px; height: ${SIZE}px; max-width: none; max-height: none;
         border: 0; padding: 0; overflow: hidden; ${PLACES[side]}; ${css} }
       .sc-handle { height: 20px }
       .sc-title { margin: 0; font: 16px/20px sans-serif }
       .sc-space { height: 60px }
       .sc-list { height: 120px; overflow-y: auto }
       .sc-row { height: ${ROW}px }
       .sc-spot { position: fixed; width: 2px; height: 2px; pointer-events: none }
       ${rules}`,
    ),
    h(
      'div',
      { dir },
      h('input', { id: 'before', 'aria-label': 'Before' }),
      h('button', { part: 'trigger' }, 'Filters'),
      h(
        'dialog',
        { part: 'root', class: 'sc-drawer' },
        h('div', {
          part: 'handle',
          class: 'sc-handle',
          ...(handleName === undefined ? {} : { 'aria-label': handleName }),
        }),
        h('h2', { part: 'title', class: 'sc-title' }, 'Filters'),
        h('div', { id: 'space', class: 'sc-space' }),
        ...content,
        h('button', { part: 'close' }, 'Done'),
      ),
      h('div', { style: 'height: 3000px' }),
    ),
    h('div', { id: 'spot', class: 'sc-spot' }),
  ];
}

export const PARTS = ['trigger', 'root', 'handle', 'title', 'close'];

export const root = (mounted: MountedDrawer) =>
  mounted.part('root') as HTMLDialogElement;

export function byId(mounted: MountedDrawer, id: string): HTMLElement {
  return mounted.container.querySelector<HTMLElement>(`#${id}`)!;
}

export const pause = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** How far the drawer is from where the consumer's CSS puts it, in px. */
export function shift(drawer: Element): {
  readonly x: number;
  readonly y: number;
} {
  const [x = '0', y = '0'] = getComputedStyle(drawer).translate.split(' ');
  return {
    x: x === 'none' ? 0 : Number.parseFloat(x),
    y: Number.parseFloat(y),
  };
}

export function expectShift(drawer: Element, x: number, y: number): void {
  const now = shift(drawer);
  expect(now.x, 'x').toBeCloseTo(x, 0);
  expect(now.y, 'y').toBeCloseTo(y, 0);
}

/** Longer than any glide here takes, on a busy machine too. */
export const GLIDE = { timeout: 5000 } as const;

/** Waits until the drawer is `x` and `y` px from its place, and still. */
export async function restsAt(
  drawer: Element,
  x: number,
  y: number,
): Promise<void> {
  await expect
    .poll(() => {
      const now = shift(drawer);
      return (
        Math.round(Math.abs(now.x - x) + Math.abs(now.y - y)) +
        drawer.getAnimations().length
      );
    }, GLIDE)
    .toBe(0);
}

/** Waits until the drawer is at its place and nothing moves it. */
export async function rests(drawer: Element): Promise<void> {
  await expect
    .poll(() => {
      const { x, y } = shift(drawer);
      return Math.abs(x) + Math.abs(y) + drawer.getAnimations().length;
    }, GLIDE)
    .toBe(0);
}

export async function closed(drawer: HTMLDialogElement): Promise<void> {
  await expect.poll(() => drawer.open, GLIDE).toBe(false);
}

/** Opens it with the trigger and waits until it rests. */
export async function openIt(
  mounted: MountedDrawer,
  pointer: PointerInput,
): Promise<HTMLDialogElement> {
  await pointer.click(mounted.part('trigger'));
  const drawer = root(mounted);
  await expect.poll(() => drawer.open).toBe(true);
  await rests(drawer);
  return drawer;
}

/** The spot, `x` and `y` px from the centre of `target` as it was at first. */
export function spotsFrom(mounted: MountedDrawer, target: Element) {
  const box = target.getBoundingClientRect();
  return (x: number, y: number): HTMLElement => {
    const spot = byId(mounted, 'spot');
    spot.style.left = `${box.left + box.width / 2 + x - 1}px`;
    spot.style.top = `${box.top + box.height / 2 + y - 1}px`;
    return spot;
  };
}

/** Lets go once the pointer has rested, so it isn't a flick. */
export async function letGo(input: Pick<PointerInput | TouchInput, 'up'>) {
  await pause(150);
  await input.up();
}

/** Moves a finger down the screen by `distance` px, in steps of 20. */
export async function pull(
  touch: TouchInput,
  spot: (x: number, y: number) => HTMLElement,
  distance: number,
): Promise<void> {
  const step = Math.sign(distance) * 20;
  for (let y = step; Math.abs(y) <= Math.abs(distance); y += step) {
    await touch.move(spot(0, y));
  }
}

export function details(mounted: MountedDrawer, name: string): unknown[] {
  return mounted.events
    .filter((event) => event.name === name)
    .map((event) => event.detail);
}

export function dismissals(mounted: MountedDrawer): DrawerDismissEvent[] {
  return details(mounted, 'dismiss') as DrawerDismissEvent[];
}

/**
 * A phone's on-screen keyboard, made by the page as `trackViewport`'s own
 * tests make it: a visual viewport that gets smaller while the page doesn't,
 * under a coarse pointer. No browser here has a real one, so this can't show
 * what iOS and Android do beside it: how they scroll and animate the page, or
 * when they report it. A real phone hasn't been tried.
 *
 * Call it before the drawer opens, and `restore()` however the scenario ends.
 */
export function fakeKeyboard() {
  const own = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  const { matchMedia } = window;
  window.matchMedia = (query: string) => {
    const list = matchMedia.call(window, query);
    return query === '(pointer: coarse)'
      ? (Object.create(list, {
          matches: { value: true },
        }) as MediaQueryList)
      : list;
  };
  let height = window.innerHeight;
  const viewport = Object.defineProperties(new EventTarget(), {
    width: { get: () => document.documentElement.clientWidth },
    height: { get: () => height },
    offsetTop: { value: 0 },
    offsetLeft: { value: 0 },
    scale: { value: 1 },
  });
  Object.defineProperty(window, 'visualViewport', {
    value: viewport,
    configurable: true,
  });
  const resize = (next: number) => {
    height = next;
    viewport.dispatchEvent(new Event('resize'));
  };
  return {
    /** Opens it, `size` px high. A field has to have focus. */
    open: (size: number) => resize(window.innerHeight - size),
    close: () => resize(window.innerHeight),
    restore() {
      window.matchMedia = matchMedia;
      if (own) Object.defineProperty(window, 'visualViewport', own);
      else Reflect.deleteProperty(window, 'visualViewport');
    },
  };
}
