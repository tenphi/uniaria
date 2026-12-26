/**
 * ColorArea conformance, from the spec approved by the coordinating session,
 * delegated by @tenphi on 2026-12-24
 * (`packages/core/src/components/color-picker/spec.md`): a color's saturation
 * and brightness on an area of its own. What the pieces share is ColorPicker's
 * suite.
 *
 * The texts and roles were heard with VoiceOver and NVDA in a probe of plain
 * HTML, on 2026-12-26 (spec, What a screen reader should say).
 */

import { defineConformance, h } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import { AREA_LAYOUT, areaRoot, spotAt } from './markup';
import type { ColorAreaProps, ColorAreaState } from './types';

type Area = Mounted<ColorAreaProps, ColorAreaState>;

const PHASE = { phase: 71 } as const;
const READER = { phase: 71, needs: ['screenReader'] } as const;

const EVENTS = ['valueChange', 'valueCommit'];
const PURPLE = '#7a4dbf';

const page = () => [AREA_LAYOUT, areaRoot()];
const x = (mounted: Area) => mounted.part('xInput') as HTMLInputElement;
const y = (mounted: Area) => mounted.part('yInput') as HTMLInputElement;
const numbers = (mounted: Area) => [
  Number(x(mounted).value),
  Number(y(mounted).value),
];
const detailsOf = (mounted: Area, name: string) =>
  mounted.events
    .filter((each) => each.name === name)
    .map((each) => each.detail);
const changes = (mounted: Area) => detailsOf(mounted, 'valueChange');
const commits = (mounted: Area) => detailsOf(mounted, 'valueCommit');
const variable = (element: HTMLElement, name: string) =>
  element.style.getPropertyValue(name).trim();
const textOf = (input: HTMLInputElement) =>
  input.getAttribute('aria-valuetext');

export const colorAreaConformance = defineConformance<
  ColorAreaProps,
  ColorAreaState
>('color-area', ({ scenario, group }) => {
  scenario(
    'has two native ranges from 0 to 100, which submit nothing',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE },
      });
      for (const input of [x(mounted), y(mounted)]) {
        expect(input.type).toBe('range');
        expect([input.min, input.max, input.step]).toEqual(['0', '100', '1']);
        expect(input.getAttribute('form')).toBe('');
        expect(input.getAttribute('autocomplete')).toBe('off');
      }
      expect(numbers(mounted)).toEqual([60, 75]);
      expect(mounted.state()).toEqual({
        value: PURPLE,
        isDragging: false,
        isDisabled: false,
        isReadOnly: false,
        hasPicker: false,
      });
    },
    PHASE,
  );

  scenario(
    'Enter submits no form',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        // With a submit button: only then does Chromium submit from a range.
        template: h('form', null, ...page(), h('button', null, 'Save')),
        props: { defaultValue: PURPLE },
      });
      const form = mounted.container.querySelector('form')!;
      let submits = 0;
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        submits++;
      });
      expect([...new FormData(form)]).toEqual([]);
      for (const input of [x(mounted), y(mounted)]) {
        input.focus();
        await keyboard.press('Enter');
      }
      expect(submits).toBe(0);
    },
    PHASE,
  );

  scenario(
    'has the hue, the thumb’s color and its place for the design system',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { value: PURPLE, hasAlpha: true },
      });
      const root = mounted.part();
      const thumb = mounted.part('thumb');
      expect(variable(root, '--color-hue')).toBe('rgb(101 0 255)');
      expect(variable(thumb, '--thumb-color')).toBe('rgb(122 77 191)');
      for (const element of [root, thumb]) {
        expect(variable(element, '--area-x')).toBe('60%');
        expect(variable(element, '--area-y')).toBe('25%');
      }
      // Without its alpha, and gray keeps the hue.
      await mounted.setProps({ value: '#80808000' });
      expect(variable(root, '--color-hue')).toBe('rgb(101 0 255)');
      expect(variable(thumb, '--thumb-color')).toBe('rgb(128 128 128)');
    },
    PHASE,
  );

  group('keyboard', () => {
    scenario(
      'each key moves its axis, and is committed once it is let go',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        x(mounted).focus();
        const after = async (key: string) => {
          await keyboard.press(key);
          return numbers(mounted);
        };
        expect(await after('ArrowRight')).toEqual([61, 75]);
        expect(await after('ArrowUp')).toEqual([61, 76]);
        await keyboard.down('Shift');
        expect(await after('ArrowLeft')).toEqual([51, 76]);
        expect(await after('ArrowDown')).toEqual([51, 66]);
        await keyboard.up('Shift');
        expect(await after('PageUp')).toEqual([51, 76]);
        expect(await after('PageDown')).toEqual([51, 66]);
        expect(await after('Home')).toEqual([0, 66]);
        expect(await after('End')).toEqual([100, 66]);
        expect(commits(mounted)).toEqual(changes(mounted));
        expect(changes(mounted)).toHaveLength(8);
        mounted.clearEvents();
        await keyboard.down('ArrowLeft');
        await keyboard.down('ArrowLeft');
        await keyboard.up('ArrowLeft');
        expect(mounted.eventNames()).toEqual([
          'valueChange',
          'valueChange',
          'valueCommit',
        ]);
      },
      PHASE,
    );

    scenario(
      'black keeps the saturation, and gives it back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: '#33260d' },
          events: EVENTS,
        });
        expect(numbers(mounted)).toEqual([75, 20]);
        x(mounted).focus();
        await keyboard.press('PageDown');
        await keyboard.press('PageDown');
        expect(mounted.state().value).toBe('#000000');
        expect(numbers(mounted)).toEqual([75, 0]);
        // It is black at any saturation, so nothing is reported.
        await keyboard.press('ArrowRight');
        expect(changes(mounted)).toHaveLength(2);
        await keyboard.press('PageUp');
        expect(numbers(mounted)).toEqual([76, 10]);
      },
      PHASE,
    );
  });

  group('pointer', () => {
    scenario(
      'a press moves the thumb there, a drag follows, and a release commits',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: '#ff0000' },
          events: EVENTS,
        });
        await pointer.down(spotAt(mounted.container, '50-50'));
        expect(numbers(mounted)).toEqual([50, 50]);
        expect(mounted.state().isDragging).toBe(true);
        await pointer.move(spotAt(mounted.container, '25-75'));
        expect(numbers(mounted)).toEqual([25, 75]);
        expect(commits(mounted)).toEqual([]);
        await pointer.up();
        expect(commits(mounted)).toEqual([mounted.state().value]);
        expect(mounted.state().isDragging).toBe(false);
      },
      PHASE,
    );

    scenario(
      'Escape during a drag puts the value back as it was written',
      async ({ mount, pointer, keyboard }) => {
        const given = 'rgb(122 77 191)';
        const mounted = await mount({
          template: page(),
          props: { defaultValue: given },
          events: EVENTS,
        });
        await pointer.down(spotAt(mounted.container, '50-50'));
        await pointer.move(spotAt(mounted.container, '0-50'));
        await keyboard.press('Escape');
        await pointer.up();
        expect(mounted.state().value).toBe(given);
        expect(numbers(mounted)).toEqual([60, 75]);
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'from right to left the horizontal axis swaps',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: [AREA_LAYOUT, h('div', { dir: 'rtl' }, areaRoot())],
          props: { defaultValue: '#ff0000' },
        });
        await pointer.click(spotAt(mounted.container, '25-75'));
        expect(numbers(mounted)).toEqual([75, 75]);
        await keyboard.press('ArrowRight');
        expect(numbers(mounted)).toEqual([74, 75]);
      },
      PHASE,
    );

    scenario(
      'a window that loses focus gives back the color as it was, also none and before a move',
      async ({ mount, pointer }) => {
        for (const given of ['rgb(122 77 191)', null]) {
          const mounted = await mount({
            template: page(),
            props: { defaultValue: given },
            events: EVENTS,
          });
          const { container } = mounted;
          const before = numbers(mounted);
          for (const shouldMove of [true, false]) {
            await pointer.down(spotAt(container, '50-50'));
            if (shouldMove) await pointer.move(spotAt(container, '25-75'));
            expect(mounted.state().value).not.toBe(given);
            window.dispatchEvent(new Event('blur'));
            await pointer.up();
            expect(mounted.state().value).toBe(given);
            expect(changes(mounted).at(-1)).toBe(given);
            expect(numbers(mounted)).toEqual(before);
          }
          expect(commits(mounted)).toEqual([]);
        }
      },
      PHASE,
    );

    scenario(
      'each change says why it happened',
      async ({ mount, pointer, keyboard }) => {
        const said: string[] = [];
        const mounted = await mount({
          template: page(),
          props: {
            defaultValue: '#ff0000',
            onValueChange: (_, { reason }) =>
              void said.push(`change ${reason}`),
            onValueCommit: (_, { reason }) =>
              void said.push(`commit ${reason}`),
          },
        });
        /** What was said since the last call, each run of the same once. */
        const take = () =>
          said.splice(0).filter((each, index, all) => each !== all[index - 1]);
        await pointer.click(spotAt(mounted.container, '50-50'));
        expect(take()).toEqual(['change press', 'commit press']);
        // Unlike on a track, what follows a press is a drag.
        await pointer.down(spotAt(mounted.container, '25-75'));
        await pointer.move(spotAt(mounted.container, '0-100'));
        await pointer.up();
        expect(take()).toEqual(['change press', 'change drag', 'commit drag']);
        await keyboard.press('ArrowRight');
        expect(take()).toEqual(['change step', 'commit step']);
        // A swipe of a phone's screen reader.
        x(mounted).value = '20';
        x(mounted).dispatchEvent(new Event('input', { bubbles: true }));
        expect(take()).toEqual(['change input', 'commit input']);
      },
      PHASE,
    );
  });

  group('no color', () => {
    scenario(
      'stands at red, and a press there takes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: page(), events: EVENTS });
        expect(numbers(mounted)).toEqual([100, 100]);
        for (const part of ['root', 'thumb', 'xInput', 'yInput']) {
          expect(mounted.part(part).hasAttribute('data-empty'), part).toBe(
            true,
          );
        }
        await pointer.click(spotAt(mounted.container, '100-100'));
        expect(changes(mounted)).toEqual(['#ff0000']);
        expect(commits(mounted)).toEqual(['#ff0000']);
        expect(mounted.part().hasAttribute('data-empty')).toBe(false);
      },
      PHASE,
    );

    scenario(
      'a key that leaves the thumb there takes it too, and Escape gives none back',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({ template: page(), events: EVENTS });
        await pointer.down(spotAt(mounted.container, '100-100'));
        await keyboard.press('Escape');
        await pointer.up();
        expect(changes(mounted)).toEqual(['#ff0000', null]);
        expect(commits(mounted)).toEqual([]);
        await keyboard.press('End');
        expect(commits(mounted)).toEqual(['#ff0000']);
      },
      PHASE,
    );
  });

  scenario(
    'read-only it can be read, disabled it can’t be reached',
    async ({ mount, pointer, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE, isReadOnly: true },
        events: EVENTS,
      });
      expect(x(mounted).getAttribute('aria-readonly')).toBe('true');
      x(mounted).focus();
      await keyboard.press('ArrowRight');
      await pointer.click(spotAt(mounted.container, '50-50'));
      await mounted.setProps({ isReadOnly: false, isDisabled: true });
      expect(x(mounted).disabled).toBe(true);
      expect(mounted.part().hasAttribute('data-disabled')).toBe(true);
      await pointer.click(spotAt(mounted.container, '50-50'));
      expect(mounted.eventNames()).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'Tab stops at it once, and it is dragging only while it is dragged',
    async ({ mount, keyboard, pointer }) => {
      const mounted = await mount({
        // Text fields: WebKit's Tab skips buttons.
        template: [
          h('input', { id: 'before', 'aria-label': 'Before' }),
          ...page(),
          h('input', { id: 'after', 'aria-label': 'After' }),
        ],
        props: { defaultValue: PURPLE },
      });
      const field = (id: string) =>
        mounted.container.querySelector<HTMLElement>(`#${id}`)!;
      const isInside = () => mounted.part().contains(document.activeElement);
      field('before').focus();
      await keyboard.tab();
      expect(isInside()).toBe(true);
      await keyboard.tab();
      expect(document.activeElement).toBe(field('after'));
      await keyboard.tab({ isBackward: true });
      expect(isInside()).toBe(true);
      await keyboard.press('ArrowUp');
      await keyboard.tab({ isBackward: true });
      expect(document.activeElement).toBe(field('before'));
      const isDragging = () => mounted.part().hasAttribute('data-dragging');
      await pointer.down(spotAt(mounted.container, '50-50'));
      await pointer.move(spotAt(mounted.container, '25-75'));
      expect(isDragging()).toBe(true);
      await pointer.up();
      expect(isDragging()).toBe(false);
    },
    PHASE,
  );

  scenario(
    'both ranges are a 2D slider and say that they are read-only',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE, isReadOnly: true },
      });
      for (const input of [x(mounted), y(mounted)]) {
        expect(input.getAttribute('aria-roledescription')).toBe('2D slider');
        expect(input.getAttribute('aria-readonly')).toBe('true');
      }
      for (const part of ['root', 'thumb']) {
        expect(mounted.part(part).hasAttribute('data-readonly'), part).toBe(
          true,
        );
      }
    },
    PHASE,
  );

  scenario(
    'a disabled fieldset disables it',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: h('fieldset', { id: 'set' }, ...page()),
        props: { defaultValue: PURPLE },
        events: EVENTS,
      });
      mounted.container.querySelector<HTMLFieldSetElement>('#set')!.disabled =
        true;
      await expect.poll(() => mounted.state().isDisabled).toBe(true);
      await pointer.click(spotAt(mounted.container, '50-50'));
      expect(mounted.eventNames()).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'a phone’s screen reader sets an axis, and it is committed at once',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: '#ff0000', locale: 'en-US' },
        events: EVENTS,
      });
      /** A swipe of a phone's screen reader. */
      const swipe = (input: HTMLInputElement, value: string) => {
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      swipe(x(mounted), '50');
      expect(changes(mounted)).toEqual(['#ff8080']);
      expect(commits(mounted)).toEqual(['#ff8080']);
      expect(textOf(x(mounted))).toMatch(/^Saturation 50%, /);
      swipe(y(mounted), '0');
      expect(commits(mounted)).toEqual(['#ff8080', '#000000']);
      expect(numbers(mounted)).toEqual([50, 0]);
      await mounted.setProps({ isReadOnly: true });
      swipe(y(mounted), '100');
      // The range moved by itself, and is put back.
      await expect.poll(() => numbers(mounted)).toEqual([50, 0]);
      expect(changes(mounted)).toHaveLength(2);
      expect(commits(mounted)).toHaveLength(2);
    },
    PHASE,
  );

  scenario(
    'once focus left, a step counts from the value',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: [h('button', { id: 'before' }, 'Before'), ...page()],
        props: { value: '#ff0000' },
        events: EVENTS,
      });
      x(mounted).focus();
      await keyboard.press('ArrowLeft');
      await keyboard.press('ArrowLeft');
      mounted.container.querySelector<HTMLElement>('#before')!.focus();
      x(mounted).focus();
      await keyboard.press('ArrowLeft');
      expect(changes(mounted)).toEqual(['#ff0303', '#ff0505', '#ff0303']);
    },
    PHASE,
  );

  scenario(
    'a controlled one changes only when its owner changes it',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { value: '#ff0000' },
        events: EVENTS,
      });
      x(mounted).focus();
      await keyboard.press('Home');
      await keyboard.press('PageDown');
      // A key moves its own axis from the color asked for last.
      expect(changes(mounted)).toEqual(['#ffffff', '#e6e6e6']);
      expect(numbers(mounted)).toEqual([100, 100]);
      expect(commits(mounted)).toEqual([]);
      await mounted.setProps({ value: '#ffffff' });
      await mounted.setProps({ value: '#e6e6e6' });
      expect(numbers(mounted)).toEqual([0, 90]);
      expect(commits(mounted)).toEqual(['#e6e6e6']);
    },
    PHASE,
  );

  group('what a screen reader hears', () => {
    scenario(
      'a 2D slider with its name, in a group without one',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        const labels = () =>
          ['xInput', 'yInput'].map((part) =>
            mounted.part(part).getAttribute('aria-label'),
          );
        expect(mounted.part().getAttribute('role')).toBe('group');
        // With a name of its own, both readers say "Color" twice.
        expect(mounted.part().hasAttribute('aria-label')).toBe(false);
        expect(labels()).toEqual(['Color', 'Color']);
        expect(x(mounted).getAttribute('aria-roledescription')).toBe(
          '2D slider',
        );
        await mounted.setProps({
          areaLabel: 'Farbe',
          areaRoleDescription: '2D-Regler',
        });
        expect(labels()).toEqual(['Farbe', 'Farbe']);
        expect(x(mounted).getAttribute('aria-roledescription')).toBe(
          '2D-Regler',
        );
      },
      PHASE,
    );

    scenario(
      'both axes as it is reached, one after a key, and what it looks like',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, locale: 'en-US' },
        });
        expect(textOf(x(mounted))).toBe(
          'Saturation 60%, Brightness 75%, dark vibrant purple',
        );
        x(mounted).focus();
        await keyboard.press('ArrowRight');
        expect(textOf(x(mounted))).toBe('Saturation 61%, dark vibrant purple');
        await keyboard.press('ArrowUp');
        expect(document.activeElement).toBe(y(mounted));
        expect(textOf(y(mounted))).toBe('Brightness 76%, dark vibrant purple');
      },
      PHASE,
    );

    scenario(
      'that there is no color',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        expect(textOf(x(mounted))).toBe('No color');
      },
      PHASE,
    );
  });

  scenario(
    'a real screen reader reads both axes, and then the one that moved',
    async ({ mount, screenReader }) => {
      const mounted = await mount({
        template: [
          h('input', { id: 'before', 'aria-label': 'Before' }),
          ...page(),
        ],
        props: { defaultValue: PURPLE },
      });
      await screenReader.startFrom(
        mounted.container.querySelector<HTMLElement>('#before')!,
      );
      await screenReader.press('Tab');
      // NVDA says "60 percent".
      expect
        .soft(await screenReader.spoken())
        .toMatch(/Saturation 60( percent|%).*Brightness 75( percent|%)/);
      await screenReader.press('ArrowRight');
      expect
        .soft(await screenReader.spoken())
        .toMatch(/Saturation 61( percent|%)/);
      await screenReader.press('ArrowUp');
      expect
        .soft(await screenReader.spoken())
        .toMatch(/Brightness 76( percent|%)/);
    },
    READER,
  );

  scenario(
    'renders nothing as it is dragged',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE },
      });
      const renders = mounted.renderCount();
      await pointer.down(spotAt(mounted.container, '50-50'));
      await pointer.move(spotAt(mounted.container, '25-75'));
      await pointer.up();
      expect(numbers(mounted)).toEqual([25, 75]);
      expect(mounted.renderCount()).toBe(renders);
    },
    PHASE,
  );
});
