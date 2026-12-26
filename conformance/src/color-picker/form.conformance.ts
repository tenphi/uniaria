/**
 * ColorPicker, ColorField, ColorSwatchGroup and ColorChannelField in UniAria's
 * Form, from the spec approved by the coordinating session, delegated by
 * @tenphi on 2026-12-24
 * (`packages/core/src/components/color-picker/spec.md`, Forms).
 */

import { defineConformance, h, nested, partSelector } from '@uniaria/testing';
import type { Mounted, TemplateNode } from '@uniaria/testing';
import { expect } from 'vitest';

import { SLIDER_LAYOUT, sliderIn } from '../color-slider/markup';
import {
  radioOf,
  SWATCH_LAYOUT,
  SWATCHES,
  swatchesRoot,
} from '../color-swatch-group/markup';
import type { FormProps, FormState, FormValues } from '../form/types';

type MountedForm = Mounted<FormProps, FormState>;

const PURPLE = '#7a4dbf';
const RED = '#ff0000';
/** Refuses red. */
const validate = (value: unknown) => (value === RED ? 'No red' : null);

const HUE = sliderIn('hue', { channel: 'hue' });
const ERROR = h('p', { part: 'error' }, h('span', { part: 'errorText' }));
const HIDDEN = h('input', { part: 'hiddenInput', type: 'hidden' });

const form = (...fields: TemplateNode[]) => [
  SLIDER_LAYOUT,
  SWATCH_LAYOUT,
  h(
    'form',
    { part: 'root', 'aria-label': 'Theme' },
    ...fields,
    h('button', { type: 'submit', id: 'send' }, 'Send'),
  ),
];
const picker = (
  props: Readonly<Record<string, unknown>>,
  ...content: TemplateNode[]
) =>
  nested(
    'color-picker',
    { name: 'accent', ...props },
    h(
      'div',
      { part: 'root' },
      h('span', { part: 'label' }, 'Accent color'),
      ...content,
      ERROR,
      HIDDEN,
    ),
  );
const POPUP = [
  h('button', { part: 'trigger', type: 'button' }, 'Open'),
  h('div', { part: 'popover', style: 'margin: 0' }, HUE),
];
/** A ColorField or a ColorChannelField. */
const text = (component: string, props: Readonly<Record<string, unknown>>) =>
  nested(
    component,
    props,
    h(
      'div',
      { part: 'root' },
      h('label', { part: 'label' }, component),
      h('input', { part: 'input' }),
      ERROR,
      HIDDEN,
    ),
  );

const partOf = (mounted: MountedForm, component: string, name: string) =>
  mounted.container.querySelector<HTMLElement>(partSelector(component, name))!;
const errorOf = (mounted: MountedForm, component: string) =>
  partOf(mounted, component, 'errorText').textContent;
const find = (mounted: MountedForm, selector: string) =>
  mounted.container.querySelector<HTMLElement>(selector)!;
/** Types over what is there. */
const type = (input: HTMLElement, value: string) => {
  input.focus();
  (input as HTMLInputElement).select();
  document.execCommand('insertText', false, value);
};
const submissions = () => {
  const calls: FormValues[] = [];
  return {
    calls,
    handleSubmit: (values: FormValues) => void calls.push(values),
  };
};

export const colorPickerFormConformance = defineConformance<
  FormProps,
  FormState
>(
  'form',
  ({ scenario, group }) => {
    group('color picker', () => {
      scenario(
        'a required one without a color fails the submit, and its trigger gets the focus',
        async ({ mount, pointer }) => {
          const { calls, handleSubmit } = submissions();
          const mounted = await mount({
            template: form(
              picker(
                {
                  isRequired: true,
                  validationMessages: { valueMissing: 'Choose a color' },
                },
                ...POPUP,
              ),
            ),
            props: { handleSubmit },
          });
          await pointer.click(find(mounted, '#send'));
          await expect
            .poll(() => errorOf(mounted, 'color-picker'))
            .toBe('Choose a color');
          await expect
            .poll(() => document.activeElement)
            .toBe(partOf(mounted, 'color-picker', 'trigger'));
          expect(calls).toEqual([]);
          await mounted.call('setValue', 'accent', PURPLE);
          await pointer.click(find(mounted, '#send'));
          await expect.poll(() => calls).toEqual([{ accent: PURPLE }]);
        },
        { phase: 72 },
      );

      scenario(
        'inline the first control gets the focus',
        async ({ mount, pointer }) => {
          const mounted = await mount({
            template: form(picker({ isRequired: true }, HUE)),
          });
          await pointer.click(find(mounted, '#send'));
          await expect
            .poll(() => document.activeElement)
            .toBe(find(mounted, '.hue input'));
        },
        { phase: 71 },
      );

      scenario(
        'is checked when focus leaves it, and its popover is a part of it',
        async ({ mount, keyboard }) => {
          const [trigger, ...popup] = POPUP;
          const mounted = await mount({
            template: form(
              nested(
                'color-picker',
                { name: 'accent', defaultValue: PURPLE, validate },
                h(
                  'div',
                  null,
                  h(
                    'div',
                    { part: 'root' },
                    h('span', { part: 'label' }, 'Accent color'),
                    trigger!,
                    ERROR,
                    HIDDEN,
                  ),
                  // Beside the root, as in a portal.
                  ...popup,
                ),
              ),
            ),
          });
          const popover = find(mounted, '.hue').closest<HTMLElement>(
            '[popover]',
          )!;
          const isOpen = () => popover.matches(':popover-open');
          partOf(mounted, 'color-picker', 'trigger').focus();
          await mounted.call('setValue', 'accent', RED);
          await keyboard.press('Enter');
          await expect.poll(isOpen).toBe(true);
          await keyboard.tab();
          expect(document.activeElement).toBe(find(mounted, '.hue input'));
          await keyboard.press('Escape');
          await expect.poll(isOpen).toBe(false);
          // Long enough for a check that must not run.
          await new Promise((resolve) => setTimeout(resolve, 100));
          expect(errorOf(mounted, 'color-picker')).toBe('');
          find(mounted, '#send').focus();
          await expect
            .poll(() => errorOf(mounted, 'color-picker'))
            .toBe('No red');
        },
        { phase: 72 },
      );
    });

    for (const [component, props, red, other, color, phase] of [
      ['color-field', {}, 'f00', '0f0', '#00ff00', 73],
      ['color-channel-field', { channel: 'red' }, '255', '1', '#010000', 76],
    ] as const) {
      scenario(
        `a ${component} is checked when focus leaves it, and a submit takes what is typed`,
        async ({ mount }) => {
          const { calls, handleSubmit } = submissions();
          const mounted = await mount({
            template: form(
              text(component, {
                name: 'accent',
                defaultValue: '#000000',
                validate,
                ...props,
              }),
            ),
            props: { handleSubmit },
          });
          const input = partOf(mounted, component, 'input');
          type(input, red);
          expect(errorOf(mounted, component)).toBe('');
          find(mounted, '#send').focus();
          await expect.poll(() => errorOf(mounted, component)).toBe('No red');
          type(input, other);
          (find(mounted, 'form') as HTMLFormElement).requestSubmit();
          await expect.poll(() => calls).toEqual([{ accent: color }]);
        },
        { phase },
      );
    }

    scenario(
      'swatches alone are checked with each change',
      async ({ mount, pointer }) => {
        const mounted = await mount({
          template: form(
            nested(
              'color-swatch-group',
              { name: 'accent', items: SWATCHES, validate },
              h('div', { part: 'root' }, ...swatchesRoot().children, ERROR),
            ),
          ),
        });
        await pointer.click(radioOf(mounted.container, RED));
        await expect
          .poll(() => errorOf(mounted, 'color-swatch-group'))
          .toBe('No red');
        await pointer.click(radioOf(mounted.container, PURPLE));
        await expect
          .poll(() => errorOf(mounted, 'color-swatch-group'))
          .toBe('');
      },
      { phase: 74 },
    );
  },
  // They wait for ColorPicker's phases, whatever Form's is.
  { phaseOf: 'color-picker' },
);
