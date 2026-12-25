/**
 * Rating conformance, from the spec approved by @tenphi on 2026-12-24
 * (`packages/core/src/components/rating/spec.md`): stars as radios in whole or
 * half steps. Its names, what a value between two radios counts as, the keys,
 * taking the rating back, the image of an average, the preview under the
 * mouse, the form's value, render counts, the agent bridge and spoken output.
 * RadioGroup's own suite covers the group's native name and its refused
 * changes in more depth. Phase 60.
 */

import { createAgent } from '@uniaria/core/agent';
import { defineConformance, h } from '@uniaria/testing';
import type { Mounted, TemplateElement, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import type { RatingProps, RatingState } from './types';

type MountedRating = Mounted<RatingProps, RatingState>;

const PHASE = { phase: 60 } as const;
const SCREEN_READER = { phase: 60, needs: ['screenReader'] } as const;
const EVENTS = ['valueChange', 'focusChange'];
const PARTS = ['root', 'label', 'description', 'error'] as const;

/** Stars 40 pixels wide, side by side. */
const LAYOUT = h(
  'style',
  null,
  `.stars { display: flex; width: 200px }
   .star { position: relative; width: 40px; height: 40px }`,
);

interface StarsOptions {
  readonly count?: number;
  readonly isHalf?: boolean;
  readonly hasClear?: boolean;
  readonly hasInputs?: boolean;
  readonly root?: Readonly<Record<string, string>>;
  readonly input?: Readonly<Record<string, string>>;
}

function stars({
  count = 5,
  isHalf = false,
  hasClear = true,
  hasInputs = true,
  root = {},
  input = {},
}: StarsOptions = {}): TemplateElement {
  const keys = (star: number) => (isHalf ? [star - 0.5, star] : [star]);
  return h(
    'div',
    { part: 'root', ...root },
    h('span', { part: 'label' }, 'Quality'),
    h(
      'div',
      { class: 'stars' },
      ...[1, 2, 3, 4, 5].slice(0, count).map((star) =>
        h(
          'span',
          { part: 'star', 'data-key': String(star), class: 'star' },
          ...(hasInputs
            ? keys(star).map((key) =>
                h('input', {
                  part: 'input',
                  type: 'radio',
                  'data-key': String(key),
                  ...input,
                }),
              )
            : []),
        ),
      ),
    ),
    ...(hasClear ? [h('button', { part: 'clear', type: 'button' }, '×')] : []),
    h('p', { part: 'description' }, 'How was it?'),
    h('p', { part: 'error' }, 'Rate it first.'),
  );
}

const page = (...nodes: readonly TemplateNode[]): readonly TemplateNode[] => [
  LAYOUT,
  ...nodes,
];

const inputs = (mounted: MountedRating) =>
  mounted.parts('input') as HTMLInputElement[];

/** The radio of a value. */
const radio = (mounted: MountedRating, value: number) =>
  inputs(mounted).find(
    (input) => input.getAttribute('data-key') === String(value),
  )!;

/** The value of the checked radio, as the form would get it. */
const checked = (mounted: MountedRating) =>
  inputs(mounted)
    .filter((input) => input.checked)
    .map((input) => input.value);

/** How much of each star is lit. */
const fills = (mounted: MountedRating) =>
  mounted
    .parts('star')
    .map((star) => star.style.getPropertyValue('--rating-fill'));

/** The stars with an attribute, counted from 1. */
const starsWith = (mounted: MountedRating, attribute: string) =>
  mounted
    .parts('star')
    .flatMap((star, index) =>
      star.hasAttribute(attribute) ? [index + 1] : [],
    );

const changes = (mounted: MountedRating) =>
  mounted.events
    .filter((event) => event.name === 'valueChange')
    .map((event) => event.detail);

const focused = () =>
  document.activeElement?.getAttribute('data-key') ??
  document.activeElement?.id;

const marked = (mounted: MountedRating, name: string) =>
  PARTS.filter((part) => mounted.part(part).hasAttribute(name));

export const ratingConformance = defineConformance<RatingProps, RatingState>(
  'rating',
  ({ scenario, group }) => {
    group('anatomy', () => {
      scenario(
        'a group of radios, each named by its rating',
        async ({ mount }) => {
          const mounted = await mount({ template: page(stars()) });
          const root = mounted.part('root');
          expect(root.getAttribute('role')).toBe('radiogroup');
          expect(root.getAttribute('aria-labelledby')).toBe(
            mounted.part('label').id,
          );
          expect(root.getAttribute('aria-describedby')).toBe(
            mounted.part('description').id,
          );
          expect(
            inputs(mounted).map((input) => input.getAttribute('aria-label')),
          ).toEqual(['1 star', '2 stars', '3 stars', '4 stars', '5 stars']);
          expect(inputs(mounted).map((input) => input.value)).toEqual([
            '1',
            '2',
            '3',
            '4',
            '5',
          ]);
          expect(new Set(inputs(mounted).map((input) => input.name)).size).toBe(
            1,
          );
          expect(mounted.state()).toEqual({
            value: null,
            previewValue: null,
            valueText: 'No rating',
            isDisabled: false,
            isReadOnly: false,
            isRequired: false,
            isInvalid: false,
            isErrorShown: false,
            isFocusWithin: false,
            isFocusVisible: false,
          });
          expect(marked(mounted, 'data-empty')).toEqual(PARTS);
        },
        PHASE,
      );

      scenario(
        'half stars have two radios each, side by side',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars({ isHalf: true })),
            props: { step: 0.5, defaultValue: 3.5 },
          });
          expect(
            inputs(mounted).map((input) => input.getAttribute('aria-label')),
          ).toEqual([
            '0.5 stars',
            '1 star',
            '1.5 stars',
            '2 stars',
            '2.5 stars',
            '3 stars',
            '3.5 stars',
            '4 stars',
            '4.5 stars',
            '5 stars',
          ]);
          expect(fills(mounted)).toEqual(['1', '1', '1', '0.5', '0']);
          expect(starsWith(mounted, 'data-filled')).toEqual([1, 2, 3]);
          const star = mounted.parts('star')[2]!.getBoundingClientRect();
          const lower = radio(mounted, 2.5).getBoundingClientRect();
          const higher = radio(mounted, 3).getBoundingClientRect();
          expect([lower.left, lower.right, lower.height]).toEqual([
            star.left,
            star.left + 20,
            star.height,
          ]);
          expect([higher.left, higher.right]).toEqual([
            star.left + 20,
            star.right,
          ]);
        },
        PHASE,
      );

      scenario(
        'right to left, the first half is the right one',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(h('div', { dir: 'rtl' }, stars({ isHalf: true }))),
            props: { step: 0.5 },
          });
          const star = mounted.parts('star')[0]!.getBoundingClientRect();
          const lower = radio(mounted, 0.5).getBoundingClientRect();
          expect([lower.left, lower.right]).toEqual([
            star.left + 20,
            star.right,
          ]);
        },
        PHASE,
      );

      scenario(
        'each radio lies invisibly over its star',
        async ({ mount }) => {
          const mounted = await mount({ template: page(stars()) });
          const input = radio(mounted, 2);
          const star = mounted.parts('star')[1]!;
          expect(getComputedStyle(input).opacity).toBe('0');
          const [over, under] = [input, star].map((element) =>
            element.getBoundingClientRect(),
          );
          expect([over!.x, over!.y, over!.width, over!.height]).toEqual([
            under!.x,
            under!.y,
            under!.width,
            under!.height,
          ]);
        },
        PHASE,
      );

      scenario(
        "a radio's own inline style wins",
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(stars({ input: { style: 'opacity: 0.5' } })),
          });
          expect(radio(mounted, 2).style.opacity).toBe('0.5');
          await pointer.click(mounted.parts('star')[1]!);
          expect(radio(mounted, 2).style.opacity).toBe('0.5');
          expect(radio(mounted, 2).style.position).toBe('absolute');
        },
        PHASE,
      );

      scenario(
        'the texts can be in any language',
        async ({ mount }) => {
          const words: Partial<Record<Intl.LDMLPluralRule, string>> = {
            one: 'Stern',
          };
          const rules = new Intl.PluralRules('de');
          const mounted = await mount({
            template: page(stars({ isHalf: true })),
            props: {
              step: 0.5,
              locale: 'de-DE',
              getValueText: (value, { formatted, maxValue, isReadOnly }) => {
                if (value === null) return 'Keine Bewertung';
                if (isReadOnly) return `${formatted} von ${maxValue} Sternen`;
                return `${formatted} ${words[rules.select(value)] ?? 'Sterne'}`;
              },
            },
          });
          const label = (value: number) =>
            radio(mounted, value).getAttribute('aria-label');
          expect([label(1), label(1.5)]).toEqual(['1 Stern', '1,5 Sterne']);
          expect(mounted.state().valueText).toBe('Keine Bewertung');
          await mounted.setProps({ isReadOnly: true, value: 4.2 });
          expect(mounted.part('root').getAttribute('aria-label')).toBe(
            '4,2 von 5 Sternen',
          );
        },
        PHASE,
      );
    });

    group('selection', () => {
      scenario(
        'a press on a star selects it and reports a number',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(stars()),
            events: EVENTS,
          });
          await pointer.click(mounted.parts('star')[3]!);
          expect(changes(mounted)).toEqual([4]);
          expect(checked(mounted)).toEqual(['4']);
          expect(mounted.state().value).toBe(4);
          expect(mounted.state().valueText).toBe('4 stars');
          expect(marked(mounted, 'data-empty')).toEqual([]);
          // Pressing it again changes nothing.
          await pointer.click(mounted.parts('star')[3]!);
          expect(changes(mounted)).toEqual([4]);
          expect(checked(mounted)).toEqual(['4']);
        },
        PHASE,
      );

      scenario(
        'the mouse previews and picks each half of a star',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(stars({ isHalf: true })),
            props: { step: 0.5 },
            events: EVENTS,
          });
          await pointer.move(radio(mounted, 2.5));
          expect(mounted.state().previewValue).toBe(2.5);
          expect(fills(mounted)).toEqual(['1', '1', '0.5', '0', '0']);
          await pointer.click(radio(mounted, 2.5));
          expect(changes(mounted)).toEqual([2.5]);
          expect(checked(mounted)).toEqual(['2.5']);
          await pointer.click(radio(mounted, 3));
          expect(changes(mounted)).toEqual([2.5, 3]);
          expect(checked(mounted)).toEqual(['3']);
        },
        PHASE,
      );

      scenario(
        'maxValue says how many stars there are',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(stars({ count: 3 })),
            props: { maxValue: 3, defaultValue: 9 },
            events: EVENTS,
          });
          expect(mounted.state().value).toBe(3);
          expect(checked(mounted)).toEqual(['3']);
          radio(mounted, 3).focus();
          await keyboard.press('ArrowRight');
          expect(changes(mounted)).toEqual([1]);
          await mounted.setProps({ value: 2.5, isReadOnly: true });
          expect(mounted.part('root').getAttribute('aria-label')).toBe(
            '2.5 out of 3 stars',
          );
          expect(fills(mounted)).toEqual(['1', '1', '0.5']);
        },
        PHASE,
      );

      scenario(
        'a star drawn over its radio still takes the press',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(
              h(
                'style',
                null,
                `.star::after { content: ''; position: absolute; inset: 0;
                   background: gold; clip-path: circle(50%) }`,
              ),
              stars(),
            ),
            events: EVENTS,
          });
          const star = mounted.parts('star')[2]!;
          await pointer.move(star);
          expect(mounted.state().previewValue).toBe(3);
          await pointer.click(star);
          expect(changes(mounted)).toEqual([3]);
        },
        PHASE,
      );

      scenario(
        'a press focuses the radio in every browser, without a focus ring',
        async ({ mount, pointer }) => {
          const mounted = await mount({ template: page(stars()) });
          await pointer.click(mounted.parts('star')[1]!);
          expect(focused()).toBe('2');
          expect(starsWith(mounted, 'data-focused')).toEqual([2]);
          expect(starsWith(mounted, 'data-focus-visible')).toEqual([]);
          expect(mounted.state().isFocusWithin).toBe(true);
          expect(mounted.state().isFocusVisible).toBe(false);
        },
        PHASE,
      );

      scenario(
        'a mouse released over a star it was not pressed on does nothing',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(h('input', { id: 'before' }), stars()),
            props: { defaultValue: 1 },
            events: EVENTS,
          });
          // Text selected in the field, and let go over the stars.
          await pointer.down(mounted.container.querySelector('#before')!);
          await pointer.move(radio(mounted, 3));
          await pointer.up();
          expect(focused()).toBe('before');
          // From one star to another.
          await pointer.down(radio(mounted, 2));
          await pointer.move(radio(mounted, 4));
          await pointer.up();
          expect(focused()).not.toBe('4');
          expect(changes(mounted)).toEqual([]);
          expect(checked(mounted)).toEqual(['1']);
        },
        PHASE,
      );

      scenario(
        "something of the page's over the stars takes the press",
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(
              h(
                'style',
                null,
                `.header { position: sticky; top: 0; z-index: 1; height: 60px }
                 .under { margin-top: -60px }`,
              ),
              h('div', { class: 'header' }),
              h('div', { class: 'under' }, stars()),
            ),
            events: EVENTS,
          });
          await pointer.click(radio(mounted, 3));
          expect(changes(mounted)).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a tap picks a star, and previews nothing',
        async ({ mount, touch }) => {
          const mounted = await mount({
            template: page(stars()),
            events: EVENTS,
          });
          await touch.tap(mounted.parts('star')[2]!);
          expect(changes(mounted)).toEqual([3]);
          expect(mounted.state().previewValue).toBeNull();
        },
        { phase: 60, needs: ['touch'] },
      );

      scenario(
        'controlled: a press reports the request, and the stars stay until it is taken',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { value: 2 },
            events: EVENTS,
          });
          await pointer.click(mounted.parts('star')[4]!);
          expect(changes(mounted)).toEqual([5]);
          await expect.poll(() => checked(mounted)).toEqual(['2']);
          expect(mounted.state().value).toBe(2);
          await mounted.setProps({ value: 5 });
          expect(checked(mounted)).toEqual(['5']);
        },
        PHASE,
      );

      scenario(
        'an average counts as the nearest star, and halfway as the higher one',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { value: 4.2 },
            events: EVENTS,
          });
          expect(checked(mounted)).toEqual(['4']);
          expect(fills(mounted)).toEqual(['1', '1', '1', '1', '0']);
          expect(mounted.state().value).toBe(4);
          expect(
            inputs(mounted).map((input) => input.getAttribute('tabindex')),
          ).toEqual(['-1', '-1', '-1', '0', '-1']);
          for (const [value, shown] of [
            [3.5, 4],
            [3.49, 3],
            [0.2, 1],
            [9, 5],
            [0, null],
            [-2, null],
          ] as const) {
            await mounted.setProps({ value });
            expect(mounted.state().value, String(value)).toBe(shown);
          }
          expect(changes(mounted)).toEqual([]);
        },
        PHASE,
      );
    });

    group('the keyboard', () => {
      scenario(
        'Tab enters at the first star or at the chosen one, and leaves',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(
              h('input', { id: 'before' }),
              stars(),
              h('input', { id: 'after' }),
            ),
          });
          const before = () =>
            mounted.container.querySelector<HTMLElement>('#before')!.focus();
          before();
          await keyboard.press('Tab');
          expect(focused()).toBe('1');
          await mounted.setProps({ value: 3 });
          before();
          await keyboard.press('Tab');
          expect(focused()).toBe('3');
          expect(starsWith(mounted, 'data-focus-visible')).toEqual([3]);
          // Past the clear button, which the keyboard doesn't need.
          await keyboard.press('Tab');
          expect(focused()).toBe('after');
        },
        PHASE,
      );

      scenario(
        'arrows select the next star or half, and wrap',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(stars({ isHalf: true })),
            props: { step: 0.5, defaultValue: 4 },
            events: EVENTS,
          });
          radio(mounted, 4).focus();
          for (const key of [
            'ArrowRight',
            'ArrowUp',
            'ArrowRight',
            'ArrowDown',
            'ArrowRight',
            'ArrowLeft',
          ]) {
            await keyboard.press(key);
          }
          expect(changes(mounted)).toEqual([4.5, 4, 4.5, 5, 0.5, 5]);
          expect(focused()).toBe('5');
        },
        PHASE,
      );

      for (const step of [1, 0.5] as const) {
        scenario(
          `right to left, Left and Right swap, in steps of ${step}`,
          async ({ mount, keyboard }) => {
            const mounted = await mount({
              template: page(
                h('div', { dir: 'rtl' }, stars({ isHalf: step === 0.5 })),
              ),
              props: { step, defaultValue: 2 },
              events: EVENTS,
            });
            radio(mounted, 2).focus();
            await keyboard.press('ArrowLeft');
            await keyboard.press('ArrowRight');
            await keyboard.press('ArrowDown');
            expect(changes(mounted)).toEqual([2 + step, 2, 2 + step]);
          },
          PHASE,
        );
      }

      scenario(
        'Space selects the star in focus',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(stars()),
            events: EVENTS,
          });
          radio(mounted, 1).focus();
          await keyboard.press('Space');
          expect(changes(mounted)).toEqual([1]);
        },
        PHASE,
      );
    });

    group('taking it back', () => {
      scenario(
        'the clear button empties the rating and moves focus to the stars',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { defaultValue: 3 },
            events: EVENTS,
          });
          const clear = mounted.part('clear');
          expect(clear.getAttribute('aria-label')).toBe('Clear');
          expect(clear.getAttribute('tabindex')).toBe('-1');
          expect(clear.hidden).toBe(false);
          await pointer.click(clear);
          expect(changes(mounted)).toEqual([null]);
          expect(checked(mounted)).toEqual([]);
          expect(fills(mounted)).toEqual(['0', '0', '0', '0', '0']);
          expect(clear.hidden).toBe(true);
          await expect.poll(focused).toBe('1');
        },
        PHASE,
      );

      scenario(
        'Backspace and Delete do the same, and say so',
        async ({ mount, keyboard, listen }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { defaultValue: 3 },
            events: EVENTS,
          });
          const heard = await listen();
          radio(mounted, 3).focus();
          await keyboard.press('Backspace');
          expect(changes(mounted)).toEqual([null]);
          expect(focused()).toBe('3');
          await expect.poll(heard).toEqual(['polite: No rating']);
          await keyboard.press('Space');
          await keyboard.press('Delete');
          expect(changes(mounted)).toEqual([null, 3, null]);
        },
        PHASE,
      );

      scenario(
        'without the button, the keys do nothing',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(stars({ hasClear: false })),
            props: { defaultValue: 3 },
            events: EVENTS,
          });
          radio(mounted, 3).focus();
          await keyboard.press('Backspace');
          await keyboard.press('Delete');
          expect(changes(mounted)).toEqual([]);
          expect(checked(mounted)).toEqual(['3']);
        },
        PHASE,
      );

      scenario(
        'a consumer can refuse, and nothing is announced',
        async ({ mount, keyboard, listen }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { value: 3 },
            events: EVENTS,
          });
          const heard = await listen();
          radio(mounted, 3).focus();
          await keyboard.press('Backspace');
          expect(changes(mounted)).toEqual([null]);
          expect(checked(mounted)).toEqual(['3']);
          // Another rating from the app: the request is over, and the app
          // empties it later for a reason of its own.
          await mounted.setProps({ value: 2 });
          await mounted.setProps({ value: null });
          await new Promise((resolve) => setTimeout(resolve, 300));
          expect(await heard()).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a consumer that takes the change later: it is announced then',
        async ({ mount, keyboard, listen }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { value: 3 },
            events: EVENTS,
          });
          const heard = await listen();
          radio(mounted, 3).focus();
          await keyboard.press('Backspace');
          expect(changes(mounted)).toEqual([null]);
          // It saves first.
          await new Promise((resolve) => setTimeout(resolve, 100));
          expect(await heard()).toEqual([]);
          await mounted.setProps({ value: null });
          await expect.poll(heard).toEqual(['polite: No rating']);
        },
        PHASE,
      );

      scenario(
        'Tab leaves the stars after the rating is gone too',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(
              h('input', { id: 'before' }),
              stars(),
              h('input', { id: 'after' }),
            ),
            events: EVENTS,
          });
          for (const [isBackward, next] of [
            [false, 'after'],
            [true, 'before'],
          ] as const) {
            mounted.container.querySelector<HTMLElement>('#before')!.focus();
            await keyboard.press('Tab');
            expect(focused()).toBe('1');
            await keyboard.press('ArrowRight');
            await keyboard.press('ArrowRight');
            await keyboard.press('Backspace');
            expect(focused()).toBe('3');
            expect(checked(mounted)).toEqual([]);
            await keyboard.tab({ isBackward });
            expect(focused()).toBe(next);
          }
        },
        PHASE,
      );

      scenario(
        'there is nothing to clear while disabled',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { defaultValue: 3, isDisabled: true, clearLabel: 'Löschen' },
          });
          expect(mounted.part('clear').hidden).toBe(true);
          expect(mounted.part('clear').getAttribute('aria-label')).toBe(
            'Löschen',
          );
          expect(mounted.part('root').getAttribute('role')).toBe('radiogroup');
          expect(mounted.part('root').getAttribute('aria-disabled')).toBe(
            'true',
          );
          expect(inputs(mounted).every((input) => input.disabled)).toBe(true);
          expect(checked(mounted)).toEqual(['3']);
        },
        PHASE,
      );
    });

    group('read-only', () => {
      scenario(
        'is one image with a name, which nothing can change',
        async ({ mount, keyboard }) => {
          const mounted = await mount({
            template: page(
              h('input', { id: 'before' }),
              stars(),
              h('input', { id: 'after' }),
            ),
            props: { value: 4.2, isReadOnly: true, isRequired: true },
          });
          const root = mounted.part('root');
          expect(root.getAttribute('role')).toBe('img');
          expect(root.getAttribute('aria-label')).toBe('4.2 out of 5 stars');
          expect(root.getAttribute('aria-labelledby')).toBe(
            `${mounted.part('label').id} ${root.id}`,
          );
          expect(root.hasAttribute('aria-required')).toBe(false);
          expect(fills(mounted)).toEqual(['1', '1', '1', '1', '0.2']);
          expect(marked(mounted, 'data-readonly')).toEqual(PARTS);
          expect(mounted.state().value).toBe(4.2);
          expect(mounted.state().valueText).toBe('4.2 out of 5 stars');
          for (const input of inputs(mounted)) {
            expect(input.disabled).toBe(true);
            expect(input.hidden).toBe(true);
            expect(getComputedStyle(input).display).toBe('none');
          }
          expect(mounted.part('clear').hidden).toBe(true);
          mounted.container.querySelector<HTMLElement>('#before')!.focus();
          await keyboard.press('Tab');
          expect(focused()).toBe('after');
        },
        PHASE,
      );

      scenario(
        'read-only once it is rated: no star keeps the look of the focus',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars(), h('input', { id: 'after' })),
            props: { value: 3 },
          });
          radio(mounted, 3).focus();
          expect(starsWith(mounted, 'data-focused')).toEqual([3]);
          await mounted.setProps({ isReadOnly: true });
          mounted.container.querySelector<HTMLElement>('#after')!.focus();
          await expect
            .poll(() => starsWith(mounted, 'data-focused'))
            .toEqual([]);
          await mounted.setProps({ isReadOnly: false });
          expect(starsWith(mounted, 'data-focused')).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'needs no radios',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars({ hasInputs: false, hasClear: false })),
            props: { value: 2.75, isReadOnly: true },
          });
          expect(fills(mounted)).toEqual(['1', '1', '0.75', '0', '0']);
        },
        PHASE,
      );

      scenario(
        'says that there is no rating',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { isReadOnly: true },
          });
          expect(mounted.part('root').getAttribute('aria-label')).toBe(
            'No rating',
          );
        },
        PHASE,
      );
    });

    group('the preview', () => {
      scenario(
        'the stars fill up to the one under the mouse, without a render',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { defaultValue: 2 },
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          await pointer.move(mounted.parts('star')[3]!);
          expect(fills(mounted)).toEqual(['1', '1', '1', '1', '0']);
          expect(starsWith(mounted, 'data-filled')).toEqual([1, 2, 3, 4]);
          expect(marked(mounted, 'data-previewing')).toEqual(PARTS);
          expect(mounted.state().previewValue).toBe(4);
          expect(mounted.state().value).toBe(2);
          await pointer.move(mounted.parts('star')[0]!);
          expect(fills(mounted)).toEqual(['1', '0', '0', '0', '0']);
          await pointer.moveOutside(mounted.part('root'));
          expect(fills(mounted)).toEqual(['1', '1', '0', '0', '0']);
          expect(marked(mounted, 'data-previewing')).toEqual([]);
          expect(changes(mounted)).toEqual([]);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'a key ends it, so the stars show what the key picked',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { defaultValue: 2 },
          });
          await pointer.move(mounted.parts('star')[4]!);
          expect(mounted.state().previewValue).toBe(5);
          radio(mounted, 2).focus();
          await keyboard.press('ArrowRight');
          expect(mounted.state().previewValue).toBeNull();
          expect(fills(mounted)).toEqual(['1', '1', '1', '0', '0']);
        },
        PHASE,
      );

      scenario(
        'there is none while disabled or read-only',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { value: 2, isDisabled: true },
          });
          await pointer.move(mounted.parts('star')[3]!);
          expect(mounted.state().previewValue).toBeNull();
          await mounted.setProps({ isDisabled: false, isReadOnly: true });
          await pointer.move(mounted.parts('star')[4]!);
          expect(mounted.state().previewValue).toBeNull();
          expect(fills(mounted)).toEqual(['1', '1', '0', '0', '0']);
        },
        PHASE,
      );
    });

    group('in a form', () => {
      scenario(
        'the form gets the number, nothing when not rated, and the default at a reset',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: page(
              h(
                'form',
                { id: 'form' },
                stars({ isHalf: true }),
                h('button', { type: 'reset', id: 'reset' }, 'Reset'),
              ),
            ),
            props: { name: 'quality', step: 0.5, defaultValue: 3.5 },
            events: EVENTS,
          });
          const form =
            mounted.container.querySelector<HTMLFormElement>('#form')!;
          const sent = () => new FormData(form).getAll('quality');
          expect(sent()).toEqual(['3.5']);
          await pointer.click(mounted.part('clear'));
          expect(sent()).toEqual([]);
          await pointer.click(
            mounted.container.querySelector<HTMLElement>('#reset')!,
          );
          await expect.poll(sent).toEqual(['3.5']);
          expect(changes(mounted)).toEqual([null, 3.5]);
          await mounted.setProps({ isReadOnly: true });
          expect(sent()).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'an average submits the star it counts as',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(h('form', { id: 'form' }, stars())),
            props: { name: 'quality', value: 4.2 },
          });
          const form =
            mounted.container.querySelector<HTMLFormElement>('#form')!;
          expect(new FormData(form).getAll('quality')).toEqual(['4']);
        },
        PHASE,
      );

      scenario(
        'required and invalid are the group’s, and the error is every radio’s',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { isRequired: true, isInvalid: true },
          });
          const root = mounted.part('root');
          expect(root.getAttribute('aria-required')).toBe('true');
          expect(root.getAttribute('aria-invalid')).toBe('true');
          for (const input of inputs(mounted)) {
            expect(input.getAttribute('aria-describedby')).toBe(
              mounted.part('error').id,
            );
          }
        },
        PHASE,
      );
    });

    group('rendering', () => {
      scenario(
        'picking a star and taking it back render nothing',
        async ({ mount, pointer, keyboard }) => {
          const mounted = await mount({
            template: page(stars()),
            events: EVENTS,
          });
          const renders = mounted.renderCount();
          await pointer.click(mounted.parts('star')[2]!);
          await keyboard.press('ArrowRight');
          await keyboard.press('Backspace');
          expect(changes(mounted)).toEqual([3, 4, null]);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );
    });

    group('the agent bridge', () => {
      scenario(
        'an agent reads the rating, picks one and takes it back',
        async ({ mount }) => {
          const mounted = await mount({
            template: page(stars()),
            props: { defaultValue: 2 },
            events: EVENTS,
          });
          const read = () =>
            createAgent()
              .snapshot()
              .filter(
                (each) => each.component === 'rating' && !each.offPage,
              )[0]!;
          const act = (action: string, ...args: unknown[]) =>
            createAgent().act({
              steps: [{ ref: read().ref, action, args }],
            } as never);
          expect(read()).toMatchObject({
            label: 'Quality',
            value: 2,
            max: 5,
          });
          await act('setValue', 4);
          expect(changes(mounted)).toEqual([4]);
          // No star of this one is a half.
          await act('setValue', 3.5);
          expect(changes(mounted)).toEqual([4]);
          await act('clear');
          expect(changes(mounted)).toEqual([4, null]);
          await mounted.setProps({ isReadOnly: true });
          expect(read().actions ?? []).toEqual([]);
        },
        PHASE,
      );
    });

    group('spoken output', () => {
      scenario(
        'reads the group and each star with its place',
        async ({ mount, spoken }) => {
          await mount({ template: page(stars()) });
          const phrases = await spoken();
          expect(phrases).toContain('radiogroup, Quality, How was it?');
          expect(phrases).toContain(
            'radio, 1 star, not checked, position 1, set size 5',
          );
          expect(phrases).toContain(
            'radio, 5 stars, not checked, position 5, set size 5',
          );
        },
        PHASE,
      );

      scenario(
        'reads an average as one image',
        async ({ mount, spoken }) => {
          await mount({
            template: page(stars()),
            props: { value: 4.2, isReadOnly: true },
          });
          const phrases = await spoken();
          expect(phrases).toContain(
            'image, Quality 4.2 out of 5 stars, How was it?',
          );
          expect(phrases.join(' ')).not.toContain('radio');
        },
        PHASE,
      );

      scenario(
        'a real screen reader reads the stars, their change and that it is gone',
        async ({ mount, screenReader }) => {
          const heard = {
            voiceover: {
              first: /1 star radio button, 1 of 5 Quality.*radio group/,
              next: /2 stars selected radio button, 2 of 5/,
            },
            nvda: {
              first: /Quality, grouping/,
              next: /2 stars, radio button, checked, 2 of 5/,
            },
          }[screenReader.name];
          const mounted = await mount({
            template: page(
              h('input', { id: 'before', 'aria-label': 'Before' }),
              stars(),
            ),
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#before')!,
          );
          await screenReader.press('Tab');
          expect.soft(await screenReader.spoken()).toMatch(heard.first);
          await screenReader.press('ArrowRight');
          expect.soft(await screenReader.spoken()).toMatch(heard.next);
          await screenReader.press('Backspace');
          await expect
            .poll(() => screenReader.spoken(), { timeout: 5000 })
            .toMatch(/No rating/);
        },
        SCREEN_READER,
      );

      scenario(
        'a real screen reader reads an average in one stop',
        async ({ mount, screenReader }) => {
          const mounted = await mount({
            template: page(
              h('input', { id: 'before', 'aria-label': 'Before' }),
              stars(),
            ),
            props: { value: 4.2, isReadOnly: true },
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#before')!,
          );
          await screenReader.next();
          expect(await screenReader.spoken()).toMatch(
            {
              voiceover: /Quality 4\.2 out of 5 stars.*image/,
              nvda: /graphic.*Quality 4\.2 out of 5 stars/,
            }[screenReader.name],
          );
        },
        SCREEN_READER,
      );
    });
  },
);
