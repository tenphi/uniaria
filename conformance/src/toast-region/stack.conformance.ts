/**
 * ToastRegion conformance, step 3 of the spec approved by @tenphi on
 * 2026-12-22 (`packages/core/src/components/toast-region/spec.md`, Styling
 * tokens): stacks. With `isStacked` the region measures its toasts and
 * writes what the consumer's CSS needs to pile them up and spread them out:
 * each toast's place, its height and the height of those in front of it.
 *
 * Phase 38. Every scenario here is skipped until the implementation raises
 * the adapters to it.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  COMPONENT,
  endExit,
  exits,
  expectShown,
  page,
  put,
  setUp,
} from './fixtures';
import type { MountedRegion, RegionOptions } from './fixtures';
import type { ToastRegionProps, ToastRegionState } from './types';

const PHASE = { phase: 38 } as const;

/** Toasts as tall as their text: 20 px a line, the title's included. */
function stackPage(options: RegionOptions = {}): TemplateNode[] {
  return [
    ...page({
      hasClose: false,
      ...options,
      rootClass: `sc-lines ${options.rootClass ?? ''}`,
    }),
    h(
      'style',
      null,
      '.sc-lines .sc-toast { height: auto }' +
        ' .sc-lines .sc-toast > * { display: block; white-space: pre; margin: 0 }' +
        // A pile: every toast as tall as the one in front.
        ' .sc-pile .sc-toast { height: var(--toast-front-height, auto); overflow: hidden }',
    ),
  ];
}

/** A toast `lines` high, with its title in the first. */
const lines = (title: string, count: number) => ({
  title,
  duration: null,
  ...(count > 1
    ? {
        description: Array.from({ length: count - 1 }, () => 'Text').join('\n'),
      }
    : {}),
});

const read = (element: HTMLElement, name: string) =>
  element.style.getPropertyValue(name);

/** Where a toast is in the stack, as the region wrote it. */
const placeOf = (toast: HTMLElement) => ({
  index: read(toast, '--toast-index'),
  offset: read(toast, '--toast-offset'),
  height: read(toast, '--toast-height'),
});

const place = (index: number, offset: number, height: number) => ({
  index: String(index),
  offset: `${offset}px`,
  height: `${height}px`,
});

const expectPlace = (toast: HTMLElement, expected: ReturnType<typeof place>) =>
  expect.poll(() => placeOf(toast)).toEqual(expected);

/** The height of the toast in front, and of all of them. */
const expectStack = (mounted: MountedRegion, front: number, all: number) =>
  expect
    .poll(() => {
      const root = mounted.part('root');
      return [read(root, '--toast-front-height'), read(root, '--stack-height')];
    })
    .toEqual([`${front}px`, `${all}px`]);

export const toastRegionStackConformance = defineConformance<
  ToastRegionProps,
  ToastRegionState
>(COMPONENT, ({ scenario, group }) => {
  group('stacks', () => {
    scenario(
      'each toast has its place, its height and the height of those in front',
      async (context) => {
        const setup = await setUp(context, {
          template: stackPage(),
          props: { isStacked: true },
        });
        const { mounted } = setup;
        const { element: first } = await put(setup, lines('First', 1));
        await expectPlace(first, place(0, 0, 20));
        await expectStack(mounted, 20, 20);

        const { element: second } = await put(setup, lines('Second', 3));
        await expectPlace(second, place(0, 0, 60));
        await expectPlace(first, place(1, 60, 20));

        const { element: third } = await put(setup, lines('Third', 2));
        await expectPlace(third, place(0, 0, 40));
        await expectPlace(second, place(1, 40, 60));
        await expectPlace(first, place(2, 100, 20));
        await expectStack(mounted, 40, 120);
      },
      PHASE,
    );

    scenario(
      'without isStacked nothing is measured, and turning it off takes it all away',
      async (context) => {
        const setup = await setUp(context, { template: stackPage() });
        const { mounted } = setup;
        const { element } = await put(setup, lines('Saved', 2));
        const nothing = { index: '', offset: '', height: '' };
        const root = mounted.part('root');
        expect(placeOf(element)).toEqual(nothing);
        expect(read(root, '--stack-height')).toBe('');
        expect(root.hasAttribute('data-stacked')).toBe(false);

        await mounted.setProps({ isStacked: true });
        expect(root.hasAttribute('data-stacked')).toBe(true);
        await expectPlace(element, place(0, 0, 40));
        await expectStack(mounted, 40, 40);

        await mounted.setProps({ isStacked: false });
        expect(root.hasAttribute('data-stacked')).toBe(false);
        await expect.poll(() => placeOf(element)).toEqual(nothing);
        expect(read(root, '--toast-front-height')).toBe('');
        expect(read(root, '--stack-height')).toBe('');
      },
      PHASE,
    );

    scenario(
      'a toast’s own height is known also while CSS gives it the front one’s',
      async (context) => {
        const setup = await setUp(context, {
          template: stackPage({ rootClass: 'sc-pile' }),
          props: { isStacked: true },
        });
        const { mounted } = setup;
        const { element: first } = await put(setup, lines('First', 3));
        await expectPlace(first, place(0, 0, 60));
        const { element: second } = await put(setup, lines('Second', 1));
        await expectPlace(second, place(0, 0, 20));
        await expectPlace(first, place(1, 20, 60));
        await expectStack(mounted, 20, 80);
        // As the CSS has it, with no inline height left from measuring.
        expect(first.offsetHeight).toBe(20);
        expect(read(first, 'height')).toBe('');
      },
      PHASE,
    );

    scenario(
      'a toast whose text grows is measured again, also in a pile',
      async (context) => {
        const setup = await setUp(context, {
          template: stackPage({ rootClass: 'sc-pile' }),
          props: { isStacked: true },
        });
        const { mounted, queue } = setup;
        const { id, element: first } = await put(setup, lines('Uploading', 1));
        const { element: second } = await put(setup, lines('Saved', 1));
        await expectPlace(first, place(1, 20, 20));
        queue.update(id, lines('Uploaded', 3));
        await expectPlace(first, place(1, 20, 60));
        await expectPlace(second, place(0, 0, 20));
        await expectStack(mounted, 20, 80);
      },
      PHASE,
    );

    scenario(
      'a closing toast keeps its place while the others close up around it',
      async (context) => {
        const setup = await setUp(context, {
          template: stackPage({ rootClass: 'sc-slow' }),
          props: { isStacked: true },
        });
        const { mounted, queue } = setup;
        const first = await put(setup, lines('First', 1));
        const second = await put(setup, lines('Second', 3));
        const third = await put(setup, lines('Third', 2));
        await expectPlace(first.element, place(2, 100, 20));

        queue.close(second.id);
        await exits(second.element);
        await expectPlace(first.element, place(1, 40, 20));
        expect(placeOf(second.element)).toEqual(place(1, 40, 60));
        await expectStack(mounted, 40, 60);

        endExit(second.element);
        await expectShown(mounted, [third.id, first.id]);
        expect(placeOf(third.element)).toEqual(place(0, 0, 40));
        expect(placeOf(first.element)).toEqual(place(1, 40, 20));
      },
      PHASE,
    );

    scenario(
      'a toast that waits for room isn’t in the stack',
      async (context) => {
        const setup = await setUp(context, {
          template: stackPage(),
          props: { isStacked: true, maxVisible: 2 },
        });
        const { mounted, queue } = setup;
        const first = await put(setup, lines('First', 3));
        const second = await put(setup, lines('Second', 1));
        const third = await put(setup, lines('Third', 1));
        await expectShown(mounted, [third.id, second.id]);
        await expectPlace(second.element, place(1, 20, 20));
        await expectStack(mounted, 20, 40);
        // It comes back, and counts again.
        queue.close(third.id);
        await expectShown(mounted, [second.id, first.id]);
        await expectStack(mounted, 20, 80);
      },
      PHASE,
    );

    scenario(
      'measuring renders nothing',
      async (context) => {
        let renders = 0;
        const setup = await setUp(context, {
          template: stackPage({ onRender: () => (renders += 1) }),
          props: { isStacked: true },
        });
        const { mounted } = setup;
        const { element } = await put(setup, lines('First', 2));
        await put(setup, lines('Second', 1));
        await expectPlace(element, place(1, 20, 40));
        const before = renders;
        const owner = mounted.renderCount();
        // It grows with nothing rendered: its padding does.
        element.style.paddingBlock = '10px';
        await expectPlace(element, place(1, 20, 60));
        await expectStack(mounted, 20, 80);
        expect(renders).toBe(before);
        expect(mounted.renderCount()).toBe(owner);
      },
      PHASE,
    );
  });
});
