/**
 * ColorSwatchGroup conformance, from the spec approved by the coordinating
 * session, delegated by @tenphi on 2026-12-24
 * (`packages/core/src/components/color-picker/spec.md`): fixed colors to choose
 * from, in a group of its own. In a picker it is ColorPicker's suite.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import { radioOf, SWATCH_LAYOUT, SWATCHES, swatchesRoot } from './markup';
import type { ColorSwatchGroupProps, ColorSwatchGroupState } from './types';

type Group = Mounted<ColorSwatchGroupProps, ColorSwatchGroupState>;

const PHASE = { phase: 74 } as const;
const READER = { phase: 74, needs: ['screenReader'] } as const;

const EVENTS = ['valueChange', 'valueCommit'];
const GREEN = 'rgb(0 255 0)';

/** Text fields around the group, for Tab: WebKit's Tab skips buttons. */
const page = () => [
  SWATCH_LAYOUT,
  h('input', { id: 'before', 'aria-label': 'Before' }),
  swatchesRoot(),
  h('input', { id: 'after', 'aria-label': 'After' }),
];
const radio = (mounted: Group, key: string) => radioOf(mounted.container, key);
const checked = (mounted: Group) =>
  SWATCHES.filter(({ key }) => radio(mounted, key).checked).map(
    ({ key }) => key,
  );
const detailsOf = (mounted: Group, name: string) =>
  mounted.events
    .filter((each) => each.name === name)
    .map((each) => each.detail);
const changes = (mounted: Group) => detailsOf(mounted, 'valueChange');
const commits = (mounted: Group) => detailsOf(mounted, 'valueCommit');

export const colorSwatchGroupConformance = defineConformance<
  ColorSwatchGroupProps,
  ColorSwatchGroupState
>('color-swatch-group', ({ scenario, group }) => {
  scenario(
    'is a radio group of colors, with a name for each',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { items: SWATCHES },
      });
      const root = mounted.part();
      expect(root.getAttribute('role')).toBe('radiogroup');
      expect(root.getAttribute('aria-labelledby')).toBe(
        mounted.part('label').id,
      );
      const names = SWATCHES.map(({ key }) =>
        radio(mounted, key).getAttribute('aria-label'),
      );
      // Its own text, else what the color looks like.
      expect(names[0]).toBe('Brand');
      expect(names[1]).toContain('red');
      expect(names[2]).toContain('green');
      expect(
        new Set(SWATCHES.map(({ key }) => radio(mounted, key).name)).size,
      ).toBe(1);
      const swatch = radio(mounted, GREEN).parentElement!;
      expect(swatch.style.getPropertyValue('--swatch-color')).toBe(
        'rgb(0 255 0)',
      );
      expect(checked(mounted)).toEqual([]);
      expect(root.hasAttribute('data-empty')).toBe(true);
    },
    PHASE,
  );

  scenario(
    'compares colors as colors, and a value of no swatch selects none',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { items: SWATCHES, value: 'rgb(122 77 191)' },
        events: EVENTS,
      });
      expect(checked(mounted)).toEqual(['#7a4dbf']);
      expect(mounted.state().selectedKey).toBe('#7a4dbf');
      expect(
        radio(mounted, '#7a4dbf').parentElement!.hasAttribute('data-selected'),
      ).toBe(true);
      await mounted.setProps({ value: '#0f0' });
      expect(checked(mounted)).toEqual([GREEN]);
      await mounted.setProps({ value: '#123456' });
      expect(checked(mounted)).toEqual([]);
      expect(mounted.state()).toMatchObject({
        value: '#123456',
        selectedKey: null,
      });
      expect(mounted.eventNames()).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'a press selects, and reports the color in `format`',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: page(),
        props: { items: SWATCHES, format: 'hex' },
        events: EVENTS,
      });
      await pointer.click(radio(mounted, GREEN));
      expect(changes(mounted)).toEqual(['#00ff00']);
      expect(commits(mounted)).toEqual(['#00ff00']);
      expect(checked(mounted)).toEqual([GREEN]);
      expect(document.activeElement).toBe(radio(mounted, GREEN));
      await pointer.click(radio(mounted, GREEN));
      expect(changes(mounted)).toHaveLength(1);
    },
    PHASE,
  );

  group('keyboard', () => {
    scenario(
      'arrow keys go to the next swatch and select it, and wrap',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { items: SWATCHES, defaultValue: '#7a4dbf' },
          events: EVENTS,
        });
        mounted.container.querySelector<HTMLElement>('#before')!.focus();
        await keyboard.tab();
        expect(document.activeElement).toBe(radio(mounted, '#7a4dbf'));
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowDown');
        await keyboard.press('ArrowRight');
        expect(commits(mounted)).toEqual(['#ff0000', '#00ff00', '#7a4dbf']);
        await keyboard.press('ArrowLeft');
        expect(document.activeElement).toBe(radio(mounted, GREEN));
        await keyboard.tab();
        expect(document.activeElement).toBe(
          mounted.container.querySelector('#after'),
        );
      },
      PHASE,
    );

    scenario(
      'Space and Enter select, and Enter submits no form',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          // With a submit button: only then does Chromium submit from a radio.
          template: h(
            'form',
            { id: 'form' },
            ...page(),
            h('button', { type: 'submit' }, 'Save'),
          ),
          props: { items: SWATCHES, name: 'accent' },
          events: EVENTS,
        });
        const form = mounted.container.querySelector('form')!;
        let submits = 0;
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          submits++;
        });
        radio(mounted, '#ff0000').focus();
        await keyboard.press('Space');
        expect(commits(mounted)).toEqual(['#ff0000']);
        radio(mounted, GREEN).focus();
        await keyboard.press('Enter');
        expect(commits(mounted)).toEqual(['#ff0000', '#00ff00']);
        expect(submits).toBe(0);
        expect(Object.fromEntries(new FormData(form))).toEqual({
          accent: '#00ff00',
        });
      },
      PHASE,
    );
  });

  scenario(
    'alpha counts only with `hasAlpha`',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { items: SWATCHES, value: '#7a4dbf80' },
      });
      expect(checked(mounted)).toEqual(['#7a4dbf']);
      await mounted.setProps({ hasAlpha: true });
      expect(checked(mounted)).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'tells two alphas apart with `hasAlpha`, and selects the first of two like ones',
    async ({ mount, pointer }) => {
      const items = [
        { key: '#ff000080' },
        { key: '#ff0000' },
        { key: 'rgb(255 0 0)' },
        { key: '#00ff0000', isDisabled: true },
      ];
      const keys = items.map(({ key }) => key);
      const mounted = await mount({
        template: [SWATCH_LAYOUT, swatchesRoot(keys)],
        props: { items, hasAlpha: true, defaultValue: '#f00' },
        events: EVENTS,
      });
      const on = () => keys.filter((key) => radio(mounted, key).checked);
      expect(on()).toEqual(['#ff0000']);
      expect(radio(mounted, '#00ff0000').disabled).toBe(true);
      expect(radio(mounted, '#00ff0000').getAttribute('aria-label')).toBe(
        'transparent',
      );
      await pointer.click(radio(mounted, '#ff000080'));
      expect(on()).toEqual(['#ff000080']);
      expect(commits(mounted)).toEqual(['#ff000080']);
      await mounted.setProps({ hasAlpha: false });
      // All three are red now, and only the first is ever selected.
      expect(on()).toEqual(['#ff000080']);
      const half = radio(mounted, '#ff000080');
      expect(half.value).toBe('#ff0000');
      expect(
        half.parentElement!.style.getPropertyValue('--swatch-color').trim(),
      ).toBe('rgb(255 0 0)');
    },
    PHASE,
  );

  scenario(
    'a color one step away is another one, and another notation is not',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { items: SWATCHES, value: '#7b4dbf' },
      });
      const chosen = () => mounted.state().selectedKey;
      expect(chosen()).toBe(null);
      await mounted.setProps({ value: 'oklch(52.76% 0.17204 298.52)' });
      expect(chosen()).toBe('#7a4dbf');
      await mounted.setProps({ value: '#7a4dc0' });
      expect(chosen()).toBe(null);
    },
    PHASE,
  );

  scenario(
    'each change says why it happened, and renders nothing',
    async ({ mount, keyboard, pointer }) => {
      const said: string[] = [];
      const mounted = await mount({
        template: page(),
        props: {
          items: SWATCHES,
          onValueChange: (_, { reason }) => void said.push(`change ${reason}`),
          onValueCommit: (_, { reason }) => void said.push(`commit ${reason}`),
        },
      });
      const renders = mounted.renderCount();
      await pointer.click(radio(mounted, '#ff0000'));
      expect(said.splice(0)).toEqual(['change press', 'commit press']);
      await keyboard.press('ArrowRight');
      expect(said.splice(0)).toEqual([
        'change navigation',
        'commit navigation',
      ]);
      radio(mounted, '#7a4dbf').focus();
      await keyboard.press('Enter');
      expect(said).toEqual(['change press', 'commit press']);
      expect(checked(mounted)).toEqual(['#7a4dbf']);
      expect(mounted.renderCount()).toBe(renders);
    },
    PHASE,
  );

  scenario(
    'a disabled swatch can’t be chosen, and a read-only group not at all',
    async ({ mount, pointer, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: {
          items: SWATCHES,
          disabledKeys: ['#ff0000'],
          defaultValue: '#7a4dbf',
        },
        events: EVENTS,
      });
      expect(radio(mounted, '#ff0000').disabled).toBe(true);
      radio(mounted, '#7a4dbf').focus();
      await keyboard.press('ArrowRight');
      expect(commits(mounted)).toEqual(['#00ff00']);
      mounted.clearEvents();
      await mounted.setProps({ isReadOnly: true });
      expect(mounted.part().getAttribute('aria-readonly')).toBe('true');
      await pointer.click(radio(mounted, '#7a4dbf'));
      expect(checked(mounted)).toEqual([GREEN]);
      await mounted.setProps({ isReadOnly: false, isDisabled: true });
      expect(radio(mounted, '#7a4dbf').disabled).toBe(true);
      expect(mounted.eventNames()).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'a controlled color changes only when its owner changes it',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: page(),
        props: { items: SWATCHES, value: '#7a4dbf' },
        events: EVENTS,
      });
      await pointer.click(radio(mounted, '#ff0000'));
      expect(changes(mounted)).toEqual(['#ff0000']);
      await expect.poll(() => checked(mounted)).toEqual(['#7a4dbf']);
      // Taken back while the owner may still owe the first one.
      await pointer.click(radio(mounted, '#7a4dbf'));
      expect(changes(mounted)).toEqual(['#ff0000', '#7a4dbf']);
      expect(commits(mounted)).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'a form’s reset gives back the default',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: h('form', null, ...page()),
        props: { items: SWATCHES, name: 'accent', defaultValue: '#7a4dbf' },
        events: EVENTS,
      });
      await pointer.click(radio(mounted, '#ff0000'));
      mounted.clearEvents();
      mounted.container.querySelector('form')!.reset();
      await expect.poll(() => checked(mounted)).toEqual(['#7a4dbf']);
      expect(changes(mounted)).toEqual(['#7a4dbf']);
      expect(commits(mounted)).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'a real screen reader reads a swatch by its name, and its place',
    async ({ mount, screenReader }) => {
      const mounted = await mount({
        template: [
          SWATCH_LAYOUT,
          h('input', { id: 'before', 'aria-label': 'Before' }),
          swatchesRoot(),
        ],
        props: { items: SWATCHES, defaultValue: '#7a4dbf' },
      });
      await screenReader.startFrom(
        mounted.container.querySelector<HTMLElement>('#before')!,
      );
      await screenReader.press('Tab');
      expect.soft(await screenReader.spoken()).toMatch(/Brand/);
      await screenReader.press('ArrowRight');
      expect.soft(await screenReader.spoken()).toMatch(/red/);
    },
    READER,
  );
});
