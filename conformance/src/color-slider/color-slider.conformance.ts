/**
 * ColorSlider conformance, from the spec approved by the coordinating session,
 * delegated by @tenphi on 2026-12-24
 * (`packages/core/src/components/color-picker/spec.md`): one channel of a color
 * on a slider of its own. What a slider does by itself is Slider's suite, and
 * what the pieces share is ColorPicker's.
 *
 * The texts were heard with VoiceOver and NVDA in a probe of plain HTML, on
 * 2026-12-26 (spec, What a screen reader should say).
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h } from '@uniaria/testing';
import type { Mounted } from '@uniaria/testing';
import { expect } from 'vitest';

import { markAt, SLIDER_LAYOUT, sliderRoot } from './markup';
import type { SliderOptions } from './markup';
import type {
  ColorSliderProps,
  ColorSliderState,
  ColorTextSpace,
} from './types';

type Slider = Mounted<ColorSliderProps, ColorSliderState>;

const PHASE = { phase: 71 } as const;
/** An owner that answers late, as Slider's scenarios have it. */
const LATE = { phase: 77 } as const;
const READER = { phase: 71, needs: ['screenReader'] } as const;

const EVENTS = ['valueChange', 'valueCommit'];
const PURPLE = '#7a4dbf';

const page = (options?: SliderOptions) => [SLIDER_LAYOUT, sliderRoot(options)];
const inputOf = (mounted: Slider) => mounted.part('input') as HTMLInputElement;
const detailsOf = (mounted: Slider, name: string) =>
  mounted.events
    .filter((each) => each.name === name)
    .map((each) => each.detail);
const changes = (mounted: Slider) => detailsOf(mounted, 'valueChange');
const commits = (mounted: Slider) => detailsOf(mounted, 'valueCommit');
const textOf = (mounted: Slider) =>
  inputOf(mounted).getAttribute('aria-valuetext');
const variable = (element: HTMLElement, name: string) =>
  element.style.getPropertyValue(name).trim();

export const colorSliderConformance = defineConformance<
  ColorSliderProps,
  ColorSliderState
>('color-slider', ({ scenario, group }) => {
  group('anatomy', () => {
    scenario(
      'is a native range from 0 to 360 for a hue, and submits nothing',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
        });
        const input = inputOf(mounted);
        expect(input.type).toBe('range');
        expect([input.min, input.max, input.step]).toEqual(['0', '360', '1']);
        expect(input.value).toBe('264');
        expect(input.getAttribute('form')).toBe('');
        expect(input.getAttribute('autocomplete')).toBe('off');
        expect(input.name).toBe('');
        expect(mounted.state()).toMatchObject({
          value: PURPLE,
          channelValue: 264,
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
        inputOf(mounted).focus();
        await keyboard.press('Enter');
        expect(submits).toBe(0);
      },
      PHASE,
    );

    scenario(
      'takes the first space that has the channel, or the one it is told',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, channel: 'saturation' },
        });
        const at = async (props: Partial<ColorSliderProps>) => {
          await mounted.setProps(props);
          const { value, max } = inputOf(mounted);
          return [value, max];
        };
        expect(await at({})).toEqual(['60', '100']);
        expect(await at({ space: 'hsl' })).toEqual(['47', '100']);
        expect(await at({ space: undefined, channel: 'lightness' })).toEqual([
          '53',
          '100',
        ]);
        expect(await at({ channel: 'red' })).toEqual(['122', '255']);
        expect(await at({ channel: 'blue' })).toEqual(['191', '255']);
      },
      PHASE,
    );

    scenario(
      'is disabled for a channel its space does not have',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, channel: 'red', space: 'hsl' },
        });
        expect(mounted.state().isDisabled).toBe(true);
        expect(inputOf(mounted).disabled).toBe(true);
        await mounted.setProps({ space: 'rgb' });
        expect(mounted.state().isDisabled).toBe(false);
      },
      PHASE,
    );

    scenario(
      'has alpha only with `hasAlpha`',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: '#7a4dbf80', channel: 'alpha' },
        });
        expect(mounted.state().isDisabled).toBe(true);
        await mounted.setProps({ hasAlpha: true });
        expect(mounted.state().isDisabled).toBe(false);
        expect(inputOf(mounted).value).toBe('50');
      },
      PHASE,
    );

    scenario(
      'can stand upright',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, orientation: 'vertical' },
        });
        expect(inputOf(mounted).getAttribute('aria-orientation')).toBe(
          'vertical',
        );
        expect(mounted.part().getAttribute('data-orientation')).toBe(
          'vertical',
        );
      },
      PHASE,
    );

    scenario(
      'moves along a space of your own, and writes the color in it',
      async ({ mount, keyboard }) => {
        const gray: ColorTextSpace = {
          name: 'gray',
          channels: [{ key: 'tone', label: 'Tone', min: 0, max: 10, step: 1 }],
          toRgb: ([tone = 0]) => [tone / 10, tone / 10, tone / 10],
          fromRgb: ([red, green, blue]) => [((red + green + blue) / 3) * 10],
          parse(text) {
            const found = /^gray\((\d+)\)$/.exec(text);
            return found && { channels: [Number(found[1])], alpha: 1 };
          },
          format: ([tone = 0]) => `gray(${Math.round(tone)})`,
        };
        const mounted = await mount({
          template: page(),
          props: {
            defaultValue: 'gray(4)',
            channel: 'tone',
            space: gray,
            format: gray,
          },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        expect([input.min, input.max, input.value]).toEqual(['0', '10', '4']);
        expect(input.getAttribute('aria-label')).toBe('Tone');
        input.focus();
        await keyboard.press('ArrowRight');
        expect(commits(mounted)).toEqual(['gray(5)']);
        await mounted.setProps({ channelLabels: { tone: 'Ton' } });
        expect(input.getAttribute('aria-label')).toBe('Ton');
        const other = await mount({
          template: page(),
          props: { defaultValue: '#000000', channel: 'tone', space: gray },
          events: EVENTS,
        });
        inputOf(other).focus();
        await keyboard.press('End');
        expect(commits(other)).toEqual(['#ffffff']);
      },
      PHASE,
    );
  });

  group('what the design system gets', () => {
    scenario(
      'has the colors along the track, and the thumb’s own',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
        });
        const stops = () => variable(mounted.part('track'), '--color-stops');
        const thumb = () => variable(mounted.part('thumb'), '--thumb-color');
        /** The stops that `colors` names: there may be more between them. */
        const among = (colors: readonly string[]) =>
          stops()
            .split(/,\s*(?=rgb)/)
            .filter((each) => colors.includes(each));
        const hues = [
          'rgb(255 0 0)',
          'rgb(255 255 0)',
          'rgb(0 255 0)',
          'rgb(0 255 255)',
          'rgb(0 0 255)',
          'rgb(255 0 255)',
          'rgb(255 0 0)',
        ];
        expect(among(hues)).toEqual(hues);
        expect(thumb()).toBe('rgb(101 0 255)');
        await mounted.setProps({ channel: 'red' });
        expect(stops()).toMatch(/^rgb\(0 77 191\), .*rgb\(255 77 191\)$/);
        expect(thumb()).toBe('rgb(122 77 191)');
        await mounted.setProps({ channel: 'lightness' });
        // With nothing between black and white it would be gray.
        expect(stops()).toMatch(/^rgb\(0 0 0\), .*, rgb\(255 255 255\)$/);
        await mounted.setProps({ channel: 'alpha', hasAlpha: true });
        expect(stops()).toMatch(
          /^rgb\(122 77 191 \/ 0\), .*rgb\(122 77 191\)$/,
        );
      },
      PHASE,
    );

    scenario(
      'says when there is no color, on every part',
      async ({ mount }) => {
        const mounted = await mount({ template: page({ label: 'Hue' }) });
        const parts = ['root', 'label', 'output', 'track', 'thumb', 'input'];
        for (const part of parts) {
          expect(mounted.part(part).hasAttribute('data-empty'), part).toBe(
            true,
          );
        }
        await mounted.setProps({ value: PURPLE });
        for (const part of parts) {
          expect(mounted.part(part).hasAttribute('data-empty'), part).toBe(
            false,
          );
        }
      },
      PHASE,
    );
  });

  group('keyboard', () => {
    scenario(
      'an arrow key moves the channel, and is committed once it is let go',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.down('ArrowRight');
        await keyboard.down('ArrowRight');
        expect(mounted.state().channelValue).toBe(266);
        expect(changes(mounted)).toHaveLength(2);
        expect(commits(mounted)).toEqual([]);
        await keyboard.up('ArrowRight');
        expect(commits(mounted)).toEqual([changes(mounted).at(-1)]);
        expect(mounted.state().value).toBe(changes(mounted).at(-1));
      },
      PHASE,
    );

    scenario(
      'moving a channel leaves the others where they were',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          // So dark that most steps of the saturation are the same hex.
          props: { defaultValue: '#0d0c0d', channel: 'saturation' },
          events: EVENTS,
        });
        const from = mounted.state().channelValue;
        inputOf(mounted).focus();
        for (let step = 1; step <= 4; step++) {
          await keyboard.press('ArrowRight');
          expect(mounted.state().channelValue).toBe(from + step);
        }
      },
      PHASE,
    );

    scenario(
      'a step that gives the same text moves the thumb and reports nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: '#808080' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('PageUp');
        expect(mounted.state()).toMatchObject({
          value: '#808080',
          channelValue: 36,
        });
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Home and End go to the ends',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('End');
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['#ff4dbf', '#004dbf']);
        expect(commits(mounted)).toEqual(['#ff4dbf', '#004dbf']);
      },
      PHASE,
    );
  });

  group('pointer', () => {
    scenario(
      'a press moves the thumb there, and is committed on release',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: '#ff0000' },
          events: EVENTS,
        });
        await pointer.down(markAt(mounted.container, 50));
        expect(mounted.state()).toMatchObject({
          value: '#00ffff',
          channelValue: 180,
          isDragging: true,
        });
        expect(commits(mounted)).toEqual([]);
        await pointer.move(markAt(mounted.container, 25));
        await pointer.up();
        expect(commits(mounted)).toEqual(['#80ff00']);
        expect(document.activeElement).toBe(inputOf(mounted));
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
        await pointer.down(markAt(mounted.container, 50));
        await pointer.move(markAt(mounted.container, 25));
        await keyboard.press('Escape');
        await pointer.up();
        expect(mounted.state()).toMatchObject({
          value: given,
          channelValue: 264,
        });
        expect(changes(mounted).at(-1)).toBe(given);
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a drag let go on the color it began with gives back its text',
      async ({ mount, pointer }) => {
        const given = 'rgb(255 0 0)';
        const mounted = await mount({
          template: page(),
          props: { defaultValue: given },
          events: EVENTS,
        });
        await pointer.down(markAt(mounted.container, 50));
        await pointer.move(markAt(mounted.container, 0));
        await pointer.up();
        expect(mounted.state().value).toBe(given);
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'on a gray a person can choose the hue first',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: '#808080' },
          events: EVENTS,
        });
        await pointer.click(markAt(mounted.container, 75));
        expect(mounted.state()).toMatchObject({
          value: '#808080',
          channelValue: 270,
        });
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );
  });

  group('no color', () => {
    scenario(
      'stands at red, and a press there takes it',
      async ({ mount, pointer }) => {
        const mounted = await mount({ template: page(), events: EVENTS });
        expect(mounted.state()).toMatchObject({ value: null, channelValue: 0 });
        await pointer.click(markAt(mounted.container, 0));
        expect(changes(mounted)).toEqual(['#ff0000']);
        expect(commits(mounted)).toEqual(['#ff0000']);
      },
      PHASE,
    );

    scenario(
      'a press on the thumb and a key that leaves it there take it too',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: null },
          events: EVENTS,
        });
        await pointer.click(mounted.part('thumb'));
        expect(commits(mounted)).toEqual(['#ff0000']);
        const other = await mount({ template: page(), events: EVENTS });
        inputOf(other).focus();
        await keyboard.press('Home');
        expect(changes(other)).toEqual(['#ff0000']);
        expect(commits(other)).toEqual(['#ff0000']);
      },
      PHASE,
    );

    scenario(
      'Escape during a drag gives none back',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({ template: page(), events: EVENTS });
        await pointer.down(markAt(mounted.container, 0));
        await keyboard.press('Escape');
        await pointer.up();
        expect(changes(mounted)).toEqual(['#ff0000', null]);
        expect(commits(mounted)).toEqual([]);
        expect(mounted.state().value).toBeNull();
      },
      PHASE,
    );

    scenario(
      'an empty text and a text that is no color are none',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '' },
          events: EVENTS,
        });
        for (const value of ['', 'nothing', 'red']) {
          await mounted.setProps({ value });
          expect(mounted.part().hasAttribute('data-empty'), value).toBe(true);
          expect(mounted.state().channelValue).toBe(0);
        }
        expect(mounted.eventNames()).toEqual([]);
      },
      PHASE,
    );
  });

  group('the value', () => {
    scenario(
      'is written in `format` from the first change on',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, format: 'rgb', channel: 'red' },
          events: EVENTS,
        });
        expect(mounted.state().value).toBe(PURPLE);
        expect(mounted.eventNames()).toEqual([]);
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['rgb(123 77 191)']);
        await mounted.setProps({ format: 'hsl' });
        expect(changes(mounted)).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'a controlled one changes only when its owner changes it',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: PURPLE, channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['#7b4dbf']);
        expect(commits(mounted)).toEqual([]);
        expect(inputOf(mounted).value).toBe('122');
        await mounted.setProps({ value: '#7b4dbf' });
        expect(inputOf(mounted).value).toBe('123');
        // It came as it was asked for, so the key is done.
        expect(commits(mounted)).toEqual(['#7b4dbf']);
      },
      PHASE,
    );

    scenario(
      'commits what the owner gave back, and nothing that was taken back before',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '#004dbf', channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        // Taken back before the owner answers: it never heard to save red.
        await keyboard.press('End');
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['#ff4dbf', '#004dbf']);
        await mounted.setProps({ value: '#ff4dbf' });
        await mounted.setProps({ value: '#004dbf' });
        expect(commits(mounted)).toEqual([]);
        // Given back in between, both are saved.
        await keyboard.press('End');
        await mounted.setProps({ value: '#ff4dbf' });
        expect(commits(mounted)).toEqual(['#ff4dbf']);
        await keyboard.press('Home');
        await mounted.setProps({ value: '#004dbf' });
        expect(commits(mounted)).toEqual(['#ff4dbf', '#004dbf']);
      },
      PHASE,
    );

    scenario(
      'a held key that comes back commits nothing, whatever the owner gave back',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '#7a4dbf', channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.down('ArrowRight');
        await mounted.setProps({ value: '#7b4dbf' });
        await keyboard.down('ArrowLeft');
        await mounted.setProps({ value: '#7a4dbf' });
        await keyboard.up('ArrowLeft');
        await keyboard.up('ArrowRight');
        expect(changes(mounted)).toEqual(['#7b4dbf', '#7a4dbf']);
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'keeps the hue as another value goes through gray and black',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { value: PURPLE },
        });
        for (const value of ['#808080', '#000000', '#ffffff']) {
          await mounted.setProps({ value });
          expect(mounted.state().channelValue, value).toBe(264);
        }
        await mounted.setProps({ value: '#00ff00' });
        expect(mounted.state().channelValue).toBe(120);
      },
      PHASE,
    );

    scenario(
      'another way to write the same color changes no channel',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: 'rgb(13 12 13)', channel: 'saturation' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowRight');
        expect(inputOf(mounted).value).toBe('10');
        expect(mounted.eventNames()).toEqual([]);
        await mounted.setProps({ value: '#0D0C0D' });
        expect(inputOf(mounted).value).toBe('10');
      },
      PHASE,
    );

    scenario(
      'an owner that answers in another notation leaves the channels',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '#0d0c0d', channel: 'saturation' },
          events: EVENTS,
        });
        const from = mounted.state().channelValue;
        inputOf(mounted).focus();
        for (let step = 1; step <= 30; step++) {
          mounted.clearEvents();
          await keyboard.press('ArrowRight');
          for (const asked of changes(mounted) as string[]) {
            const [red, green, blue] = [1, 3, 5].map((at) =>
              parseInt(asked.slice(at, at + 2), 16),
            );
            await mounted.setProps({ value: `rgb(${red} ${green} ${blue})` });
          }
          expect(mounted.state().channelValue).toBe(from + step);
        }
      },
      PHASE,
    );

    scenario(
      'once focus left, a step counts from the value',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: [...page(), h('button', { id: 'after' }, 'After')],
          props: { value: '#000000', channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        await keyboard.press('ArrowRight');
        mounted.container.querySelector<HTMLElement>('#after')!.focus();
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['#010000', '#020000', '#010000']);
      },
      PHASE,
    );

    scenario(
      'a cancelled change moves nothing, and no step counts from it',
      async ({ mount, keyboard }) => {
        let shouldCancel = true;
        const mounted = await mount({
          template: page(),
          props: {
            defaultValue: PURPLE,
            channel: 'red',
            onValueChange(_, details) {
              if (shouldCancel) details.cancel();
            },
          },
          events: ['valueCommit'],
        });
        inputOf(mounted).focus();
        await keyboard.press('End');
        expect(inputOf(mounted).value).toBe('122');
        expect(commits(mounted)).toEqual([]);
        shouldCancel = false;
        await keyboard.press('ArrowRight');
        expect(inputOf(mounted).value).toBe('123');
        expect(commits(mounted)).toEqual(['#7b4dbf']);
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
            defaultValue: '#00ff00',
            onValueChange: (_, { reason }) =>
              void said.push(`change ${reason}`),
            onValueCommit: (_, { reason }) =>
              void said.push(`commit ${reason}`),
          },
        });
        /** What was said since the last call, each run of the same once. */
        const take = () =>
          said.splice(0).filter((each, index, all) => each !== all[index - 1]);
        // A drag after a press on the track is the press's, as in Slider.
        await pointer.down(markAt(mounted.container, 50));
        await pointer.move(markAt(mounted.container, 25));
        await pointer.up();
        expect(take()).toEqual(['change press', 'commit press']);
        await pointer.down(mounted.part('thumb'));
        await pointer.move(markAt(mounted.container, 50));
        await pointer.up();
        expect(take()).toEqual(['change drag', 'commit drag']);
        await keyboard.press('ArrowRight');
        expect(take()).toEqual(['change step', 'commit step']);
        // A swipe of a phone's screen reader.
        const input = inputOf(mounted);
        input.value = '200';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        expect(take()).toEqual(['change input', 'commit input']);
      },
      PHASE,
    );

    scenario(
      'a drag whose steps arrive one by one after its end commits the last',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '#ff0000' },
          events: EVENTS,
        });
        await pointer.down(markAt(mounted.container, 25));
        await pointer.move(markAt(mounted.container, 50));
        await pointer.up();
        for (const value of changes(mounted)) {
          expect(commits(mounted)).toEqual([]);
          await mounted.setProps({ value: value as string });
        }
        expect(commits(mounted)).toEqual(['#00ffff']);
      },
      PHASE,
    );

    scenario(
      'a drag commits what it reached at its end, then its last color',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '#ff0000' },
          events: EVENTS,
        });
        await pointer.down(markAt(mounted.container, 25));
        await mounted.setProps({ value: '#80ff00' });
        await pointer.move(markAt(mounted.container, 50));
        await pointer.up();
        // An owner with a limit of its own stays here.
        expect(commits(mounted)).toEqual(['#80ff00']);
        await mounted.setProps({ value: '#00ffff' });
        expect(commits(mounted)).toEqual(['#80ff00', '#00ffff']);
      },
      LATE,
    );

    scenario(
      'a phone’s screen reader sets it, also from no color, and it is committed at once',
      async ({ mount }) => {
        for (const defaultValue of ['#ff0000', null]) {
          const mounted = await mount({
            template: page(),
            props: { defaultValue },
            events: EVENTS,
          });
          const input = inputOf(mounted);
          input.value = '120';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          expect(changes(mounted)).toEqual(['#00ff00']);
          expect(commits(mounted)).toEqual(['#00ff00']);
        }
      },
      PHASE,
    );

    scenario(
      'another channel keeps the alpha, which `format` writes with up to three decimals',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: '#7a4dbf80', hasAlpha: true, channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        await mounted.setProps({ format: 'rgb' });
        await keyboard.press('ArrowRight');
        await mounted.setProps({ format: 'hsl' });
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual([
          '#7b4dbf80',
          'rgb(124 77 191 / 0.502)',
          'hsl(215.8 100% 37.5% / 0.502)',
        ]);
      },
      PHASE,
    );

    scenario(
      'an owner that answers late and in its own notation keeps the thumb, and gets one commit',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: [h('button', { id: 'before' }, 'Before'), ...page()],
          props: { value: '#0d0c0d', channel: 'saturation' },
          events: EVENTS,
        });
        const { channelValue } = mounted.state();
        inputOf(mounted).focus();
        for (let step = 0; step < 4; step++) await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['#0d0b0d']);
        // The answer comes once focus has left, and its text alone would say 15.
        mounted.container.querySelector<HTMLElement>('#before')!.focus();
        for (const value of ['rgb(13 11 13)', '#0D0B0D']) {
          await mounted.setProps({ value });
          expect(mounted.state().channelValue, value).toBe(channelValue + 4);
          expect(commits(mounted), value).toHaveLength(1);
        }
        expect(changes(mounted)).toHaveLength(1);
      },
      PHASE,
    );

    scenario(
      'an owner with another color of its own has answered, and commits nothing',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: PURPLE, channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        expect(changes(mounted)).toEqual(['#7b4dbf']);
        await mounted.setProps({ value: '#00ff00' });
        await mounted.setProps({ value: '#7b4dbf' });
        expect(changes(mounted)).toHaveLength(1);
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'Escape, or a window that loses focus, gives back the text, also from the color it began with',
      async ({ mount, pointer, keyboard }) => {
        const given = 'rgb(255 0 0)';
        const ways = [
          () => keyboard.press('Escape'),
          () => window.dispatchEvent(new Event('blur')),
        ];
        for (const takeBack of ways) {
          for (const at of [25, 0]) {
            const mounted = await mount({
              template: page(),
              props: { defaultValue: given },
              events: EVENTS,
            });
            await pointer.down(markAt(mounted.container, 50));
            // At 0 it is red again, in another notation.
            await pointer.move(markAt(mounted.container, at));
            await takeBack();
            await pointer.up();
            expect(mounted.state()).toMatchObject({
              value: given,
              channelValue: 0,
            });
            expect(commits(mounted)).toEqual([]);
          }
        }
      },
      PHASE,
    );

    scenario(
      'Escape gives back the color asked for last, also before its answer',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: PURPLE, channel: 'red' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('ArrowRight');
        await pointer.down(markAt(mounted.container, 25));
        await keyboard.press('Escape');
        await pointer.up();
        // The person took back the drag, and not the key before it.
        expect(changes(mounted)).toEqual(['#7b4dbf', '#404dbf', '#7b4dbf']);
        for (const value of changes(mounted)) {
          await mounted.setProps({ value: value as string });
        }
        expect(commits(mounted)).toEqual(['#7b4dbf']);
      },
      PHASE,
    );

    scenario(
      'Escape commits nothing of a drag that its owner took',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { value: '#ff0000' },
          events: EVENTS,
        });
        await pointer.down(markAt(mounted.container, 25));
        await mounted.setProps({ value: '#80ff00' });
        await keyboard.press('Escape');
        await pointer.up();
        expect(changes(mounted)).toEqual(['#80ff00', '#ff0000']);
        await mounted.setProps({ value: '#ff0000' });
        expect(commits(mounted)).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'black keeps the saturation too, and a gray has its own',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { value: PURPLE, channel: 'saturation' },
        });
        await mounted.setProps({ value: '#000000' });
        expect(mounted.state().channelValue).toBe(60);
        await mounted.setProps({ value: '#808080' });
        expect(mounted.state().channelValue).toBe(0);
      },
      PHASE,
    );

    scenario(
      'the other channels stay exactly, not on their steps',
      async ({ mount, keyboard }) => {
        const mounted = await mount({
          template: page(),
          // 215.3 degrees, 40% and 33.3%: with 33% it would be #543232.
          props: { defaultValue: '#334155' },
          events: EVENTS,
        });
        inputOf(mounted).focus();
        await keyboard.press('Home');
        expect(changes(mounted)).toEqual(['#553333']);
      },
      PHASE,
    );
  });

  group('disabled and read-only', () => {
    scenario(
      'nothing changes it',
      async ({ mount, pointer, keyboard }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, isReadOnly: true },
          events: EVENTS,
        });
        const input = inputOf(mounted);
        expect(input.getAttribute('aria-readonly')).toBe('true');
        input.focus();
        await keyboard.press('ArrowRight');
        await pointer.click(markAt(mounted.container, 50));
        await mounted.setProps({ isReadOnly: false, isDisabled: true });
        expect(input.disabled).toBe(true);
        await pointer.click(markAt(mounted.container, 50));
        expect(mounted.eventNames()).toEqual([]);
        expect(mounted.state().value).toBe(PURPLE);
      },
      PHASE,
    );
  });

  group('what a screen reader hears', () => {
    scenario(
      'the channel is its name, unless there is a label',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE },
        });
        expect(inputOf(mounted).getAttribute('aria-label')).toBe('Hue');
        await mounted.setProps({ channelLabels: { hue: 'Farbton' } });
        expect(inputOf(mounted).getAttribute('aria-label')).toBe('Farbton');
        const labelled = await mount({ template: page({ label: 'Accent' }) });
        expect(inputOf(labelled).hasAttribute('aria-label')).toBe(false);
        expect(inputOf(labelled).getAttribute('aria-labelledby')).toBe(
          labelled.part('label').id,
        );
      },
      PHASE,
    );

    scenario(
      'its number and what the color looks like',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { defaultValue: PURPLE, locale: 'en-US' },
        });
        expect(textOf(mounted)).toBe('264°, purple');
        expect(mounted.part('output').textContent).toBe('264°');
        await mounted.setProps({ channel: 'saturation' });
        expect(textOf(mounted)).toBe('60%, dark vibrant purple');
        await mounted.setProps({ channel: 'red' });
        expect(textOf(mounted)).toBe('122, dark vibrant purple');
        await mounted.setProps({ channel: 'alpha', hasAlpha: true });
        expect(textOf(mounted)).toBe('100%');
      },
      PHASE,
    );

    scenario(
      'the hue of a gray, and a color without its alpha',
      async ({ mount }) => {
        const mounted = await mount({
          template: page(),
          props: { value: PURPLE, hasAlpha: true },
        });
        await mounted.setProps({ value: '#808080' });
        expect(textOf(mounted)).toBe('264°, purple');
        await mounted.setProps({ value: '#7a4dbf00', channel: 'saturation' });
        expect(textOf(mounted)).toBe('60%, dark vibrant purple');
      },
      PHASE,
    );

    scenario(
      'that there is no color',
      async ({ mount }) => {
        const mounted = await mount({ template: page() });
        expect(textOf(mounted)).toBe('No color');
        expect(mounted.part('output').textContent).toBe('No color');
        await mounted.setProps({ emptyLabel: 'Keine Farbe' });
        expect(textOf(mounted)).toBe('Keine Farbe');
      },
      PHASE,
    );

    scenario(
      'a name in your language',
      async ({ mount }) => {
        const asked: unknown[] = [];
        const mounted = await mount({
          template: page(),
          props: {
            defaultValue: PURPLE,
            locale: 'de',
            getColorName: (_color, details) => {
              asked.push(details);
              return 'lila';
            },
          },
        });
        expect(textOf(mounted)).toBe('264°, lila');
        expect(asked.at(-1)).toMatchObject({
          isHueOnly: true,
          alpha: 1,
          locale: 'de',
        });
      },
      PHASE,
    );
  });

  scenario(
    'alone, an agent reads its color and sets it',
    async ({ mount }) => {
      const mounted = await mount({
        template: page(),
        props: { defaultValue: PURPLE },
        events: EVENTS,
      });
      const agent = createAgent();
      const [entry, ...others] = agent
        .snapshot()
        .filter(({ component }) => component.endsWith('slider'));
      expect(others).toEqual([]);
      expect(entry).toMatchObject({ component: 'color-slider', value: PURPLE });
      const { ok } = await agent.act({
        steps: [
          { ref: entry!.ref, action: 'setValue', args: ['rgb(255 0 0)'] },
        ],
      });
      expect(ok).toBe(true);
      expect(commits(mounted)).toEqual(['#ff0000']);
    },
    PHASE,
  );

  scenario(
    'a real screen reader reads the number and the name of the hue',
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
      expect.soft(await screenReader.spoken()).toMatch(/Hue/);
      await screenReader.press('ArrowRight');
      expect.soft(await screenReader.spoken()).toMatch(/265.*purple/);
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
      await pointer.down(markAt(mounted.container, 25));
      await pointer.move(markAt(mounted.container, 50));
      await pointer.move(markAt(mounted.container, 75));
      await pointer.up();
      expect(mounted.state().channelValue).toBe(270);
      expect(mounted.renderCount()).toBe(renders);
    },
    PHASE,
  );
});
