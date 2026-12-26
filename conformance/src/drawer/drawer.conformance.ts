/**
 * Drawer conformance, step 1 of the spec approved by @tenphi on 2026-12-24
 * (`packages/core/src/components/drawer/spec.md`): a dialog that comes from an
 * edge and that a finger or a mouse drags. Its anatomy, the edges, the spring
 * that opens and closes it, where a drag starts and who gets the finger, what
 * letting go does, an owner that is late or never answers, `side: 'none'` and
 * `isDragDisabled`, render counts and spoken output.
 *
 * Phase 51. Every scenario is skipped until the implementation raises the
 * adapters to it.
 *
 * Not here, but in the implementation's own tests: a flick, which is a matter
 * of milliseconds (a pointer rests before it lets go: `letGo()`), two fingers,
 * a zoomed page, reduced motion and a cancelled change; and of who gets the
 * finger, a native range, selected text, nested scroll areas, a popup opened
 * from the drawer and a press something inside has already taken. What Dialog
 * does by itself is in Dialog's scenarios.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested } from '@uniaria/testing';
import { expect } from 'vitest';

import { HOLD, endAnimations } from '../exit';
import {
  SIZE,
  HELD,
  EDGES,
  LIST,
  page,
  PARTS,
  root,
  byId,
  pause,
  shift,
  expectShift,
  GLIDE,
  rests,
  closed,
  openIt,
  spotsFrom,
  letGo,
  pull,
  details,
  dismissals,
} from './fixtures';
import type { DrawerProps, DrawerState } from './types';

const PHASE = { phase: 51 } as const;
const TOUCH = { phase: 51, needs: ['touch'] } as const;

const EVENTS = ['openChange', 'dismiss'];

export const drawerConformance = defineConformance<DrawerProps, DrawerState>(
  'drawer',
  ({ scenario, group }) => {
    group('anatomy', () => {
      scenario(
        'a closed dialog named by its title, with a bar no screen reader reads',
        async ({ mount }) => {
          const mounted = await mount({ template: page() });
          const drawer = root(mounted);
          expect(drawer.localName).toBe('dialog');
          expect(drawer.open).toBe(false);
          expect(drawer.getAttribute('aria-labelledby')).toBe(
            mounted.part('title').id,
          );
          const handle = mounted.part('handle');
          expect(handle.getAttribute('aria-hidden')).toBe('true');
          expect(handle.hasAttribute('role')).toBe(false);
          expect(handle.hasAttribute('tabindex')).toBe(false);
          for (const name of PARTS) {
            const part = mounted.part(name);
            expect(part.getAttribute('data-side'), name).toBe('bottom');
            expect(part.hasAttribute('data-dragging'), name).toBe(false);
          }
          expect(drawer.style.translate).toBe('');
          expect(mounted.state()).toMatchObject({
            isOpen: false,
            isEntering: false,
            isExiting: false,
            isDragging: false,
          });
        },
        PHASE,
      );

      scenario(
        'data-side follows side, and none leaves it out',
        async ({ mount }) => {
          const mounted = await mount({ template: page() });
          for (const side of ['top', 'start', 'end'] as const) {
            await mounted.setProps({ side });
            for (const name of PARTS) {
              expect(mounted.part(name).getAttribute('data-side')).toBe(side);
            }
          }
          await mounted.setProps({ side: 'none' });
          for (const name of PARTS) {
            expect(mounted.part(name).hasAttribute('data-side')).toBe(false);
          }
        },
        PHASE,
      );
    });

    group('opening and closing', () => {
      for (const [side, dir, x, y] of EDGES) {
        scenario(
          `side ${side}, ${dir}: it comes from out of sight at its edge`,
          async ({ mount, pointer }) => {
            const mounted = await mount({
              template: page({ side, dir }),
              props: { side, spring: HELD },
            });
            await pointer.click(mounted.part('trigger'));
            const drawer = root(mounted);
            await expect.poll(() => drawer.matches(':modal')).toBe(true);
            const now = shift(drawer);
            expect(now.x).toBeCloseTo(x * SIZE, -1);
            expect(now.y).toBeCloseTo(y * SIZE, -1);
          },
          PHASE,
        );
      }

      scenario(
        'a drawer that floats 8 px from its edge travels those 8 px too',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ css: 'bottom: 8px' }),
            props: { spring: HELD },
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          expect(shift(drawer).y).toBeGreaterThan(SIZE + 4);
        },
        PHASE,
      );

      scenario(
        'it glides to its place, and closing keeps it modal until it is out of sight',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { spring: { response: 1, dampingRatio: 1 } },
            events: EVENTS,
          });
          const drawer = await openIt(mounted, pointer);
          expect(mounted.state().isOpen).toBe(true);
          await pointer.click(mounted.part('close'));
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(20);
          expect(drawer.matches(':modal')).toBe(true);
          expect(drawer.hasAttribute('data-exiting')).toBe(true);
          expect(mounted.state()).toMatchObject({
            isOpen: false,
            isExiting: true,
          });
          await closed(drawer);
          expect(dismissals(mounted)).toEqual([
            { reason: 'close', returnValue: '' },
          ]);
          expect(document.activeElement).toBe(mounted.part('trigger'));
        },
        PHASE,
      );

      scenario(
        'spring null: it is at its place at once, and swiped away it fades where the pointer left it',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({
              css: `transition: opacity ${HOLD}ms linear`,
              rules: '.sc-drawer[data-exiting] { opacity: 0 }',
            }),
            props: { spring: null },
            events: EVENTS,
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          expectShift(drawer, 0, 0);

          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 100));
          await pointer.move(spot(0, 220));
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(200);
          const left = shift(drawer).y;
          await letGo(pointer);
          const places = new Set<number>();
          const watch = () => {
            if (!drawer.open) return;
            places.add(Math.round(shift(drawer).y));
            requestAnimationFrame(watch);
          };
          watch();
          await pause(200);
          await endAnimations(drawer);
          await closed(drawer);
          expect([...places]).toEqual([Math.round(left)]);
          expect(dismissals(mounted)).toEqual([
            { reason: 'drag', returnValue: '' },
          ]);
        },
        PHASE,
      );

      scenario(
        'spring null: closed by its button, it fades at its place',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({
              css: `transition: opacity ${HOLD}ms linear`,
              rules: '.sc-drawer[data-exiting] { opacity: 0 }',
            }),
            props: { spring: null },
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          await pointer.click(mounted.part('close'));
          await pause(200);
          expect(drawer.open).toBe(true);
          expect(drawer.hasAttribute('data-exiting')).toBe(true);
          expectShift(drawer, 0, 0);
          // Its transition, which is what keeps it open.
          await endAnimations(drawer);
          await closed(drawer);
        },
        PHASE,
      );

      scenario(
        'it writes its progress and what dragging needs while it is open, and nothing once closed',
        async ({ mount, pointer }) => {
          const mounted = await mount({ template: page() });
          const drawer = root(mounted);
          const handle = mounted.part('handle');
          const progress = () =>
            Number(
              getComputedStyle(drawer).getPropertyValue('--drawer-progress'),
            );
          const written = () => ({
            translate: drawer.style.translate,
            progress: drawer.style.getPropertyValue('--drawer-progress'),
            overscroll: drawer.style.overscrollBehavior,
            touchAction: handle.style.touchAction,
          });
          const none = {
            translate: '',
            progress: '',
            overscroll: '',
            touchAction: '',
          };
          expect(written()).toEqual(none);

          await openIt(mounted, pointer);
          expect(progress()).toBe(1);
          const styles = getComputedStyle(drawer);
          expect(styles.overscrollBehaviorX).toBe('contain');
          expect(styles.overscrollBehaviorY).toBe('contain');
          expect(getComputedStyle(handle).touchAction).toBe('none');

          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 50));
          await pointer.move(spot(0, SIZE / 2));
          await expect.poll(progress).toBeLessThan(0.55);
          expect(progress()).toBeGreaterThan(0.45);
          await pointer.move(spot(0, 220));
          await letGo(pointer);
          await closed(drawer);
          expect(written()).toEqual(none);
        },
        PHASE,
      );
    });

    group('dragging with a mouse', () => {
      scenario(
        'it follows the pointer, and let go before half its size it goes back',
        async ({ mount, pointer }) => {
          const mounted = await mount({ template: page(), events: EVENTS });
          const drawer = await openIt(mounted, pointer);
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 2));
          expect(mounted.state().isDragging).toBe(false);
          await pointer.move(spot(0, 80));
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(70);
          expect(shift(drawer).y).toBeLessThanOrEqual(80);
          expect(mounted.state().isDragging).toBe(true);
          for (const name of PARTS) {
            expect(mounted.part(name).hasAttribute('data-dragging')).toBe(true);
          }
          await letGo(pointer);
          expect(mounted.state().isDragging).toBe(false);
          await rests(drawer);
          expect(drawer.open).toBe(true);
          expect(details(mounted, 'openChange')).toEqual([true]);
          expect(dismissals(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'let go past half its size, it closes with reason drag',
        async ({ mount, pointer }) => {
          const mounted = await mount({ template: page(), events: EVENTS });
          const drawer = await openIt(mounted, pointer);
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 100));
          await pointer.move(spot(0, 220));
          await letGo(pointer);
          await closed(drawer);
          expect(dismissals(mounted)).toEqual([
            { reason: 'drag', returnValue: '' },
          ]);
          expect(details(mounted, 'openChange')).toEqual([true, false]);
          expect(document.activeElement).toBe(mounted.part('trigger'));
          // It opens at its place again.
          await openIt(mounted, pointer);
        },
        PHASE,
      );

      for (const [side, dir, x, y] of EDGES.slice(1)) {
        scenario(
          `side ${side}, ${dir}: it follows toward its edge, and past half its size it closes`,
          async ({ mount, pointer }) => {
            const mounted = await mount({
              template: page({ side, dir }),
              props: { side },
              events: EVENTS,
            });
            const drawer = await openIt(mounted, pointer);
            const spot = spotsFrom(mounted, drawer);
            // From near the far side, so there is room on the screen.
            await pointer.down(spot(x * -130, y * -130));
            await pointer.move(spot(x * -50, y * -50));
            await expect
              .poll(() => shift(drawer).x * x + shift(drawer).y * y)
              .toBeGreaterThan(70);
            expect(Math.abs(shift(drawer).x * y + shift(drawer).y * x)).toBe(0);
            await pointer.move(spot(x * 100, y * 100));
            await letGo(pointer);
            await closed(drawer);
            expect(dismissals(mounted)).toEqual([
              { reason: 'drag', returnValue: '' },
            ]);
          },
          PHASE,
        );
      }

      scenario(
        'pulled past its place it resists, and goes back',
        async ({ mount, pointer }) => {
          const mounted = await mount({ template: page() });
          const drawer = await openIt(mounted, pointer);
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, -150));
          await expect.poll(() => shift(drawer).y).toBeLessThan(0);
          expect(shift(drawer).y).toBeGreaterThan(-75);
          await letGo(pointer);
          await rests(drawer);
        },
        PHASE,
      );

      scenario(
        'isDismissable false: it resists toward its edge, and a drag never closes it',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { isDismissable: false },
            events: EVENTS,
          });
          const drawer = await openIt(mounted, pointer);
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 220));
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(0);
          expect(shift(drawer).y).toBeLessThan(110);
          await letGo(pointer);
          await rests(drawer);
          expect(drawer.open).toBe(true);
          expect(dismissals(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'text and controls keep the mouse',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({
              content: [
                h('span', { id: 'text' }, 'Some text to select'),
                h('button', { id: 'apply' }, 'Apply'),
              ],
            }),
          });
          const drawer = await openIt(mounted, pointer);
          for (const id of ['text', 'apply']) {
            const target = byId(mounted, id);
            const spot = spotsFrom(mounted, target);
            await pointer.down(target);
            await pointer.move(spot(0, 40));
            await pause(50);
            expectShift(drawer, 0, 0);
            expect(mounted.state().isDragging, id).toBe(false);
            await letGo(pointer);
          }
        },
        PHASE,
      );

      scenario(
        'Escape during a drag puts it back and leaves it open',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({ template: page(), events: EVENTS });
          const drawer = await openIt(mounted, pointer);
          const handle = mounted.part('handle');
          await pointer.down(handle);
          await pointer.move(spotsFrom(mounted, handle)(0, 200));
          await expect.poll(() => mounted.state().isDragging).toBe(true);
          await keyboard.press('Escape');
          expect(mounted.state().isDragging).toBe(false);
          await rests(drawer);
          expect(drawer.open).toBe(true);
          expect(dismissals(mounted)).toEqual([]);
          await pointer.up();
          await keyboard.press('Escape');
          await closed(drawer);
        },
        PHASE,
      );

      scenario(
        'isDragDisabled: it still comes from its edge',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { isDragDisabled: true, spring: HELD },
          });
          for (const name of PARTS) {
            expect(
              mounted.part(name).hasAttribute('data-drag-disabled'),
              name,
            ).toBe(true);
          }
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          expect(shift(drawer).y).toBeGreaterThan(200);
        },
        PHASE,
      );

      scenario(
        'isDragDisabled: no drag moves it, from the handle neither',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { isDragDisabled: true },
          });
          const drawer = await openIt(mounted, pointer);
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 200));
          await pause(50);
          expectShift(drawer, 0, 0);
          await letGo(pointer);
          expect(drawer.open).toBe(true);
        },
        PHASE,
      );
    });

    group('who gets the finger', () => {
      scenario(
        'where nothing scrolls the drawer does, and a button under the finger does not act',
        async ({ mount, pointer, touch }) => {
          let presses = 0;
          const mounted = await mount({
            template: page({
              content: [
                nested(
                  'button',
                  { onPress: () => (presses += 1) },
                  h('button', { part: 'root', id: 'apply' }, 'Apply'),
                ),
              ],
            }),
          });
          const drawer = await openIt(mounted, pointer);
          const apply = mounted.container.querySelector('dialog button')!;
          const spot = spotsFrom(mounted, apply);
          await touch.down(apply);
          await pull(touch, spot, 60);
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(40);
          expect(mounted.state().isDragging).toBe(true);
          await letGo(touch);
          await rests(drawer);
          expect(presses).toBe(0);
          await touch.tap(apply);
          await expect.poll(() => presses).toBe(1);
        },
        TOUCH,
      );

      scenario(
        'content at its start: pulled down the drawer moves, pushed up the content scrolls',
        async ({ mount, pointer, touch }) => {
          const mounted = await mount({ template: page({ content: [LIST] }) });
          const drawer = await openIt(mounted, pointer);
          const list = byId(mounted, 'list');
          const spot = spotsFrom(mounted, list);
          await touch.down(list);
          await pull(touch, spot, 80);
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(50);
          expect(list.scrollTop).toBe(0);
          await letGo(touch);
          await rests(drawer);

          await touch.down(list);
          await pull(touch, spot, -80);
          await expect.poll(() => list.scrollTop).toBeGreaterThan(30);
          expectShift(drawer, 0, 0);
          expect(mounted.state().isDragging).toBe(false);
          await letGo(touch);
        },
        TOUCH,
      );

      scenario(
        'on the handle the drawer always has it, scrolled content or not',
        async ({ mount, pointer, touch }) => {
          const mounted = await mount({ template: page({ content: [LIST] }) });
          const drawer = await openIt(mounted, pointer);
          const list = byId(mounted, 'list');
          list.scrollTop = 200;
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await touch.down(handle);
          await pull(touch, spot, 80);
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(50);
          expect(mounted.state().isDragging).toBe(true);
          expect(list.scrollTop).toBe(200);
          await letGo(touch);
          await rests(drawer);
          expect(drawer.open).toBe(true);
        },
        TOUCH,
      );

      scenario(
        'scrolled content scrolls back to its start, and from there the drawer goes on',
        async ({ mount, pointer, touch }) => {
          const mounted = await mount({ template: page({ content: [LIST] }) });
          const drawer = await openIt(mounted, pointer);
          const list = byId(mounted, 'list');
          list.scrollTop = 200;
          const spot = spotsFrom(mounted, list);
          await touch.down(list);
          await pull(touch, spot, 60);
          await expect.poll(() => list.scrollTop).toBeLessThan(190);
          expectShift(drawer, 0, 0);
          await letGo(touch);

          list.scrollTop = 20;
          await touch.down(list);
          await pull(touch, spot, 120);
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(20);
          expect(list.scrollTop).toBe(0);
          await letGo(touch);
          await rests(drawer);
        },
        TOUCH,
      );

      scenario(
        'a row that scrolls sideways keeps a finger that goes sideways',
        async ({ mount, pointer, touch }) => {
          const mounted = await mount({
            template: page({
              content: [
                h(
                  'div',
                  { id: 'row', style: 'height: 60px; overflow-x: auto' },
                  h('div', { style: 'width: 2000px; height: 40px' }),
                ),
              ],
            }),
          });
          const drawer = await openIt(mounted, pointer);
          const row = byId(mounted, 'row');
          const spot = spotsFrom(mounted, row);
          await touch.down(row);
          for (const x of [20, 40, 60, 80, 100]) {
            await touch.move(spot(-x, x / 5));
          }
          await expect.poll(() => row.scrollLeft).toBeGreaterThan(40);
          expectShift(drawer, 0, 0);
          await letGo(touch);
        },
        TOUCH,
      );

      scenario(
        'an element whose touch-action keeps the axis gets the finger',
        async ({ mount, pointer, touch }) => {
          const mounted = await mount({
            template: page({
              content: [
                h('div', {
                  id: 'map',
                  style: 'height: 60px; touch-action: none',
                }),
                h('div', {
                  id: 'swiped',
                  style: 'height: 60px; touch-action: pan-y',
                }),
              ],
            }),
          });
          const drawer = await openIt(mounted, pointer);
          const map = byId(mounted, 'map');
          await touch.down(map);
          await pull(touch, spotsFrom(mounted, map), 60);
          await pause(50);
          expectShift(drawer, 0, 0);
          await letGo(touch);
          // `pan-y` leaves the browser this axis, so the drawer has it.
          const swiped = byId(mounted, 'swiped');
          await touch.down(swiped);
          await pull(touch, spotsFrom(mounted, swiped), 60);
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(40);
          await letGo(touch);
          await rests(drawer);
        },
        TOUCH,
      );

      scenario(
        'a field keeps the finger while it has focus, and only then',
        async ({ mount, pointer, touch }) => {
          const mounted = await mount({
            template: page({
              content: [h('input', { id: 'name', 'aria-label': 'Name' })],
            }),
          });
          const drawer = await openIt(mounted, pointer);
          const name = byId(mounted, 'name');
          await touch.down(name);
          await pull(touch, spotsFrom(mounted, name), 60);
          await expect.poll(() => shift(drawer).y).toBeGreaterThan(40);
          await letGo(touch);
          await rests(drawer);
          name.focus();
          await touch.down(name);
          await pull(touch, spotsFrom(mounted, name), 60);
          await pause(50);
          expectShift(drawer, 0, 0);
          await letGo(touch);
        },
        TOUCH,
      );
    });

    group('a controlled drawer', () => {
      scenario(
        'whose owner never answers glides out, comes back and stays open',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { isOpen: true },
            events: EVENTS,
          });
          const drawer = root(mounted);
          await rests(drawer);
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 220));
          await letGo(pointer);
          expect(details(mounted, 'openChange')).toEqual([false]);
          await expect.poll(() => shift(drawer).y, GLIDE).toBeGreaterThan(260);
          expect(drawer.matches(':modal')).toBe(true);
          expect(drawer.contains(document.activeElement)).toBe(true);
          await rests(drawer);
          expect(drawer.open).toBe(true);
          expect(details(mounted, 'openChange')).toEqual([false]);
        },
        PHASE,
      );

      scenario(
        'whose owner answers 300 ms late closes in one move',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(),
            props: { isOpen: true },
          });
          const drawer = root(mounted);
          await rests(drawer);
          const handle = mounted.part('handle');
          const spot = spotsFrom(mounted, handle);
          await pointer.down(handle);
          await pointer.move(spot(0, 220));
          await pause(150);
          const places: number[] = [];
          let isWatching = true;
          const watch = () => {
            if (!drawer.open) return;
            places.push(shift(drawer).y);
            if (isWatching) requestAnimationFrame(watch);
          };
          await pointer.up();
          watch();
          await pause(300);
          await mounted.setProps({ isOpen: false });
          await closed(drawer);
          isWatching = false;
          for (const [index, place] of places.entries()) {
            expect(place).toBeGreaterThanOrEqual((places[index - 1] ?? 0) - 1);
          }
        },
        PHASE,
      );
    });

    group('side none', () => {
      scenario(
        'it is a plain dialog: no drag, and translate is the consumer’s',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page({ side: 'none', css: 'translate: 10px 5px' }),
            props: { side: 'none' },
          });
          await pointer.click(mounted.part('trigger'));
          const drawer = root(mounted);
          await expect.poll(() => drawer.open).toBe(true);
          expectShift(drawer, 10, 5);
          expect(drawer.getAnimations()).toEqual([]);
          const space = byId(mounted, 'space');
          await pointer.down(space);
          await pointer.move(spotsFrom(mounted, space)(0, 100));
          await pause(50);
          expectShift(drawer, 10, 5);
          await letGo(pointer);
          await pointer.click(mounted.part('close'));
          await closed(drawer);
        },
        PHASE,
      );

      scenario(
        'changed while open, it stays open with its text and its focus',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page({
              content: [h('input', { id: 'name', 'aria-label': 'Name' })],
            }),
            events: EVENTS,
          });
          const drawer = await openIt(mounted, pointer);
          const name = byId(mounted, 'name') as HTMLInputElement;
          await pointer.click(name);
          await keyboard.press('a');
          for (const side of ['none', 'bottom'] as const) {
            await mounted.setProps({ side });
            expect(byId(mounted, 'name')).toBe(name);
            expect(name.value).toBe('a');
            expect(document.activeElement).toBe(name);
            expect(drawer.matches(':modal')).toBe(true);
            expectShift(drawer, 0, 0);
          }
          expect(details(mounted, 'openChange')).toEqual([true]);
        },
        PHASE,
      );
    });

    group('agent bridge', () => {
      const listed = () =>
        createAgent()
          .snapshot()
          .filter((entry) => entry.component === 'drawer' && !entry.offPage);

      scenario(
        'an agent sees a drawer by its title, and opens and closes it',
        async ({ mount }) => {
          const mounted = await mount({ template: page(), events: EVENTS });
          const drawer = root(mounted);
          expect(listed()).toHaveLength(1);
          const [entry] = listed();
          expect(entry).toMatchObject({
            label: 'Filters',
            open: false,
          });
          expect(entry!.actions).toContain('setOpen');
          expect(entry!.actions).not.toContain('setSnapPoint');

          const setOpen = (isOpen: boolean) =>
            createAgent().act({
              steps: [{ ref: entry!.ref, action: 'setOpen', args: [isOpen] }],
            } as never);
          await setOpen(true);
          await expect.poll(() => drawer.matches(':modal')).toBe(true);
          expect(listed()[0]).toMatchObject({ open: true });
          await setOpen(false);
          await closed(drawer);
          expect(details(mounted, 'openChange')).toEqual([true, false]);
          // An agent's close is no dismissal.
          expect(dismissals(mounted)).toEqual([]);
        },
        PHASE,
      );
    });

    scenario(
      'opening, dragging and closing render nothing',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: page() });
        const before = mounted.renderCount();
        const drawer = await openIt(mounted, pointer);
        const handle = mounted.part('handle');
        const spot = spotsFrom(mounted, handle);
        await pointer.down(handle);
        for (const y of [40, 80, 120, 160, 220]) {
          await pointer.move(spot(0, y));
        }
        await letGo(pointer);
        await closed(drawer);
        expect(mounted.renderCount()).toBe(before);
      },
      PHASE,
    );

    scenario(
      'it is read as a dialog, without its bar',
      async ({ mount, pointer, spoken }) => {
        const mounted = await mount({ template: page() });
        await openIt(mounted, pointer);
        const phrases = await spoken();
        expect(phrases).toContain('dialog, Filters');
        expect(phrases.join(' / ')).not.toMatch(/slider/);
      },
      PHASE,
    );

    group('real screen readers', () => {
      scenario(
        'Enter on the trigger reads the dialog without its bar, and Escape reads the trigger again',
        async ({ mount, screenReader }) => {
          const heard = {
            voiceover: {
              trigger: /Filters button/,
              dialog: /Filters dialog with \d+ items heading level 2 Filters/,
            },
            nvda: {
              trigger: /Filters, button/,
              dialog: /Filters, dialog/,
            },
          }[screenReader.name];
          const mounted = await mount({ template: page() });
          await screenReader.startFrom(byId(mounted, 'before'));
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.trigger);
          await screenReader.press('Enter');
          const dialog = await screenReader.spoken();
          expect.soft(dialog).toMatch(heard.dialog);
          expect.soft(dialog).not.toMatch(/slider/);
          await rests(root(mounted));
          await screenReader.press('Escape');
          await closed(root(mounted));
          // Focus goes back once the drawer is out of sight. What is said tells
          // that the reader followed: VoiceOver's item text stays the one of
          // the last key (probed, as for a dialog with an exit animation).
          let returned = '';
          await expect
            .poll(async () => (returned += await screenReader.spoken()), {
              timeout: 10_000,
            })
            .toMatch(heard.trigger);
        },
        { ...PHASE, needs: ['screenReader'] },
      );
    });
  },
);
