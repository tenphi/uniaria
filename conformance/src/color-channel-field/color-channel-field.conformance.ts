/**
 * ColorChannelField conformance, from the spec approved by the coordinating
 * session, delegated by @tenphi on 2026-12-24
 * (`packages/core/src/components/color-picker/spec.md`): one channel of a color as
 * a number. Typing and stepping a number is NumberField's suite, and a field
 * inside a picker is ColorPicker's.
 */

import { defineConformance, h } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import type { ColorChannelFieldProps, ColorChannelFieldState } from './types';

type Field = Mounted<ColorChannelFieldProps, ColorChannelFieldState>;

const PHASE = { phase: 76 } as const;
const READER = { phase: 76, needs: ['screenReader'] } as const;

const EVENTS = ['valueChange', 'valueCommit'];
const PURPLE = '#7a4dbf';

const LAYOUT = h(
  'style',
  null,
  `.scrub { display: block; width: 100px; height: 20px }
   .far { position: absolute; left: 200px; top: 0; width: 4px; height: 20px; pointer-events: none }
   .box { position: relative }`,
);
const field = ({ hasLabel = true } = {}) =>
  h(
    'div',
    { part: 'root' },
    h(
      'div',
      { class: 'box' },
      h('span', { part: 'scrubArea', class: 'scrub' }, 'Drag'),
      h('i', { class: 'far' }),
    ),
    ...(hasLabel ? [h('label', { part: 'label' }, 'Amount')] : []),
    h(
      'div',
      { part: 'wrapper' },
      h('input', { part: 'input' }),
      h('button', { part: 'increment', type: 'button' }, '+'),
      h('button', { part: 'decrement', type: 'button' }, '-'),
    ),
    h('input', { part: 'hiddenInput', type: 'hidden' }),
  );
const page = (options?: { hasLabel?: boolean }) => [
  LAYOUT,
  field(options),
  h('input', { id: 'after', 'aria-label': 'After' }),
];
const inputOf = (mounted: Field) => mounted.part('input') as HTMLInputElement;
const detailsOf = (mounted: Field, name: string) =>
  mounted.events
    .filter((each) => each.name === name)
    .map((each) => each.detail);
const changes = (mounted: Field) => detailsOf(mounted, 'valueChange');
const commits = (mounted: Field) => detailsOf(mounted, 'valueCommit');
/** Types over what is there. */
const type = (mounted: Field, text: string) => {
  const input = inputOf(mounted);
  input.focus();
  input.select();
  document.execCommand(text === '' ? 'delete' : 'insertText', false, text);
};

/** UniAria's development switch for its fallbacks (dom/support.ts). */
const FALLBACKS = Symbol.for('@uniaria/fallbacks/v1');

/**
 * Runs `run` as in a browser without pointer lock, as NumberField's scenarios
 * do: a headless browser may lock the pointer for real, and then its moves
 * depend on the engine.
 */
async function withoutPointerLock(run: () => Promise<void>): Promise<void> {
  Reflect.set(window, FALLBACKS, { pointerLock: false });
  try {
    await run();
  } finally {
    Reflect.deleteProperty(window, FALLBACKS);
  }
}

export const colorChannelFieldConformance = defineConformance<
  ColorChannelFieldProps,
  ColorChannelFieldState
>('color-channel-field', ({ scenario, group }) => {
  scenario(
    'shows the channel as a number, and submits the color',
    async ({ mount }) => {
      const mounted = await mount({
        template: h('form', { id: 'form' }, ...page()),
        props: { defaultValue: PURPLE, name: 'accent', locale: 'en-US' },
        events: EVENTS,
      });
      expect(inputOf(mounted).value).toBe('264°');
      expect(mounted.state()).toMatchObject({
        value: PURPLE,
        channelValue: 264,
        hasPicker: false,
      });
      const form = mounted.container.querySelector('form')!;
      expect(Object.fromEntries(new FormData(form))).toEqual({
        accent: PURPLE,
      });
      await mounted.setProps({ channel: 'red' });
      expect(inputOf(mounted).value).toBe('122');
      await mounted.setProps({ channel: 'saturation', space: 'hsl' });
      expect(mounted.state().channelValue).toBe(47);
      expect(mounted.eventNames()).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'is named by its channel without a label',
    async ({ mount }) => {
      const mounted = await mount({ template: page({ hasLabel: false }) });
      expect(inputOf(mounted).getAttribute('aria-label')).toBe('Hue');
    },
    PHASE,
  );

  scenario(
    'with a label it has that name alone',
    async ({ mount }) => {
      const mounted = await mount({ template: page() });
      expect(inputOf(mounted).hasAttribute('aria-label')).toBe(false);
      expect(inputOf(mounted).labels?.[0]).toBe(mounted.part('label'));
    },
    PHASE,
  );

  scenario(
    'takes a typed number on Enter and when focus leaves, in its range',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE, channel: 'red' },
        events: EVENTS,
      });
      type(mounted, '200');
      expect(mounted.eventNames()).toEqual([]);
      await keyboard.press('Enter');
      expect(commits(mounted)).toEqual(['#c84dbf']);
      type(mounted, '999');
      await keyboard.tab();
      expect(changes(mounted)).toEqual(['#c84dbf', '#ff4dbf']);
      expect(commits(mounted)).toEqual(['#c84dbf', '#ff4dbf']);
      expect(inputOf(mounted).value).toBe('255');
    },
    PHASE,
  );

  group('one commit for what is held', () => {
    scenario(
      'a key',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.down('ArrowUp');
        await keyboard.down('ArrowUp');
        expect(changes(mounted)).toEqual(['#7b4dbf', '#7c4dbf']);
        expect(commits(mounted)).toEqual([]);
        await keyboard.up('ArrowUp');
        expect(commits(mounted)).toEqual(['#7c4dbf']);
      },
      PHASE,
    );

    scenario(
      'a stepper',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, channel: 'red' },
          events: EVENTS,
        });
        await pointer.down(mounted.part('increment'));
        await expect
          .poll(() => changes(mounted).length, { timeout: 3000 })
          .toBeGreaterThan(2);
        expect(commits(mounted)).toEqual([]);
        await pointer.up();
        expect(commits(mounted)).toEqual([changes(mounted).at(-1)]);
        await pointer.click(mounted.part('decrement'));
        expect(commits(mounted)).toHaveLength(2);
      },
      PHASE,
    );

    scenario(
      'a scrub, which Escape takes back',
      async ({ mount, pointer, keyboard }) => {
        const given = 'rgb(122 77 191)';
        const mounted = await mount({
          template: page(),
          props: { defaultValue: given, channel: 'red' },
          events: EVENTS,
        });
        const far = mounted.container.querySelector('.far')!;
        await withoutPointerLock(async () => {
          await pointer.down(mounted.part('scrubArea'));
          await pointer.move(far);
          expect(changes(mounted).length).toBeGreaterThan(0);
          expect(commits(mounted)).toEqual([]);
          await keyboard.press('Escape');
          await pointer.up();
          expect(mounted.state().value).toBe(given);
          expect(commits(mounted)).toEqual([]);
          await pointer.down(mounted.part('scrubArea'));
          await pointer.move(far);
          await pointer.up();
          expect(commits(mounted)).toEqual([mounted.state().value]);
          expect(mounted.state().channelValue).toBeGreaterThan(122);
        });
      },
      PHASE,
    );

    scenario(
      'and each turn of the wheel is one of its own',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await pointer.move(inputOf(mounted));
        await pointer.wheel({ deltaY: -20 });
        await expect.poll(() => commits(mounted)).toEqual(['#7b4dbf']);
        await pointer.wheel({ deltaY: -20 });
        await expect
          .poll(() => commits(mounted))
          .toEqual(['#7b4dbf', '#7c4dbf']);
      },
      PHASE,
    );
  });

  scenario(
    'read-only, disabled or without its channel nothing changes it',
    async ({ mount, keyboard, pointer }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE, channel: 'red', isReadOnly: true },
        events: EVENTS,
      });
      const input = inputOf(mounted);
      expect(input.readOnly).toBe(true);
      input.focus();
      await keyboard.press('ArrowUp');
      await pointer.click(mounted.part('increment'));
      await mounted.setProps({ isReadOnly: false, isDisabled: true });
      expect(input.disabled).toBe(true);
      await pointer.click(mounted.part('increment'));
      expect(mounted.eventNames()).toEqual([]);
      const isDisabled = async (props: Partial<ColorChannelFieldProps>) => {
        await mounted.setProps(props);
        expect(input.disabled).toBe(mounted.state().isDisabled);
        return mounted.state().isDisabled;
      };
      expect(await isDisabled({ isDisabled: false })).toBe(false);
      expect(await isDisabled({ space: 'hsl' })).toBe(true);
      expect(await isDisabled({ space: undefined, channel: 'alpha' })).toBe(
        true,
      );
      expect(await isDisabled({ hasAlpha: true })).toBe(false);
    },
    PHASE,
  );

  scenario(
    'disabled it submits nothing',
    async ({ mount }) => {
      const mounted = await mount({
        template: h('form', null, ...page()),
        props: { name: 'accent', defaultValue: PURPLE, isDisabled: true },
      });
      const form = mounted.container.querySelector('form')!;
      expect(inputOf(mounted).disabled).toBe(true);
      expect(Object.fromEntries(new FormData(form))).toEqual({});
    },
    PHASE,
  );

  scenario(
    'the wheel and a scrub say how the color changed',
    async ({ mount, pointer }) => {
      const said: string[] = [];
      const mounted = await mount({
        template: page(),
        props: {
          defaultValue: PURPLE,
          channel: 'red',
          onValueChange: (_, { reason }) => void said.push(`change ${reason}`),
          onValueCommit: (_, { reason }) => void said.push(`commit ${reason}`),
        },
      });
      inputOf(mounted).focus();
      await pointer.move(inputOf(mounted));
      await pointer.wheel({ deltaY: -100 });
      await expect.poll(() => said).toEqual(['change step', 'commit step']);
      said.length = 0;
      await withoutPointerLock(async () => {
        await pointer.down(mounted.part('scrubArea'));
        await pointer.move(mounted.container.querySelector('.far')!);
        await pointer.up();
      });
      // How many steps it makes depends on the moves.
      expect([...new Set(said)]).toEqual(['change scrub', 'commit scrub']);
    },
    PHASE,
  );

  scenario(
    'a step counts from the color asked for last, and once focus left from the value',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { value: '#000000', channel: 'red' },
        events: EVENTS,
      });
      inputOf(mounted).focus();
      await keyboard.press('ArrowUp');
      await keyboard.press('ArrowUp');
      mounted.container.querySelector<HTMLElement>('#after')!.focus();
      inputOf(mounted).focus();
      await keyboard.press('ArrowUp');
      expect(changes(mounted)).toEqual(['#010000', '#020000', '#010000']);
    },
    PHASE,
  );

  scenario(
    'Enter and a submit by code send the color that is typed, and a reset drops it',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        // No other text field: with one, Enter would submit nothing.
        template: [LAYOUT, h('form', { id: 'form' }, field())],
        props: { name: 'accent', defaultValue: PURPLE, channel: 'red' },
        events: EVENTS,
      });
      const form = mounted.container.querySelector<HTMLFormElement>('#form')!;
      const sent: unknown[] = [];
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        sent.push(Object.fromEntries(new FormData(form)));
      });
      type(mounted, '200');
      await keyboard.press('Enter');
      expect(sent).toEqual([{ accent: '#c84dbf' }]);
      type(mounted, '255');
      form.requestSubmit();
      expect(sent.at(-1)).toEqual({ accent: '#ff4dbf' });
      mounted.clearEvents();
      type(mounted, '12');
      form.reset();
      await expect.poll(() => inputOf(mounted).value).toBe('122');
      expect(mounted.state().value).toBe(PURPLE);
      expect(commits(mounted)).toEqual([]);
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
          defaultValue: PURPLE,
          channel: 'red',
          onValueChange: (_, { reason }) => void said.push(`change ${reason}`),
          onValueCommit: (_, { reason }) => void said.push(`commit ${reason}`),
        },
      });
      const renders = mounted.renderCount();
      inputOf(mounted).focus();
      await keyboard.press('ArrowUp');
      expect(said.splice(0)).toEqual(['change step', 'commit step']);
      await pointer.click(mounted.part('increment'));
      expect(said.splice(0)).toEqual(['change step', 'commit step']);
      type(mounted, '200');
      await keyboard.press('Enter');
      expect(said).toEqual(['change commit', 'commit commit']);
      expect(mounted.state().channelValue).toBe(200);
      expect(mounted.renderCount()).toBe(renders);
    },
    PHASE,
  );

  group('no color', () => {
    scenario(
      'is empty, and a typed number changes that channel of red',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { channel: 'green' },
          events: EVENTS,
        });
        expect(inputOf(mounted).value).toBe('');
        expect(mounted.state().channelValue).toBeNull();
        expect(mounted.part().hasAttribute('data-empty')).toBe(true);
        type(mounted, '128');
        await keyboard.press('Enter');
        expect(commits(mounted)).toEqual(['#ff8000']);
      },
      PHASE,
    );

    scenario(
      'an arrow key starts at the lowest or the highest number',
      async ({ mount, keyboard }) => {
        for (const [key, color] of [
          ['ArrowUp', '#ff0000'],
          ['ArrowDown', '#ffff00'],
        ] as const) {
          const mounted = await mount({
            template: page(),
            props: { channel: 'green' },
            events: EVENTS,
          });
          inputOf(mounted).focus();
          await keyboard.press(key);
          expect(commits(mounted), key).toEqual([color]);
        }
      },
      PHASE,
    );

    scenario(
      'emptied, it is no color',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        type(mounted, '');
        await keyboard.press('Enter');
        expect(changes(mounted)).toEqual([null]);
        expect(commits(mounted)).toEqual([null]);
      },
      PHASE,
    );
  });

  scenario(
    'Escape puts the number back, and is used up only then',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE, channel: 'red' },
        events: EVENTS,
      });
      const used: boolean[] = [];
      const onKey = (event: KeyboardEvent) => used.push(event.defaultPrevented);
      document.addEventListener('keydown', onKey);
      try {
        type(mounted, '12');
        await keyboard.press('Escape');
        expect(inputOf(mounted).value).toBe('122');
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
    'keeps the hue of a gray, and the number that a hex can’t hold',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: '#808080' },
        events: EVENTS,
      });
      type(mounted, '200');
      await keyboard.press('Enter');
      expect(mounted.state()).toMatchObject({
        value: '#808080',
        channelValue: 200,
      });
      await keyboard.press('ArrowUp');
      expect(mounted.state().channelValue).toBe(201);
      expect(mounted.eventNames()).toEqual([]);
    },
    PHASE,
  );

  scenario(
    'a controlled color changes only when its owner changes it',
    async ({ mount, keyboard }) => {
      const mounted = await mount({
        template: page(),
        props: { value: PURPLE, channel: 'red' },
        events: EVENTS,
      });
      type(mounted, '255');
      await keyboard.press('Enter');
      expect(changes(mounted)).toEqual(['#ff4dbf']);
      expect(commits(mounted)).toEqual([]);
      expect(inputOf(mounted).value).toBe('122');
      await mounted.setProps({ value: '#ff4dbf' });
      expect(inputOf(mounted).value).toBe('255');
      expect(commits(mounted)).toEqual(['#ff4dbf']);
    },
    PHASE,
  );

  scenario(
    'a real screen reader reads its label and its number',
    async ({ mount, screenReader }) => {
      const mounted = await mount({
        template: [
          LAYOUT,
          h('input', { id: 'before', 'aria-label': 'Before' }),
          field(),
        ],
        props: { defaultValue: PURPLE, channel: 'red' },
      });
      await screenReader.startFrom(
        mounted.container.querySelector<HTMLElement>('#before')!,
      );
      await screenReader.press('Tab');
      const heard = await screenReader.spoken();
      expect.soft(heard).toMatch(/Amount/);
      expect.soft(heard).toMatch(/122/);
    },
    READER,
  );
});
