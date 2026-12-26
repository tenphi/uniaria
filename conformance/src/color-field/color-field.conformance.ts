/**
 * ColorField conformance, from the spec approved by the coordinating session,
 * delegated by @tenphi on 2026-12-24
 * (`packages/core/src/components/color-picker/spec.md`): a color typed as text,
 * in a field of its own. Editing a text is TextField's suite, and a field
 * inside a picker is ColorPicker's.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import type { ColorFieldProps, ColorFieldState } from './types';

type Field = Mounted<ColorFieldProps, ColorFieldState>;

const PHASE = { phase: 73 } as const;
const READER = { phase: 73, needs: ['screenReader'] } as const;

const EVENTS = ['valueChange', 'valueCommit'];
const PURPLE = '#7a4dbf';

const field = () =>
  h(
    'div',
    { part: 'root' },
    h('label', { part: 'label' }, 'Accent color'),
    h('div', { part: 'wrapper' }, h('input', { part: 'input' })),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
    h('p', { part: 'description' }, 'For buttons and links'),
    h('p', { part: 'error' }, 'Too light'),
  );
const page = () => [
  field(),
  h('input', { id: 'after', 'aria-label': 'After' }),
];
const inputOf = (mounted: Field) => mounted.part('input') as HTMLInputElement;
const detailsOf = (mounted: Field, name: string) =>
  mounted.events
    .filter((each) => each.name === name)
    .map((each) => each.detail);
const changes = (mounted: Field) => detailsOf(mounted, 'valueChange');
const commits = (mounted: Field) => detailsOf(mounted, 'valueCommit');
const find = <T extends HTMLElement>(mounted: Field, selector: string): T => {
  const element = mounted.container.querySelector<T>(selector);
  if (!element) throw new Error(`No ${selector}.`);
  return element;
};
/** Puts a text in place of the one there, as a paste over all of it does. */
const paste = (mounted: Field, text: string) => {
  const input = inputOf(mounted);
  input.focus();
  input.select();
  document.execCommand('insertText', false, text);
  if (text === '') document.execCommand('delete');
};

export const colorFieldConformance = defineConformance<
  ColorFieldProps,
  ColorFieldState
>('color-field', ({ scenario, group }) => {
  scenario(
    'is a labelled text input that shows the color in `format`',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: 'rgb(122 77 191)', isInvalid: true },
        events: EVENTS,
      });
      const input = inputOf(mounted);
      expect(input.value).toBe(PURPLE);
      expect(input.dir).toBe('ltr');
      expect(input.getAttribute('spellcheck')).toBe('false');
      expect(input.labels?.[0]).toBe(mounted.part('label'));
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(input.getAttribute('aria-describedby')?.split(' ')).toEqual([
        mounted.part('description').id,
        mounted.part('error').id,
      ]);
      expect(mounted.state()).toMatchObject({
        value: 'rgb(122 77 191)',
        text: PURPLE,
        hasPicker: false,
      });
      expect(mounted.eventNames()).toEqual([]);
      await mounted.setProps({ format: 'rgb' });
      expect(input.value).toBe('rgb(122 77 191)');
    },
    PHASE,
  );

  group('taking what is typed', () => {
    scenario(
      'happens on Enter, not while a person types',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: page(), events: EVENTS });
        inputOf(mounted).focus();
        for (const key of ['#', '7', 'a', '4', 'd', 'b', 'f']) {
          await keyboard.press(key);
        }
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state()).toMatchObject({ value: null, text: '#7a4dbf' });
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([PURPLE]);
        expect(commits(mounted)).toEqual([PURPLE]);
        await keyboard.press('Enter');
        expect(commits(mounted)).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'happens when focus leaves, and once',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: page(), events: EVENTS });
        paste(mounted, 'f00');
        await keyboard.tab();
        expect(changes(mounted)).toEqual(['#ff0000']);
        expect(commits(mounted)).toEqual(['#ff0000']);
        expect(inputOf(mounted).value).toBe('#ff0000');
      },
      PHASE,
    );

    scenario(
      'reads every notation, and writes `format`',
      async ({ mount, keyboard }) => {
        const mounted = await mount({ template: page(), events: EVENTS });
        for (const [text, color] of [
          [' #0F0 ', '#00ff00'],
          ['7a4dbf', PURPLE],
          ['rgb(255, 0, 0)', '#ff0000'],
          ['RGBA(0 0 255 / 50%)', '#0000ff'],
          ['hsl(120deg 100% 50%)', '#00ff00'],
          ['oklch(1 0 0)', '#ffffff'],
          ['color(srgb 1 0 1)', '#ff00ff'],
          ['#f00f', '#ff0000'],
          ['#00ff0080', '#00ff00'],
          ['hsla(240, 100%, 50%, 0.5)', '#0000ff'],
          ['rgb(100% none 0%)', '#ff0000'],
          ['hsl(0.5turn 100% 50%)', '#00ffff'],
          ['color(display-p3 0.4532 0.3098 0.7241)', PURPLE],
        ] as const) {
          paste(mounted, text);
          await keyboard.press('Enter');
          expect(mounted.state().value, text).toBe(color);
          expect(inputOf(mounted).value, text).toBe(color);
        }
        mounted.clearEvents();
        for (const text of [
          'red',
          'var(--x)',
          'rgb(calc(1) 0 0)',
          'color-mix(in srgb, #f00, #00f)',
          'rgb(from #f00 r g b)',
          'hwb(0 0% 0%)',
          'lab(50% 0 0)',
          'lch(50% 0 0)',
          '#12345',
        ]) {
          paste(mounted, text);
          await keyboard.press('Enter');
          expect(inputOf(mounted).value, text).toBe(PURPLE);
        }
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a text that is no color goes back, and an empty one is no color',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        paste(mounted, 'purple');
        await keyboard.tab();
        expect(inputOf(mounted).value).toBe(PURPLE);
        expect(mounted.eventNames()).toEqual([]);
        paste(mounted, '');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([null]);
        expect(commits(mounted)).toEqual([null]);
        expect(mounted.part('root').hasAttribute('data-empty')).toBe(true);
      },
      PHASE,
    );

    scenario(
      'a text nobody changed is never read',
      async ({ mount, keyboard }) => {
        const given = 'rgb(122.4 77 191)';
        const mounted = await mount({
          template: page(),
          props: { defaultValue: given, format: 'hex' },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        input.focus();
        await keyboard.press('Enter');
        await keyboard.press('End');
        await keyboard.press('a');
        await keyboard.press('Backspace');
        await keyboard.tab();
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state().value).toBe(given);
      },
      PHASE,
    );

    scenario(
      'Escape puts the color’s text back, and is used up only then',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        const used: boolean[] = [];
        const onKey = (event: KeyboardEvent) =>
          used.push(event.defaultPrevented);
        document.addEventListener('keydown', onKey);
        try {
          paste(mounted, '#ff0000');
          used.length = 0;
          await keyboard.press('Escape');
          expect(inputOf(mounted).value).toBe(PURPLE);
          await keyboard.press('Escape');
          expect(used).toEqual([true, false]);
          await keyboard.tab();
          expect(mounted.eventNames()).toEqual([]);
        } finally {
          document.removeEventListener('keydown', onKey);
        }
      },
      PHASE,
    );

    scenario(
      'a controlled color changes only when its owner changes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: PURPLE },
          events: EVENTS,
        });
        paste(mounted, '#ff0000');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual(['#ff0000']);
        expect(commits(mounted)).toEqual([]);
        expect(inputOf(mounted).value).toBe(PURPLE);
        await mounted.setProps({ value: '#ff0000' });
        expect(inputOf(mounted).value).toBe('#ff0000');
        expect(commits(mounted)).toEqual(['#ff0000']);
      },
      PHASE,
    );

    scenario(
      'taking a color says so, and renders nothing',
      async ({ mount, keyboard }) => {
        const said: string[] = [];
        const mounted = await mount({
          template: page(),
          props: {
            onValueChange: (_, { reason }) =>
              void said.push(`change ${reason}`),
            onValueCommit: (_, { reason }) =>
              void said.push(`commit ${reason}`),
          },
        });
        const renders = mounted.renderCount();
        paste(mounted, 'f00');
        await keyboard.press('Enter');
        expect(said.splice(0)).toEqual(['change commit', 'commit commit']);
        paste(mounted, '0f0');
        await keyboard.tab();
        expect(said).toEqual(['change commit', 'commit commit']);
        expect(mounted.state().value).toBe('#00ff00');
        expect(mounted.renderCount()).toBe(renders);
      },
      PHASE,
    );
  });

  scenario(
    'alpha counts only with `hasAlpha`',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: '#7a4dbf80' },
        events: EVENTS,
      });
      expect(inputOf(mounted).value).toBe(PURPLE);
      await mounted.setProps({ hasAlpha: true });
      expect(inputOf(mounted).value).toBe('#7a4dbf80');
      paste(mounted, '#ff000080');
      await keyboard.press('Enter');
      expect(changes(mounted)).toEqual(['#ff000080']);
    },
    PHASE,
  );

  scenario(
    'is required, and disabled it submits nothing',
    async ({ mount }) => {
      const mounted = await mount({
        template: h('form', null, field()),
        props: { name: 'accent', defaultValue: PURPLE, isRequired: true },
      });
      const submitted = () =>
        Object.fromEntries(
          new FormData(mounted.container.querySelector('form')!),
        );
      expect(inputOf(mounted).getAttribute('aria-required')).toBe('true');
      expect(submitted()).toEqual({ accent: PURPLE });
      await mounted.setProps({ isDisabled: true });
      expect(submitted()).toEqual({});
    },
    PHASE,
  );

  scenario(
    'reads alpha in every notation, and a chroma in percent',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { hasAlpha: true },
        events: EVENTS,
      });
      for (const [text, color] of [
        ['#f008', '#ff000088'],
        ['rgb(100% 0% none / 50%)', '#ff000080'],
        ['hsla(0.5turn, 100%, 50%, 0.5)', '#00ffff80'],
        ['oklch(50% 25% 30)', '#944b40'],
      ] as const) {
        paste(mounted, text);
        await keyboard.press('Enter');
        expect(mounted.state().value, text).toBe(color);
      }
    },
    PHASE,
  );

  scenario(
    'an emptied text is no color only once it is taken',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE },
      });
      const isEmpty = () => mounted.part().hasAttribute('data-empty');
      paste(mounted, '');
      expect(inputOf(mounted).value).toBe('');
      expect(isEmpty()).toBe(false);
      await keyboard.press('Enter');
      expect(isEmpty()).toBe(true);
    },
    PHASE,
  );

  group('in a form', () => {
    const form = (...more: Parameters<typeof h>[2][]) =>
      h('form', { id: 'form' }, field(), ...more);
    /** What the form held each time it was submitted. */
    const submits = (mounted: Field) => {
      const sent: unknown[] = [];
      find<HTMLFormElement>(mounted, '#form').addEventListener(
        'submit',
        (event) => {
          event.preventDefault();
          sent.push(
            Object.fromEntries(new FormData(event.target as HTMLFormElement)),
          );
        },
      );
      return sent;
    };

    scenario(
      'Enter takes the color and submits it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: form(),
          props: { name: 'accent' },
        });
        const sent = submits(mounted);
        paste(mounted, 'f00');
        await keyboard.press('Enter');
        expect(sent).toEqual([{ accent: '#ff0000' }]);
      },
      PHASE,
    );

    scenario(
      'Enter on a text that is no color submits nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: form(),
          props: { name: 'accent', defaultValue: PURPLE },
        });
        const sent = submits(mounted);
        paste(mounted, 'purple');
        await keyboard.press('Enter');
        expect(sent).toEqual([]);
        expect(inputOf(mounted).value).toBe(PURPLE);
        await keyboard.press('Enter');
        expect(sent).toEqual([{ accent: PURPLE }]);
      },
      PHASE,
    );

    scenario(
      'a submit button and a submit by code send the last color then',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: form(h('button', { id: 'save' }, 'Save')),
          props: { name: 'accent', defaultValue: PURPLE },
        });
        const sent = submits(mounted);
        paste(mounted, 'purple');
        await pointer.click(find(mounted, '#save'));
        expect(sent).toEqual([{ accent: PURPLE }]);
        expect(inputOf(mounted).value).toBe(PURPLE);
        paste(mounted, 'purple');
        find<HTMLFormElement>(mounted, '#form').requestSubmit();
        expect(sent).toEqual([{ accent: PURPLE }, { accent: PURPLE }]);
      },
      PHASE,
    );

    scenario(
      'a submit by code takes what is typed, and a reset drops it',
      async ({ mount }) => {
        const mounted = await mount({
          template: form(),
          props: { name: 'accent', defaultValue: PURPLE },
        });
        const sent = submits(mounted);
        const element = find<HTMLFormElement>(mounted, '#form');
        paste(mounted, 'f00');
        element.requestSubmit();
        expect(sent).toEqual([{ accent: '#ff0000' }]);
        paste(mounted, '0f0');
        element.reset();
        await expect.poll(() => inputOf(mounted).value).toBe(PURPLE);
        expect(mounted.state().value).toBe(PURPLE);
      },
      PHASE,
    );
  });

  scenario(
    'read-only it can be read, disabled it can’t be reached',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE, isReadOnly: true },
        events: EVENTS,
      });
      const input = inputOf(mounted);
      expect(input.readOnly).toBe(true);
      input.focus();
      await keyboard.press('a');
      await keyboard.press('Enter');
      expect(input.value).toBe(PURPLE);
      await mounted.setProps({ isReadOnly: false, isDisabled: true });
      expect(input.disabled).toBe(true);
      expect(mounted.eventNames()).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'a real screen reader reads it as a text field with its color',
    async ({ mount, screenReader }) => {
      const mounted = await mount({
        template: [
          h('input', { id: 'before', 'aria-label': 'Before' }),
          field(),
        ],
        props: { defaultValue: PURPLE },
      });
      await screenReader.startFrom(find(mounted, '#before'));
      await screenReader.press('Tab');
      const heard = await screenReader.spoken();
      expect.soft(heard).toMatch(/Accent color/);
      // NVDA reads the digits as a number: "7a 4dbf".
      expect.soft(heard).toMatch(/7a ?4dbf/i);
    },
    READER,
  );
});
