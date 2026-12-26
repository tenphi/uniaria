/**
 * ColorPicker conformance, from the spec approved by the coordinating session,
 * delegated by @tenphi on 2026-12-24
 * (`packages/core/src/components/color-picker/spec.md`): the color that the
 * pieces inside share, its form and its tokens, in a picker without a popover
 * (phase 71), and its trigger and popover (phase 72), and a
 * text field (phase 73) and swatches (phase 74) inside, and
 * its buttons that clear it and pick from the screen (phase 75), and its
 * number fields (phase 76).
 * What a piece does by itself is in its own suite.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h, nested } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import { onPlatform } from '../calendar/fixtures';
import { AREA_LAYOUT, areaRoot, spotAt } from '../color-area/markup';
import { markAt, SLIDER_LAYOUT, sliderIn } from '../color-slider/markup';
import {
  radioOf,
  SWATCH_LAYOUT,
  SWATCHES,
  swatchesRoot,
} from '../color-swatch-group/markup';
import type { ColorTextSpace } from '../color-slider/types';
import type { ColorPickerProps, ColorPickerState } from './types';

type Picker = Mounted<ColorPickerProps, ColorPickerState>;

const PHASE = { phase: 71 } as const;
/** The trigger and the popover. */
const POPOVER = { phase: 72 } as const;
/** A ColorField inside. */
const FIELD = { phase: 73 } as const;
/** Swatches inside. */
const GROUP = { phase: 74 } as const;
/** The buttons that clear it and pick from the screen. */
const BUTTONS = { phase: 75 } as const;
/** Number fields inside. */
const NUMBER = { phase: 76 } as const;
const READER = { phase: 71, needs: ['screenReader'] } as const;
const POPOVER_READER = { phase: 72, needs: ['screenReader'] } as const;

const EVENTS = ['valueChange', 'valueCommit'];
const PURPLE = '#7a4dbf';

const HUE = sliderIn('hue', { channel: 'hue' });
const SATURATION = sliderIn('saturation', { channel: 'saturation' });
const BRIGHTNESS = sliderIn('brightness', { channel: 'brightness' });

const picker = (...pieces: TemplateNode[]) =>
  h(
    'div',
    { part: 'root' },
    h('span', { part: 'label' }, 'Accent color'),
    ...pieces,
    h('p', { part: 'description' }, 'For buttons and links'),
    h('p', { part: 'error' }, 'Too light'),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
  );
const page = (...pieces: TemplateNode[]) => [
  SLIDER_LAYOUT,
  h('button', { id: 'before' }, 'Before'),
  picker(...(pieces.length > 0 ? pieces : [HUE, SATURATION, BRIGHTNESS])),
];
const popoverPage = (...messages: TemplateNode[]) => [
  SLIDER_LAYOUT,
  h('button', { id: 'before' }, 'Before'),
  h(
    'div',
    { part: 'root' },
    h('span', { part: 'label' }, 'Accent color'),
    h(
      'button',
      { part: 'trigger', type: 'button' },
      h('span', { part: 'value' }),
    ),
    h('div', { part: 'popover', style: 'margin: 0' }, HUE, SATURATION),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
    ...messages,
  ),
  h('button', { id: 'after' }, 'After'),
];
const formPage = (...pieces: TemplateNode[]) => [
  SLIDER_LAYOUT,
  h(
    'form',
    { id: 'form' },
    h(
      'fieldset',
      { id: 'set' },
      picker(...(pieces.length > 0 ? pieces : [HUE, SATURATION])),
    ),
    h('button', { type: 'reset', id: 'reset' }, 'Reset'),
  ),
];

const find = <T extends HTMLElement>(mounted: Picker, selector: string): T => {
  const element = mounted.container.querySelector<T>(selector);
  if (!element) throw new Error(`No ${selector}.`);
  return element;
};
/** The native range of the slider with a class. */
const rangeOf = (mounted: Picker, name: string) =>
  find<HTMLInputElement>(mounted, `.${name} input`);
const numbers = (mounted: Picker, ...names: string[]) =>
  names.map((name) => Number(rangeOf(mounted, name).value));
const detailsOf = (mounted: Picker, name: string) =>
  mounted.events
    .filter((each) => each.name === name)
    .map((each) => each.detail);
const changes = (mounted: Picker) => detailsOf(mounted, 'valueChange');
const commits = (mounted: Picker) => detailsOf(mounted, 'valueCommit');
const variable = (mounted: Picker, name: string) =>
  mounted.part().style.getPropertyValue(name).trim();
const submitted = (mounted: Picker) =>
  Object.fromEntries(new FormData(find<HTMLFormElement>(mounted, '#form')));

export const colorPickerConformance = defineConformance<
  ColorPickerProps,
  ColorPickerState
>('color-picker', ({ scenario, group }) => {
  group('one color for all the pieces', () => {
    scenario(
      'each shows it, and moves it for the others',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        const all = () => numbers(mounted, 'hue', 'saturation', 'brightness');
        expect(all()).toEqual([264, 60, 75]);
        rangeOf(mounted, 'saturation').focus();
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['#bfbfbf']);
        // Gray has no hue, and the slider keeps it.
        expect(all()).toEqual([264, 0, 75]);
        rangeOf(mounted, 'brightness').focus();
        await keyboard.press('Home');
        await keyboard.press('End');
        rangeOf(mounted, 'saturation').focus();
        await keyboard.press('End');
        expect(all()).toEqual([264, 100, 100]);
        expect(commits(mounted)).toEqual(changes(mounted));
      },
      PHASE,
    );

    scenario(
      'an area and a slider move the same color',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: [
            AREA_LAYOUT,
            ...page(HUE, h('div', null, nested('color-area', {}, areaRoot()))),
          ],
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        const root = find(mounted, '[data-uni="color-area"]');
        await pointer.click(spotAt(mounted.container, '0-50'));
        expect(changes(mounted)).toEqual(['#808080']);
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('Home');
        // Gray stays gray, and the area's colors follow the hue.
        expect(changes(mounted)).toEqual(['#808080']);
        expect(root.style.getPropertyValue('--color-hue')).toBe('rgb(255 0 0)');
        await pointer.click(spotAt(mounted.container, '100-100'));
        expect(commits(mounted)).toEqual(['#808080', '#ff0000']);
      },
      PHASE,
    );

    scenario(
      'only the picker reports it, and holds what the pieces share',
      async ({ mount, keyboard }) => {
        const heard: unknown[] = [];
        const mounted = await mount({
          template: page(
            sliderIn('hue', {
              channel: 'red',
              format: 'rgb',
              emptyLabel: 'Not this one',
              onValueChange: (value: unknown) => heard.push(value),
              onValueCommit: (value: unknown) => heard.push(value),
            }),
          ),
          props: { format: 'hsl', emptyLabel: 'Nothing' },
          events: EVENTS,
        });
        expect(find(mounted, '.hue output').textContent).toBe('Nothing');
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['hsl(0 0% 0%)']);
        expect(commits(mounted)).toEqual(['hsl(0 0% 0%)']);
        expect(heard).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'disabled or read-only, all of them are, and one can be alone',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(
            HUE,
            sliderIn('saturation', {
              channel: 'saturation',
              isDisabled: true,
            }),
          ),
          props: { defaultValue: PURPLE },
        });
        const isDisabled = () =>
          ['hue', 'saturation'].map((name) => rangeOf(mounted, name).disabled);
        expect(isDisabled()).toEqual([false, true]);
        await mounted.setProps({ isDisabled: true });
        expect(isDisabled()).toEqual([true, true]);
        await mounted.setProps({ isDisabled: false, isReadOnly: true });
        expect(rangeOf(mounted, 'hue').getAttribute('aria-readonly')).toBe(
          'true',
        );
      },
      PHASE,
    );

    scenario(
      'a piece inside can take no picker',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(
            HUE,
            sliderIn('apart', { channel: 'hue', picker: null }),
          ),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        expect(numbers(mounted, 'hue', 'apart')).toEqual([264, 0]);
        rangeOf(mounted, 'apart').focus();
        await keyboard.press('ArrowRight');
        expect(mounted.eventNames()).toEqual([]);
        expect(numbers(mounted, 'hue')).toEqual([264]);
      },
      PHASE,
    );

    scenario(
      'has alpha for them only with `hasAlpha`',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(sliderIn('alpha', { channel: 'alpha' })),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        expect(rangeOf(mounted, 'alpha').disabled).toBe(true);
        await mounted.setProps({ hasAlpha: true });
        expect(rangeOf(mounted, 'alpha').disabled).toBe(false);
        rangeOf(mounted, 'alpha').focus();
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['#7a4dbf00']);
        expect(variable(mounted, '--color-value')).toBe('rgb(122 77 191 / 0)');
        expect(variable(mounted, '--color-opaque')).toBe('rgb(122 77 191)');
      },
      PHASE,
    );
  });

  group('an owner that answers later', () => {
    scenario(
      'a step on another slider keeps what was asked for before',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '#ff0000' },
          events: EVENTS,
        });
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('End');
        await keyboard.press('PageDown');
        await keyboard.tab();
        await keyboard.press('PageDown');
        await keyboard.press('PageDown');
        // 324 degrees of hue at 80%: the hue isn't taken back.
        expect(changes(mounted).at(-1)).toBe('#ff33ad');
        // 360 degrees are red too, so nothing had to be asked for.
        expect(numbers(mounted, 'hue', 'saturation')).toEqual([360, 100]);
        for (const value of changes(mounted)) {
          await mounted.setProps({ value: value as string });
        }
        expect(numbers(mounted, 'hue', 'saturation')).toEqual([324, 80]);
      },
      PHASE,
    );

    scenario(
      'once focus left the picker, a step counts from the value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(sliderIn('red', { channel: 'red' })),
          props: { value: '#000000' },
          events: EVENTS,
        });
        rangeOf(mounted, 'red').focus();
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowRight');
        find(mounted, '#before').focus();
        rangeOf(mounted, 'red').focus();
        await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['#010000', '#020000', '#010000']);
      },
      PHASE,
    );

    scenario(
      'HSB and HSL share one hue',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(
            sliderIn('hsl', { channel: 'hue', space: 'hsl' }),
            HUE,
            SATURATION,
          ),
          props: { defaultValue: '#808080' },
          events: EVENTS,
        });
        rangeOf(mounted, 'hsl').focus();
        await keyboard.press('PageUp');
        expect(numbers(mounted, 'hsl', 'hue')).toEqual([36, 36]);
        expect(mounted.eventNames()).toEqual([]);
        rangeOf(mounted, 'saturation').focus();
        await keyboard.press('End');
        expect(changes(mounted)).toEqual(['#804d00']);
        expect(numbers(mounted, 'hsl', 'hue')).toEqual([36, 36]);
      },
      PHASE,
    );

    scenario(
      'a press keeps what was asked for before too',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: [
            AREA_LAYOUT,
            ...page(HUE, h('div', null, nested('color-area', {}, areaRoot()))),
          ],
          props: { value: '#ff0000' },
          events: EVENTS,
        });
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('PageUp');
        await pointer.click(spotAt(mounted.container, '50-50'));
        expect(changes(mounted)).toEqual(['#ff9900', '#806640']);
        for (const value of changes(mounted)) {
          await mounted.setProps({ value: value as string });
        }
        expect(numbers(mounted, 'hue')).toEqual([36]);
      },
      PHASE,
    );
  });

  group('the field', () => {
    scenario(
      'is a group with the label’s name, and a description',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { isInvalid: true, isRequired: true },
        });
        const root = mounted.part();
        expect(root.getAttribute('role')).toBe('group');
        expect(root.getAttribute('aria-labelledby')).toBe(
          mounted.part('label').id,
        );
        expect(root.getAttribute('aria-describedby')?.split(' ')).toEqual([
          mounted.part('description').id,
          mounted.part('error').id,
        ]);
        // A group takes neither.
        expect(root.hasAttribute('aria-invalid')).toBe(false);
        expect(root.hasAttribute('aria-required')).toBe(false);
        expect(root.hasAttribute('data-invalid')).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a press on the label goes to the first control',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: page() });
        await pointer.click(mounted.part('label'));
        expect(document.activeElement).toBe(rangeOf(mounted, 'hue'));
      },
      PHASE,
    );
  });

  group('in a form', () => {
    scenario(
      'the ranges inside belong to no form',
      async ({ mount }) => {
        const mounted = await mount({
          template: [
            AREA_LAYOUT,
            ...formPage(
              HUE,
              h('div', null, nested('color-area', {}, areaRoot())),
            ),
          ],
          props: { name: 'accent', defaultValue: PURPLE },
        });
        const ranges = mounted.container.querySelectorAll<HTMLInputElement>(
          'input[type="range"]',
        );
        expect(ranges).toHaveLength(3);
        for (const range of ranges) {
          expect(range.getAttribute('form')).toBe('');
          expect(range.getAttribute('autocomplete')).toBe('off');
          expect(range.name).toBe('');
        }
        expect(submitted(mounted)).toEqual({ accent: PURPLE });
      },
      PHASE,
    );

    scenario(
      'submits its text once, and an empty one without a color',
      async ({ mount, keyboard }) => {
        const inEvent: unknown[] = [];
        const mounted = await mount({
          template: formPage(),
          props: {
            name: 'accent',
            ...({
              onValueChange: () => inEvent.push(submitted(mounted)),
            } as object),
          },
          events: EVENTS,
        });
        expect(submitted(mounted)).toEqual({ accent: '' });
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('Home');
        expect(submitted(mounted)).toEqual({ accent: '#ff0000' });
        // A listener reads it too, as in a native control's `change`.
        expect(inEvent).toEqual([{ accent: '#ff0000' }]);
      },
      PHASE,
    );

    scenario(
      'a reset gives back the default, and commits nothing',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: formPage(),
          props: { name: 'accent', defaultValue: 'rgb(122 77 191)' },
          events: EVENTS,
        });
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('Home');
        mounted.clearEvents();
        await pointer.click(find(mounted, '#reset'));
        await expect
          .poll(() => numbers(mounted, 'hue', 'saturation'))
          .toEqual([264, 60]);
        expect(submitted(mounted)).toEqual({ accent: 'rgb(122 77 191)' });
        expect(changes(mounted)).toEqual(['rgb(122 77 191)']);
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a disabled fieldset disables it',
      async ({ mount }) => {
        const mounted = await mount({
          template: formPage(),
          props: { name: 'accent', defaultValue: PURPLE },
        });
        find<HTMLFieldSetElement>(mounted, '#set').disabled = true;
        await expect.poll(() => mounted.state().isDisabled).toBe(true);
        expect(submitted(mounted)).toEqual({});
      },
      PHASE,
    );
  });

  group('the trigger and its popover', () => {
    const open = async (mounted: Picker) => {
      await expect
        .poll(() => mounted.part('popover').matches(':popover-open'))
        .toBe(true);
    };
    const closed = async (mounted: Picker) => {
      await expect
        .poll(() => mounted.part('popover').matches(':popover-open'))
        .toBe(false);
    };

    scenario(
      'a dialog named by the label, opened by a button that names the color',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: popoverPage(),
          props: { defaultValue: PURPLE },
          events: ['openChange'],
        });
        const trigger = mounted.part('trigger');
        const popover = mounted.part('popover');
        expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(popover.getAttribute('role')).toBe('dialog');
        expect(popover.getAttribute('aria-labelledby')).toBe(
          mounted.part('label').id,
        );
        trigger.focus();
        await keyboard.press('Enter');
        await open(mounted);
        expect(mounted.state()).toMatchObject({ isOpen: true });
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('aria-controls')).toBe(popover.id);
        // The popover itself, as in Popover.
        await expect.poll(() => document.activeElement).toBe(popover);
        await keyboard.press('Escape');
        await closed(mounted);
        expect(document.activeElement).toBe(trigger);
        expect(detailsOf(mounted, 'openChange')).toEqual([true, false]);
      },
      POPOVER,
    );

    scenario(
      'the pieces inside set the color, which the page shows at once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: popoverPage(),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        expect(mounted.part('value').textContent).toBe(PURPLE);
        mounted.part('trigger').focus();
        await keyboard.press('Enter');
        await open(mounted);
        await keyboard.tab();
        expect(document.activeElement).toBe(rangeOf(mounted, 'hue'));
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['#bf4d4d']);
        expect(mounted.part('value').textContent).toBe('#bf4d4d');
        for (const part of ['root', 'popover']) {
          expect(
            mounted.part(part).style.getPropertyValue('--color-value'),
            part,
          ).toBe('rgb(191 77 77)');
        }
        // Escape closes and keeps the color.
        await keyboard.press('Escape');
        await closed(mounted);
        expect(mounted.state().value).toBe('#bf4d4d');
      },
      POPOVER,
    );

    scenario(
      'Escape during a drag puts the color back first, and then closes',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: popoverPage(),
          props: { defaultValue: PURPLE, defaultOpen: true },
        });
        await open(mounted);
        await pointer.down(markAt(mounted.container, 25, '.hue'));
        expect(mounted.state().value).not.toBe(PURPLE);
        await keyboard.press('Escape');
        expect(mounted.state()).toMatchObject({ value: PURPLE, isOpen: true });
        await pointer.up();
        await keyboard.press('Escape');
        await closed(mounted);
      },
      POPOVER,
    );

    scenario(
      'a press outside closes it, and reaches nothing else',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: popoverPage(),
          props: { defaultOpen: true },
        });
        await open(mounted);
        let presses = 0;
        const before = find(mounted, '#before');
        before.addEventListener('click', () => presses++);
        await pointer.click(before);
        await closed(mounted);
        expect(presses).toBe(0);
      },
      POPOVER,
    );

    scenario(
      'read-only it opens to show the color; disabled it closes',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: popoverPage(),
          props: { defaultValue: PURPLE, isReadOnly: true },
          events: EVENTS,
        });
        mounted.part('trigger').focus();
        await keyboard.press('Enter');
        await open(mounted);
        await keyboard.tab();
        await keyboard.press('Home');
        expect(mounted.eventNames()).toEqual([]);
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        await closed(mounted);
        expect(mounted.part('trigger').hasAttribute('disabled')).toBe(true);
      },
      POPOVER,
    );

    scenario(
      'a press on the label goes to the trigger',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: popoverPage() });
        await pointer.click(mounted.part('label'));
        expect(document.activeElement).toBe(mounted.part('trigger'));
        expect(mounted.state().isOpen).toBe(false);
      },
      POPOVER,
    );

    scenario(
      '`open()` and `close()` do it from code',
      async ({ mount }) => {
        const mounted = await mount({ template: popoverPage() });
        await mounted.call('open');
        await open(mounted);
        await mounted.call('close');
        await closed(mounted);
      },
      POPOVER,
    );

    scenario(
      'the trigger is named by what it does and the color',
      async ({ mount }) => {
        const mounted = await mount({
          template: popoverPage(),
          props: { value: PURPLE, hasAlpha: true },
        });
        const name = () => mounted.part('trigger').getAttribute('aria-label');
        expect(name()).toBe('Choose color, dark vibrant purple');
        await mounted.setProps({ value: '#7a4dbf00' });
        expect(name()).toBe('Choose color, transparent');
        await mounted.setProps({ value: null });
        expect(name()).toBe('Choose color');
        expect(mounted.part('value').textContent).toBe('No color');
        await mounted.setProps({
          buttonLabel: 'Farbe wählen',
          emptyLabel: 'Keine Farbe',
        });
        expect(name()).toBe('Farbe wählen');
        expect(mounted.part('value').textContent).toBe('Keine Farbe');
      },
      POPOVER,
    );

    scenario(
      'the trigger is described, and says that a color is required',
      async ({ mount }) => {
        const mounted = await mount({
          template: popoverPage(
            h('p', { part: 'description' }, 'For buttons and links'),
            h('p', { part: 'error' }, 'Choose a color'),
          ),
        });
        const described = () =>
          (mounted.part('trigger').getAttribute('aria-describedby') ?? '')
            .split(' ')
            .map((id) => document.getElementById(id)?.textContent);
        expect(described()).toEqual(['For buttons and links']);
        await mounted.setProps({ isInvalid: true, isRequired: true });
        expect(described()).toEqual([
          'For buttons and links',
          'Choose a color',
          'Required',
        ]);
        await mounted.setProps({ requiredDescription: 'Pflichtfeld' });
        expect(described()[2]).toBe('Pflichtfeld');
        // VoiceOver would say it twice.
        expect(mounted.part().hasAttribute('aria-describedby')).toBe(false);
        // A button takes neither.
        expect(mounted.part('trigger').hasAttribute('aria-invalid')).toBe(
          false,
        );
        expect(mounted.part('trigger').hasAttribute('aria-required')).toBe(
          false,
        );
      },
      POPOVER,
    );

    scenario(
      'a real screen reader reads the trigger, what is inside, and the trigger again',
      async ({ mount, screenReader }) => {
        const mounted = await mount({
          template: popoverPage(
            h('p', { part: 'description' }, 'For buttons and links'),
          ),
          props: { defaultValue: PURPLE },
        });
        await screenReader.startFrom(find(mounted, '#before'));
        await screenReader.press('Tab');
        const spoken = await screenReader.spoken();
        expect.soft(spoken).toMatch(/Choose color, dark vibrant purple/);
        expect.soft(spoken).toMatch(/For buttons and links/);
        await screenReader.press('Enter');
        expect.soft(await screenReader.spoken()).toMatch(/Accent color/);
        await screenReader.press('Tab');
        expect.soft(await screenReader.spoken()).toMatch(/Hue/);
        // NVDA takes the first Escape for itself: it leaves the focus mode that
        // it entered on the slider.
        if (screenReader.name === 'nvda') await screenReader.press('Escape');
        await screenReader.press('Escape');
        await expect.poll(() => mounted.state().isOpen).toBe(false);
        // NVDA reads the page again when the popover closes, as after
        // Popover's; its focus report names the trigger.
        expect
          .soft(await screenReader.readFocus())
          .toMatch(/Choose color, dark vibrant purple/);
      },
      POPOVER_READER,
    );
  });

  group('a text field inside', () => {
    const TEXT = h(
      'div',
      { class: 'text' },
      nested(
        'color-field',
        {},
        h(
          'div',
          { part: 'root' },
          h('label', { part: 'label' }, 'Hex'),
          h('input', { part: 'input' }),
        ),
      ),
    );
    const textOf = (mounted: Picker) =>
      find<HTMLInputElement>(mounted, '.text input');
    const paste = (mounted: Picker, text: string) => {
      const input = textOf(mounted);
      input.focus();
      input.select();
      document.execCommand('insertText', false, text);
    };
    /** Texts the form was submitted with. */
    const submits = (mounted: Picker) => {
      const sent: unknown[] = [];
      find(mounted, '#form').addEventListener('submit', (event) => {
        event.preventDefault();
        sent.push(submitted(mounted));
      });
      return sent;
    };

    scenario(
      'shares the color, and the picker reports it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(HUE, TEXT),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        expect(textOf(mounted).value).toBe(PURPLE);
        expect(textOf(mounted).getAttribute('form')).toBe('');
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('Home');
        expect(textOf(mounted).value).toBe('#bf4d4d');
        paste(mounted, 'rgb(0 255 0)');
        await keyboard.press('Enter');
        expect(numbers(mounted, 'hue')).toEqual([120]);
        expect(commits(mounted)).toEqual(['#bf4d4d', '#00ff00']);
      },
      FIELD,
    );

    scenario(
      'has the picker’s error and says that it is required',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(TEXT),
          props: { isInvalid: true, isRequired: true },
        });
        const input = textOf(mounted);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-required')).toBe('true');
        expect(input.getAttribute('aria-describedby')).toBe(
          mounted.part('error').id,
        );
        await mounted.setProps({ isInvalid: false, isRequired: false });
        expect(input.hasAttribute('aria-invalid')).toBe(false);
        expect(input.hasAttribute('aria-describedby')).toBe(false);
      },
      FIELD,
    );

    scenario(
      'Enter submits the picker’s form, with the color that was typed',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: formPage(TEXT),
          props: { name: 'accent' },
        });
        const sent = submits(mounted);
        paste(mounted, 'f00');
        await keyboard.press('Enter');
        expect(sent).toEqual([{ accent: '#ff0000' }]);
        paste(mounted, 'nothing');
        await keyboard.press('Enter');
        expect(sent).toHaveLength(1);
        paste(mounted, '0f0');
        find<HTMLFormElement>(mounted, '#form').requestSubmit();
        expect(sent.at(-1)).toEqual({ accent: '#00ff00' });
      },
      FIELD,
    );

    scenario(
      'in the popover Enter submits nothing, and Escape puts the text back first',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h(
            'form',
            { id: 'form' },
            h(
              'div',
              { part: 'root' },
              h('button', { part: 'trigger', type: 'button' }),
              h('div', { part: 'popover' }, TEXT),
              h('input', { part: 'hiddenInput', type: 'hidden' }),
            ),
          ),
          props: { name: 'accent', defaultValue: PURPLE, defaultOpen: true },
        });
        const sent = submits(mounted);
        const popover = mounted.part('popover');
        await expect.poll(() => popover.matches(':popover-open')).toBe(true);
        paste(mounted, 'f00');
        await keyboard.press('Enter');
        expect(mounted.state()).toMatchObject({
          value: '#ff0000',
          isOpen: true,
        });
        expect(sent).toEqual([]);
        paste(mounted, '0f0');
        await keyboard.press('Escape');
        expect(textOf(mounted).value).toBe('#ff0000');
        expect(mounted.state().isOpen).toBe(true);
        await keyboard.press('Escape');
        await expect.poll(() => mounted.state().isOpen).toBe(false);
        expect(mounted.state().value).toBe('#ff0000');
      },
      FIELD,
    );

    scenario(
      'closing in any other way takes the text that was typed',
      async ({ mount }) => {
        const mounted = await mount({
          template: h(
            'div',
            { part: 'root' },
            h('button', { part: 'trigger' }),
            h('div', { part: 'popover' }, TEXT),
          ),
          props: { defaultValue: PURPLE, defaultOpen: true },
          events: EVENTS,
        });
        const popover = mounted.part('popover');
        await expect.poll(() => popover.matches(':popover-open')).toBe(true);
        paste(mounted, 'f00');
        await mounted.call('close');
        await expect.poll(() => commits(mounted)).toEqual(['#ff0000']);
      },
      FIELD,
    );

    scenario(
      'shows a format of its own, and the value stays in the picker’s',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(
            h(
              'div',
              { class: 'text' },
              nested(
                'color-field',
                { format: 'rgb' },
                h(
                  'div',
                  { part: 'root' },
                  h('label', { part: 'label' }, 'RGB'),
                  h('input', { part: 'input' }),
                ),
              ),
            ),
          ),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        expect(textOf(mounted).value).toBe('rgb(122 77 191)');
        paste(mounted, '0f0');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual(['#00ff00']);
        expect(textOf(mounted).value).toBe('rgb(0 255 0)');
      },
      FIELD,
    );

    scenario(
      'Enter clicks the submit button, and without one stops at another text field',
      async ({ mount, keyboard }) => {
        /** The submitters of the form with `extra` in it, after Enter. */
        const send = async (...extra: TemplateNode[]) => {
          const mounted = await mount({
            template: h('form', { id: 'form' }, picker(TEXT), ...extra),
            props: { name: 'accent', defaultValue: PURPLE },
          });
          const sent: unknown[] = [];
          find(mounted, '#form').addEventListener('submit', (event) => {
            event.preventDefault();
            sent.push((event as SubmitEvent).submitter?.id);
          });
          paste(mounted, 'f00');
          await keyboard.press('Enter');
          expect(mounted.state().value).toBe('#ff0000');
          return sent;
        };
        const save = { id: 'save', type: 'submit' };
        expect(await send(h('button', save, 'Save'))).toEqual(['save']);
        expect(
          await send(h('button', { ...save, disabled: '' }, 'Save')),
        ).toEqual([]);
        expect(await send(h('input', { 'aria-label': 'Other' }))).toEqual([]);
      },
      FIELD,
    );

    scenario(
      'opening, taking a color and closing render nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: h(
            'div',
            { part: 'root' },
            h('button', { part: 'trigger', type: 'button' }, 'Open'),
            h('div', { part: 'popover' }, TEXT),
          ),
          props: { defaultValue: PURPLE },
        });
        const renders = mounted.renderCount();
        mounted.part('trigger').focus();
        await keyboard.press('Enter');
        await expect
          .poll(() => mounted.part('popover').matches(':popover-open'))
          .toBe(true);
        paste(mounted, 'f00');
        await keyboard.press('Enter');
        await keyboard.press('Escape');
        await expect
          .poll(() => mounted.part('popover').matches(':popover-open'))
          .toBe(false);
        expect(mounted.state().value).toBe('#ff0000');
        expect(mounted.renderCount()).toBe(renders);
      },
      FIELD,
    );
  });

  group('swatches inside', () => {
    const popup = (attrs: Readonly<Record<string, string>> = {}) => [
      SWATCH_LAYOUT,
      h(
        'div',
        { part: 'root' },
        h('button', { part: 'trigger', type: 'button' }, 'Open'),
        h(
          'div',
          { part: 'popover' },
          nested(
            'color-swatch-group',
            { items: SWATCHES },
            swatchesRoot(undefined, attrs),
          ),
        ),
      ),
    ];
    const opened = (mounted: Picker) =>
      expect
        .poll(() => mounted.part('popover').matches(':popover-open'))
        .toBe(true);

    scenario(
      'set the picker’s color, and belong to no form',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: [
            SWATCH_LAYOUT,
            ...page(
              HUE,
              nested('color-swatch-group', { items: SWATCHES }, swatchesRoot()),
            ),
          ],
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        const { container } = mounted;
        const brand = radioOf(container, '#7a4dbf');
        expect(brand.checked).toBe(true);
        expect(brand.getAttribute('form')).toBe('');
        expect(brand.name).not.toBe('');
        await pointer.click(radioOf(container, 'rgb(0 255 0)'));
        expect(commits(mounted)).toEqual(['#00ff00']);
        expect(numbers(mounted, 'hue')).toEqual([120]);
      },
      GROUP,
    );

    scenario(
      '`shouldCloseOnSelect` closes on a press, Space and Enter, also on the chosen one',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: popup(),
          props: { defaultValue: PURPLE, shouldCloseOnSelect: true },
          events: ['openChange'],
        });
        const { container } = mounted;
        const open = async () => {
          await mounted.call('open');
          await opened(mounted);
        };
        const closed = () =>
          expect.poll(() => mounted.state().isOpen).toBe(false);
        await open();
        await pointer.click(radioOf(container, '#ff0000'));
        await closed();
        expect(mounted.state().value).toBe('#ff0000');
        await open();
        radioOf(container, '#ff0000').focus();
        await keyboard.press('ArrowRight');
        // An arrow key only selects.
        expect(mounted.state()).toMatchObject({
          value: '#00ff00',
          isOpen: true,
        });
        await keyboard.press('Space');
        await closed();
        await open();
        radioOf(container, 'rgb(0 255 0)').focus();
        await keyboard.press('Enter');
        await closed();
        expect(mounted.state().value).toBe('#00ff00');
      },
      GROUP,
    );

    scenario(
      'a swatch says why the color changed, and why the popover closed',
      async ({ mount, pointer }) => {
        const said: string[] = [];
        const mounted = await mount({
          template: popup(),
          props: {
            defaultValue: PURPLE,
            shouldCloseOnSelect: true,
            onValueChange: (_, { reason }) =>
              void said.push(`change ${reason}`),
            onValueCommit: (_, { reason }) =>
              void said.push(`commit ${reason}`),
            onOpenChange: (isOpen, { reason }) =>
              void said.push(`${isOpen ? 'open' : 'close'} ${reason}`),
          },
        });
        await mounted.call('open');
        await opened(mounted);
        said.length = 0;
        await pointer.click(radioOf(mounted.container, '#ff0000'));
        await expect.poll(() => mounted.state().isOpen).toBe(false);
        // Which event comes first is left open.
        expect(said.sort()).toEqual([
          'change press',
          'close option',
          'commit press',
        ]);
      },
      GROUP,
    );

    scenario(
      'without it a press leaves the popover open',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: popup(),
          props: { defaultOpen: true },
        });
        await opened(mounted);
        await pointer.click(radioOf(mounted.container, '#ff0000'));
        expect(mounted.state()).toMatchObject({
          value: '#ff0000',
          isOpen: true,
        });
      },
      GROUP,
    );

    scenario(
      'with `data-autofocus` the chosen swatch takes focus, else the first',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: popup({ 'data-autofocus': '' }),
          props: { defaultValue: 'rgb(255 0 0)' },
        });
        const { container } = mounted;
        mounted.part('trigger').focus();
        await keyboard.press('Enter');
        await expect
          .poll(() => document.activeElement)
          .toBe(radioOf(container, '#ff0000'));
        await keyboard.press('Escape');
        await expect
          .poll(() => document.activeElement)
          .toBe(mounted.part('trigger'));
        await mounted.call('clear');
        await keyboard.press('Enter');
        await expect
          .poll(() => document.activeElement)
          .toBe(radioOf(container, '#7a4dbf'));
      },
      GROUP,
    );
  });

  group('the button that clears it', () => {
    const clearIn = (place: 'root' | 'popover') => {
      const button = h('button', { part: 'clear', type: 'button' }, 'x');
      return h(
        'div',
        { part: 'root' },
        h('span', { part: 'label' }, 'Accent color'),
        h('button', { part: 'trigger', type: 'button' }, 'Open'),
        ...(place === 'root' ? [button] : []),
        h('div', { part: 'popover' }, ...(place === 'root' ? [] : [button])),
      );
    };

    scenario(
      'is there while there is a color to take away, and says that it is gone',
      async ({ mount, keyboard, listen }) => {
        const mounted = await mount({
          template: clearIn('root'),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        const clear = mounted.part('clear');
        expect(clear.hidden).toBe(false);
        expect(clear.getAttribute('aria-label')).toBe('Clear');
        const heard = await listen();
        mounted.part('trigger').focus();
        await keyboard.tab();
        expect(document.activeElement).toBe(clear);
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([null]);
        expect(commits(mounted)).toEqual([null]);
        expect(clear.hidden).toBe(true);
        expect(document.activeElement).toBe(mounted.part('trigger'));
        await expect
          .poll(async () => (await heard()).join())
          .toContain('No color');
        await mounted.setProps({ value: PURPLE, isReadOnly: true });
        expect(clear.hidden).toBe(true);
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        expect(clear.hidden).toBe(true);
      },
      BUTTONS,
    );

    scenario(
      'inside the popover it leaves focus there',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: clearIn('popover'),
          props: { defaultValue: PURPLE, defaultOpen: true },
        });
        const popover = mounted.part('popover');
        await expect.poll(() => popover.matches(':popover-open')).toBe(true);
        await pointer.click(mounted.part('clear'));
        expect(mounted.state()).toMatchObject({ value: null, isOpen: true });
        expect(document.activeElement).toBe(popover);
      },
      BUTTONS,
    );

    scenario(
      'inline focus goes to the first control',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(HUE, h('button', { part: 'clear' }, 'x')),
          props: { defaultValue: PURPLE },
        });
        await pointer.click(mounted.part('clear'));
        expect(document.activeElement).toBe(rangeOf(mounted, 'hue'));
      },
      BUTTONS,
    );

    scenario(
      'says so only once an owner took it away, and why it changed',
      async ({ mount, keyboard, listen }) => {
        const said: string[] = [];
        const mounted = await mount({
          template: clearIn('root'),
          props: {
            value: PURPLE,
            emptyLabel: 'Keine Farbe',
            onValueChange: (_, { reason }) => void said.push(reason),
          },
        });
        const heard = await listen();
        mounted.part('clear').focus();
        await keyboard.press('Enter');
        expect(said.splice(0)).toEqual(['clear']);
        // The announcer reads at once: `listen()` waited for it.
        await new Promise((resolve) => setTimeout(resolve, 150));
        expect((await heard()).join()).not.toContain('Keine Farbe');
        await mounted.setProps({ value: null });
        await expect
          .poll(async () => (await heard()).join())
          .toContain('Keine Farbe');
        await mounted.setProps({ value: PURPLE });
        await mounted.call('clear');
        expect(said).toEqual(['action']);
      },
      BUTTONS,
    );
  });

  group('the eye dropper', () => {
    const dropper = () =>
      page(HUE, h('button', { part: 'eyeDropper', type: 'button' }, 'Pick'));
    interface Opened {
      pick(color: string): void;
      cancel(): void;
      readonly signal?: AbortSignal | undefined;
    }
    /** A browser with an eye dropper of the scenario's, or with none. */
    const withDropper = async (
      hasOne: boolean,
      run: (opened: Opened[]) => Promise<void>,
    ) => {
      const opened: Opened[] = [];
      const before = Object.getOwnPropertyDescriptor(window, 'EyeDropper');
      class EyeDropper {
        open({ signal }: { signal?: AbortSignal } = {}) {
          return new Promise((resolve, reject) => {
            const cancel = () =>
              reject(new DOMException('Cancelled', 'AbortError'));
            signal?.addEventListener('abort', cancel);
            opened.push({
              pick: (sRGBHex) => resolve({ sRGBHex }),
              cancel,
              signal,
            });
          });
        }
      }
      if (hasOne) {
        Object.defineProperty(window, 'EyeDropper', {
          configurable: true,
          value: EyeDropper,
        });
      } else {
        // Gone, not `undefined`: `'EyeDropper' in window` asks for it too.
        Reflect.deleteProperty(window, 'EyeDropper');
      }
      try {
        await run(opened);
      } finally {
        if (before) Object.defineProperty(window, 'EyeDropper', before);
        else delete (window as { EyeDropper?: unknown }).EyeDropper;
      }
    };

    scenario(
      'is hidden where the browser has none',
      async ({ mount }) => {
        await withDropper(false, async () => {
          const mounted = await mount({ template: dropper() });
          expect(mounted.part('eyeDropper').hidden).toBe(true);
          expect(mounted.state().hasEyeDropper).toBe(false);
        });
      },
      BUTTONS,
    );

    scenario(
      'takes the whole color, opaque, and Escape changes nothing',
      async ({ mount, pointer }) => {
        const reasons: string[] = [];
        await withDropper(true, async (opened) => {
          const mounted = await mount({
            template: dropper(),
            props: {
              defaultValue: '#7a4dbf80',
              hasAlpha: true,
              onValueChange: (_, { reason }) => void reasons.push(reason),
            },
            events: EVENTS,
          });
          const button = mounted.part('eyeDropper');
          expect(button.hidden).toBe(false);
          expect(button.getAttribute('aria-label')).toBe(
            'Pick a color from the screen',
          );
          expect(mounted.state().hasEyeDropper).toBe(true);
          await pointer.click(button);
          expect(opened).toHaveLength(1);
          opened[0]!.cancel();
          await new Promise((resolve) => setTimeout(resolve));
          expect(mounted.eventNames()).toEqual([]);
          await pointer.click(button);
          opened[1]!.pick('#ff0000');
          await expect.poll(() => commits(mounted)).toEqual(['#ff0000']);
          expect(changes(mounted)).toEqual(['#ff0000']);
          expect(reasons).toEqual(['option']);
        });
      },
      BUTTONS,
    );

    scenario(
      '`pickFromScreen()` does it from code, and a picker that gets disabled or read-only ends it',
      async ({ mount }) => {
        await withDropper(true, async (opened) => {
          const mounted = await mount({ template: dropper() });
          const picked = mounted.call('pickFromScreen');
          await expect.poll(() => opened.length).toBe(1);
          opened[0]!.pick('#00ff00');
          expect(await picked).toBe(true);
          expect(mounted.state().value).toBe('#00ff00');
          const ended = mounted.call('pickFromScreen');
          await expect.poll(() => opened.length).toBe(2);
          await mounted.setProps({ isDisabled: true });
          expect(opened[1]!.signal?.aborted).toBe(true);
          expect(await ended).toBe(false);
          await mounted.setProps({ isDisabled: false });
          const locked = mounted.call('pickFromScreen');
          await expect.poll(() => opened.length).toBe(3);
          await mounted.setProps({ isReadOnly: true });
          expect(opened[2]!.signal?.aborted).toBe(true);
          expect(await locked).toBe(false);
          expect(mounted.state().value).toBe('#00ff00');
        });
      },
      BUTTONS,
    );

    scenario(
      'takes no color for a read-only picker',
      async ({ mount, pointer }) => {
        await withDropper(true, async (opened) => {
          const mounted = await mount({
            template: dropper(),
            props: { defaultValue: PURPLE, isReadOnly: true },
            events: EVENTS,
          });
          await pointer.click(mounted.part('eyeDropper'));
          expect(await mounted.call('pickFromScreen')).toBe(false);
          expect(opened).toHaveLength(0);
          expect(mounted.eventNames()).toEqual([]);
          expect(mounted.state().value).toBe(PURPLE);
        });
      },
      BUTTONS,
    );
  });

  group('a number field inside', () => {
    const numberField = (channel: string) =>
      h(
        'div',
        { class: channel },
        nested(
          'color-channel-field',
          { channel },
          h('div', { part: 'root' }, h('input', { part: 'input' })),
        ),
      );
    const textOf = (mounted: Picker, channel: string) =>
      find<HTMLInputElement>(mounted, `.${channel} input`);

    scenario(
      'shares the color, has the picker’s error, and submits its form on Enter',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: formPage(numberField('red'), numberField('green')),
          props: { name: 'accent', defaultValue: PURPLE, isInvalid: true },
          events: EVENTS,
        });
        const sent: unknown[] = [];
        find(mounted, '#form').addEventListener('submit', (event) => {
          event.preventDefault();
          sent.push(submitted(mounted));
        });
        const red = textOf(mounted, 'red');
        expect(red.value).toBe('122');
        expect(red.getAttribute('form')).toBe('');
        expect(red.getAttribute('aria-invalid')).toBe('true');
        red.focus();
        red.select();
        document.execCommand('insertText', false, '255');
        await keyboard.press('Enter');
        expect(commits(mounted)).toEqual(['#ff4dbf']);
        expect(sent).toEqual([{ accent: '#ff4dbf' }]);
        expect(textOf(mounted, 'green').value).toBe('77');
      },
      NUMBER,
    );
  });

  group('for a phone and for an agent', () => {
    scenario(
      'on iOS, which reads no groups, the label names the trigger too',
      async ({ mount }) => {
        await onPlatform('iPhone', async () => {
          const mounted = await mount({ template: popoverPage() });
          const trigger = mounted.part('trigger');
          await expect
            .poll(() => trigger.getAttribute('aria-labelledby'))
            .toBe(`${trigger.id} ${mounted.part('label').id}`);
        });
        // Elsewhere the group says it already.
        await onPlatform('Win32', async () => {
          const mounted = await mount({ template: popoverPage() });
          expect(mounted.part('trigger').hasAttribute('aria-labelledby')).toBe(
            false,
          );
        });
      },
      POPOVER,
    );

    scenario(
      'agents get one color picker, and none of its pieces',
      async ({ mount }) => {
        const reasons: string[] = [];
        const mounted = await mount({
          template: popoverPage(),
          props: {
            defaultValue: PURPLE,
            onValueChange: (_, { reason }) => void reasons.push(reason),
          },
          events: EVENTS,
        });
        const listed = () =>
          createAgent()
            .snapshot()
            .filter(({ component }) => component.startsWith('color-'));
        expect(listed()).toHaveLength(1);
        expect(listed()[0]).toMatchObject({
          component: 'color-picker',
          label: 'Accent color',
          value: PURPLE,
          open: false,
          actions: expect.arrayContaining(['setValue', 'clear', 'setOpen']),
        });
        const act = async (action: string, ...args: unknown[]) =>
          (
            await createAgent().act({
              steps: [
                {
                  ref: 'Accent color',
                  action,
                  ...(args.length ? { args } : {}),
                },
              ],
            })
          ).ok;
        expect(await act('setValue', 'rgb(255 0 0)')).toBe(true);
        expect(await act('setValue', 'red')).toBe(false);
        expect(await act('setOpen', true)).toBe(true);
        expect(mounted.state().isOpen).toBe(true);
        // Its pieces show now, and still only the picker is there.
        expect(listed()).toHaveLength(1);
        expect(await act('clear')).toBe(true);
        expect(changes(mounted)).toEqual(['#ff0000', null]);
        expect(reasons).toEqual(['action', 'clear']);
      },
      POPOVER,
    );
  });

  scenario(
    'has the color in CSS variables, and none without a color',
    async ({ mount }) => {
      const mounted = await mount({ template: page() });
      expect(mounted.state()).toMatchObject({ value: null, isEmpty: true });
      expect(variable(mounted, '--color-value')).toBe('');
      expect(mounted.part().hasAttribute('data-empty')).toBe(true);
      await mounted.setProps({ value: 'hsl(120 100% 50%)' });
      expect(mounted.state().isEmpty).toBe(false);
      expect(variable(mounted, '--color-value')).toBe('rgb(0 255 0)');
      expect(variable(mounted, '--color-opaque')).toBe('rgb(0 255 0)');
      expect(mounted.part().hasAttribute('data-empty')).toBe(false);
    },
    PHASE,
  );

  scenario(
    '`clear()` takes the color away',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE },
        events: EVENTS,
      });
      await mounted.call('clear');
      expect(mounted.eventNames()).toEqual(EVENTS);
      expect(mounted.state()).toMatchObject({ value: null, isEmpty: true });
      expect(numbers(mounted, 'hue', 'saturation')).toEqual([0, 100]);
    },
    PHASE,
  );

  scenario(
    'a real screen reader reads the label with the first piece',
    async ({ mount, screenReader }) => {
      const mounted = await mount({
        template: [
          SLIDER_LAYOUT,
          h('input', { id: 'before', 'aria-label': 'Before' }),
          picker(HUE),
        ],
        props: { defaultValue: PURPLE },
      });
      await screenReader.startFrom(
        mounted.container.querySelector<HTMLElement>('#before')!,
      );
      await screenReader.press('Tab');
      expect.soft(await screenReader.spoken()).toMatch(/Accent color/);
      await screenReader.press('ArrowRight');
      expect.soft(await screenReader.spoken()).toMatch(/265.*purple/);
    },
    READER,
  );

  scenario(
    'renders nothing as a slider inside is dragged',
    async ({ mount, pointer }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE },
      });
      const renders = mounted.renderCount();
      await pointer.down(markAt(mounted.container, 25, '.hue'));
      await pointer.move(markAt(mounted.container, 75, '.hue'));
      await pointer.up();
      expect(numbers(mounted, 'hue', 'saturation')).toEqual([270, 60]);
      expect(mounted.renderCount()).toBe(renders);
    },
    PHASE,
  );

  group('a piece of every kind', () => {
    const AREA = h('div', null, nested('color-area', {}, areaRoot()));
    const textField = (props: Record<string, unknown> = {}) =>
      h(
        'div',
        { class: 'text' },
        nested(
          'color-field',
          props,
          h('div', { part: 'root' }, h('input', { part: 'input' })),
        ),
      );
    const numberField = (channel: string) =>
      h(
        'div',
        { class: channel },
        nested(
          'color-channel-field',
          { channel },
          h('div', { part: 'root' }, h('input', { part: 'input' })),
        ),
      );
    const swatches = nested(
      'color-swatch-group',
      { items: SWATCHES },
      swatchesRoot(),
    );
    const LAYOUTS = [AREA_LAYOUT, SWATCH_LAYOUT];
    const PIECES = [HUE, AREA, textField(), numberField('red'), swatches];
    const area = (mounted: Picker) =>
      find<HTMLInputElement>(
        mounted,
        '[data-uni="color-area"] [data-element="XInput"]',
      );
    /** Types over what is there. */
    const paste = (input: HTMLInputElement, text: string) => {
      input.focus();
      input.select();
      document.execCommand('insertText', false, text);
    };

    scenario(
      'a piece of any kind is disabled and read-only with it',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: [...LAYOUTS, ...page(...PIECES)],
          props: { defaultValue: PURPLE, isReadOnly: true },
          events: EVENTS,
        });
        const { container } = mounted;
        const text = find<HTMLInputElement>(mounted, '.text input');
        const red = find<HTMLInputElement>(mounted, '.red input');
        const inputs = [
          rangeOf(mounted, 'hue'),
          area(mounted),
          text,
          red,
          radioOf(container, '#7a4dbf'),
        ];
        const press = async () => {
          await pointer.click(markAt(container, 50, '.hue'));
          await pointer.click(spotAt(container, '50-50'));
          await pointer.click(radioOf(container, '#ff0000'));
        };
        for (const input of inputs) {
          input.focus();
          for (const key of ['ArrowRight', 'ArrowUp', 'Enter']) {
            await keyboard.press(key);
          }
        }
        await press();
        expect([text.readOnly, red.readOnly]).toEqual([true, true]);
        expect(mounted.eventNames()).toEqual([]);
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        expect(inputs.map(({ disabled }) => disabled)).toEqual(
          inputs.map(() => true),
        );
        // The track and the area are no native controls.
        await press();
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state().value).toBe(PURPLE);
      },
      NUMBER,
    );

    scenario(
      'agents get the picker, and no piece of any kind',
      async ({ mount }) => {
        await mount({
          template: [...LAYOUTS, ...page(...PIECES)],
          props: { defaultValue: PURPLE },
        });
        expect(
          createAgent()
            .snapshot()
            .map(({ component }) => component)
            .filter((name) => name.startsWith('color-')),
        ).toEqual(['color-picker']);
      },
      NUMBER,
    );

    scenario(
      'one piece alone can be read-only',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(
            HUE,
            sliderIn('saturation', { channel: 'saturation', isReadOnly: true }),
          ),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        rangeOf(mounted, 'saturation').focus();
        await keyboard.press('Home');
        expect(mounted.eventNames()).toEqual([]);
        expect(
          ['hue', 'saturation'].map((name) =>
            rangeOf(mounted, name).getAttribute('aria-readonly'),
          ),
        ).toEqual([null, 'true']);
      },
      PHASE,
    );

    scenario(
      'read-only it submits and keeps its color, disabled it submits nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: formPage(),
          props: { name: 'accent', defaultValue: PURPLE, isReadOnly: true },
          events: EVENTS,
        });
        await mounted.call('clear');
        expect(mounted.eventNames()).toEqual([]);
        expect(submitted(mounted)).toEqual({ accent: PURPLE });
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        expect(submitted(mounted)).toEqual({});
      },
      PHASE,
    );

    scenario(
      'without `hasAlpha` an alpha doesn’t show, and with it another channel keeps it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: popoverPage(),
          props: { defaultValue: '#7a4dbf00', defaultOpen: true },
          events: EVENTS,
        });
        const shown = () => [
          mounted.part('trigger').getAttribute('aria-label'),
          mounted.part('value').textContent,
          variable(mounted, '--color-value'),
        ];
        expect(shown()).toEqual([
          'Choose color, dark vibrant purple',
          PURPLE,
          'rgb(122 77 191)',
        ]);
        await mounted.setProps({ hasAlpha: true });
        expect(shown()).toEqual([
          'Choose color, transparent',
          '#7a4dbf00',
          'rgb(122 77 191 / 0)',
        ]);
        await expect
          .poll(() => mounted.part('popover').matches(':popover-open'))
          .toBe(true);
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['#bf4d4d00']);
        await mounted.setProps({ hasAlpha: false });
        // It stays as it was written until a person changes it.
        expect(mounted.state().value).toBe('#bf4d4d00');
        await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['#bf4d4d00', '#bf4f4d']);
      },
      POPOVER,
    );

    scenario(
      'with `hasAlpha` every piece shows the alpha, and none drops it',
      async ({ mount, pointer, keyboard }) => {
        const keys = ['#7a4dbf', '#7a4dbf33'];
        const mounted = await mount({
          template: [
            ...LAYOUTS,
            ...page(
              AREA,
              textField(),
              numberField('red'),
              nested(
                'color-swatch-group',
                { items: keys.map((key) => ({ key })) },
                swatchesRoot(keys),
              ),
            ),
          ],
          props: { defaultValue: '#7a4dbf33', hasAlpha: true },
          events: EVENTS,
        });
        const { container } = mounted;
        // 0x33 of 255 is exactly 0.2.
        const faint = radioOf(container, '#7a4dbf33');
        expect([faint.checked, faint.value]).toEqual([true, '#7a4dbf33']);
        expect(
          faint.parentElement!.style.getPropertyValue('--swatch-color').trim(),
        ).toBe('rgb(122 77 191 / 0.2)');
        expect(find<HTMLInputElement>(mounted, '.text input').value).toBe(
          '#7a4dbf33',
        );
        area(mounted).focus();
        await keyboard.press('ArrowRight');
        await pointer.click(spotAt(container, '50-50'));
        paste(find(mounted, '.red input'), '200');
        await keyboard.press('Enter');
        const withAlpha = expect.stringMatching(/^#\w{6}33$/);
        expect(changes(mounted)).toEqual([withAlpha, withAlpha, withAlpha]);
      },
      NUMBER,
    );

    scenario(
      'a cancelled change moves nothing, in no piece',
      async ({ mount, pointer, keyboard }) => {
        const asked: unknown[] = [];
        const mounted = await mount({
          template: [...LAYOUTS, ...page(...PIECES)],
          props: {
            defaultValue: PURPLE,
            onValueChange(value, change) {
              asked.push(value);
              change.cancel();
            },
          },
          events: ['valueCommit'],
        });
        const { container } = mounted;
        const text = find<HTMLInputElement>(mounted, '.text input');
        const red = find<HTMLInputElement>(mounted, '.red input');
        const shown = () => [
          rangeOf(mounted, 'hue').value,
          area(mounted).value,
          text.value,
          red.value,
          radioOf(container, '#7a4dbf').checked,
          mounted.state().value,
        ];
        const before = shown();
        rangeOf(mounted, 'hue').focus();
        await keyboard.press('Home');
        await expect.poll(shown).toEqual(before);
        await pointer.click(spotAt(container, '50-50'));
        await expect.poll(shown).toEqual(before);
        paste(text, '#123456');
        await keyboard.press('Enter');
        await expect.poll(shown).toEqual(before);
        paste(red, '200');
        await keyboard.press('Enter');
        await expect.poll(shown).toEqual(before);
        await pointer.click(radioOf(container, '#ff0000'));
        await expect.poll(shown).toEqual(before);
        await mounted.call('clear');
        expect(shown()).toEqual(before);
        // Each counts from the color that is there.
        expect(asked).toEqual([
          '#bf4d4d',
          expect.any(String),
          '#123456',
          '#c84dbf',
          '#ff0000',
          null,
        ]);
        expect(mounted.eventNames()).toEqual([]);
      },
      NUMBER,
    );

    scenario(
      'its language and its words are those of the pieces',
      async ({ mount }) => {
        const locales = new Set<unknown>();
        const mounted = await mount({
          template: [AREA_LAYOUT, ...page(HUE, AREA)],
          props: {
            defaultValue: PURPLE,
            locale: 'de',
            channelLabels: { hue: 'Farbton', saturation: 'Sättigung' },
            getColorName: (_color, details) => {
              locales.add((details as { locale: string }).locale);
              return 'lila';
            },
          },
        });
        const textOf = (input: HTMLInputElement) =>
          input.getAttribute('aria-valuetext');
        const hue = rangeOf(mounted, 'hue');
        expect(hue.getAttribute('aria-label')).toBe('Farbton');
        expect(textOf(hue)).toMatch(/, lila$/);
        // German puts a space before the sign.
        expect(textOf(area(mounted))).toMatch(/^Sättigung 60\s%, .*, lila$/);
        expect([...locales]).toEqual(['de']);
        await mounted.setProps({ value: null, emptyLabel: 'Keine Farbe' });
        expect(textOf(hue)).toBe('Keine Farbe');
        expect(textOf(area(mounted))).toBe('Keine Farbe');
        await mounted.setProps({
          value: PURPLE,
          channelLabels: { hue: 'Ton' },
        });
        expect(hue.getAttribute('aria-label')).toBe('Ton');
        expect(textOf(area(mounted))).toMatch(/^Saturation .*, lila$/);
      },
      PHASE,
    );

    scenario(
      'they are those of a number field and of swatches too',
      async ({ mount }) => {
        const mounted = await mount({
          template: [SWATCH_LAYOUT, ...page(numberField('red'), swatches)],
          props: {
            defaultValue: PURPLE,
            locale: 'de',
            channelLabels: { red: 'Rot' },
            getColorName: (_color, details) =>
              `lila (${(details as { locale: string }).locale})`,
          },
        });
        const nameOf = (input: HTMLInputElement) =>
          input.getAttribute('aria-label');
        expect(nameOf(rangeOf(mounted, 'red'))).toBe('Rot');
        expect(nameOf(radioOf(mounted.container, '#ff0000'))).toBe('lila (de)');
      },
      NUMBER,
    );

    scenario(
      'its buttons have the names you give them',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(
            HUE,
            h('button', { part: 'clear', type: 'button' }, 'x'),
            h('button', { part: 'eyeDropper', type: 'button' }, 'o'),
          ),
          props: {
            defaultValue: PURPLE,
            clearLabel: 'Leeren',
            eyeDropperLabel: 'Pipette',
          },
        });
        const names = () =>
          ['clear', 'eyeDropper'].map((part) =>
            mounted.part(part).getAttribute('aria-label'),
          );
        expect(names()).toEqual(['Leeren', 'Pipette']);
      },
      BUTTONS,
    );

    scenario(
      'a number field has the picker’s error and says that it is required',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(numberField('red')),
          props: { isInvalid: true, isRequired: true },
        });
        const red = find<HTMLInputElement>(mounted, '.red input');
        expect(red.getAttribute('aria-invalid')).toBe('true');
        expect(red.getAttribute('aria-required')).toBe('true');
        expect(red.getAttribute('aria-describedby')).toBe(
          mounted.part('error').id,
        );
        await mounted.setProps({
          isInvalid: false,
          isRequired: false,
          value: '#ff0000',
          locale: 'ar-EG',
        });
        expect(red.hasAttribute('aria-required')).toBe(false);
        expect(red.hasAttribute('aria-describedby')).toBe(false);
        // The number is in the picker's language.
        expect(red.value).toBe('٢٥٥');
      },
      NUMBER,
    );

    scenario(
      'a submit by code takes the number that is typed, and no piece belongs to the form',
      async ({ mount }) => {
        const mounted = await mount({
          template: [...LAYOUTS, ...formPage(...PIECES)],
          props: { name: 'accent', defaultValue: PURPLE },
        });
        const form = find<HTMLFormElement>(mounted, '#form');
        const own = form.querySelectorAll('input:not([type="hidden"])');
        // A hue, two axes, a text, a number and three swatches.
        expect(own).toHaveLength(8);
        for (const input of own) {
          expect(input.getAttribute('form')).toBe('');
          expect(input.getAttribute('autocomplete')).toBe('off');
        }
        const sent: unknown[] = [];
        form.addEventListener('submit', (event) => {
          event.preventDefault();
          sent.push(submitted(mounted));
        });
        paste(find(mounted, '.red input'), '255');
        form.requestSubmit();
        expect(sent).toEqual([{ accent: '#ff4dbf' }]);
      },
      NUMBER,
    );

    scenario(
      'a piece shows the color as it is, not as its text has it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(
            SATURATION,
            sliderIn('hsl', { channel: 'saturation', space: 'hsl' }),
            sliderIn('red', { channel: 'red' }),
          ),
          props: { defaultValue: '#0d0c0d' },
          events: EVENTS,
        });
        rangeOf(mounted, 'saturation').focus();
        for (let step = 0; step < 4; step++) await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['#0d0b0d']);
        // 12% there is 6% here. The text alone would say 8%.
        expect(numbers(mounted, 'saturation', 'hsl')).toEqual([12, 6]);
        await mounted.setProps({ value: '#00ff00' });
        const track = find(mounted, '.red [data-element="Track"]');
        expect(track.style.getPropertyValue('--color-stops').trim()).toMatch(
          /^rgb\(0 255 0\), .*rgb\(255 255 0\)$/,
        );
      },
      PHASE,
    );

    scenario(
      'a gray that is typed or chosen keeps the hue',
      async ({ mount, keyboard, pointer }) => {
        const mounted = await mount({
          template: [
            SWATCH_LAYOUT,
            ...page(
              HUE,
              textField(),
              nested(
                'color-swatch-group',
                { items: [{ key: '#808080' }] },
                swatchesRoot(['#808080']),
              ),
            ),
          ],
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        paste(find(mounted, '.text input'), '#404040');
        await keyboard.press('Enter');
        expect(numbers(mounted, 'hue')).toEqual([264]);
        await pointer.click(radioOf(mounted.container, '#808080'));
        expect(numbers(mounted, 'hue')).toEqual([264]);
        expect(commits(mounted)).toEqual(['#404040', '#808080']);
      },
      GROUP,
    );

    scenario(
      'a text field with another `format` reads the picker’s own space too',
      async ({ mount, keyboard }) => {
        const gray: ColorTextSpace = {
          name: 'gray',
          channels: [{ key: 'tone', label: 'Tone', min: 0, max: 100, step: 1 }],
          toRgb: ([tone = 0]) => [tone / 100, tone / 100, tone / 100],
          fromRgb: ([red]) => [red * 100],
          parse(text) {
            const found = /^gray\((\d+)\)$/.exec(text);
            return found && { channels: [Number(found[1])], alpha: 1 };
          },
          format: ([tone = 0]) => `gray(${Math.round(tone)})`,
        };
        const mounted = await mount({
          template: page(textField({ format: 'hex' })),
          props: { defaultValue: 'gray(40)', format: gray },
          events: EVENTS,
        });
        const text = find<HTMLInputElement>(mounted, '.text input');
        expect(text.value).toBe('#666666');
        paste(text, 'gray(20)');
        await keyboard.press('Enter');
        expect(commits(mounted)).toEqual(['gray(20)']);
        expect(text.value).toBe('#333333');
        paste(text, '#ffffff');
        await keyboard.press('Enter');
        expect(commits(mounted)).toEqual(['gray(20)', 'gray(100)']);
      },
      FIELD,
    );

    scenario(
      'no color is marked on every part',
      async ({ mount }) => {
        const mounted = await mount({ template: popoverPage() });
        const parts = ['root', 'label', 'trigger', 'value', 'popover'];
        const marked = () =>
          parts.filter((part) => mounted.part(part).hasAttribute('data-empty'));
        expect(marked()).toEqual(parts);
        await mounted.setProps({ value: PURPLE });
        expect(marked()).toEqual([]);
      },
      POPOVER,
    );
  });
});
