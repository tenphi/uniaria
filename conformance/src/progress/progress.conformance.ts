/**
 * Progress conformance, from the Progress and Meter spec approved by @tenphi
 * on 2026-12-24 (`packages/core/src/components/progress/spec.md`): what it
 * shares with Meter (`./gauge-scenarios.ts`), then an unknown amount, the end,
 * and what is announced: nothing. Phase 57.
 */

import { defineConformance, h } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  PHASE,
  SCREEN_READER,
  attribute,
  bar,
  gaugeScenarios,
  valueText,
} from './gauge-scenarios';
import type { GaugeProps, GaugeState } from './types';

const PARTS = ['root', 'label', 'valueText', 'track', 'fill'];

export const progressConformance = defineConformance<GaugeProps, GaugeState>(
  'progress',
  (suite) => {
    const { scenario, group } = suite;
    gaugeScenarios(suite, {
      component: 'progress',
      role: 'progressbar',
      variable: '--progress-value',
    });

    const marked = (
      mounted: { part(name: string): HTMLElement },
      name: string,
    ) => PARTS.filter((part) => mounted.part(part).hasAttribute(name));

    group('an unknown amount', () => {
      scenario(
        'is what a bar without a value has',
        async ({ mount }) => {
          const mounted = await mount({ template: bar() });
          const root = mounted.part('root');
          expect(root.getAttribute('role')).toBe('progressbar');
          expect(root.hasAttribute('aria-valuenow')).toBe(false);
          expect(root.hasAttribute('aria-valuetext')).toBe(false);
          expect(root.style.getPropertyValue('--progress-value')).toBe('');
          expect(valueText(mounted)).toBe('');
          expect(marked(mounted, 'data-indeterminate')).toEqual(PARTS);
          expect(mounted.state()).toEqual({
            value: null,
            percent: null,
            valueText: '',
            isIndeterminate: true,
            isComplete: false,
          });
        },
        PHASE,
      );

      scenario(
        'becomes known, and unknown again, without a render',
        async ({ mount }) => {
          const mounted = await mount({ template: bar() });
          const root = mounted.part('root');
          const renders = mounted.renderCount();
          await mounted.call('setValue', 40);
          expect(attribute(mounted, 'aria-valuenow')).toBe('40');
          expect(attribute(mounted, 'aria-valuetext')).toBe('40%');
          expect(root.style.getPropertyValue('--progress-value')).toBe('40%');
          expect(marked(mounted, 'data-indeterminate')).toEqual([]);
          await mounted.call('setValue', null);
          expect(root.hasAttribute('aria-valuenow')).toBe(false);
          expect(root.style.getPropertyValue('--progress-value')).toBe('');
          expect(marked(mounted, 'data-indeterminate')).toEqual(PARTS);
          expect(mounted.renderCount()).toBe(renders);
        },
        PHASE,
      );

      scenario(
        'is what a value that is no number counts as',
        async ({ mount }) => {
          const mounted = await mount({
            template: bar(),
            props: { defaultValue: 10 },
          });
          // Nothing loaded of nothing.
          await mounted.call('setValue', 0 / 0);
          expect(attribute(mounted, 'aria-valuenow')).toBeNull();
          expect(mounted.state().isIndeterminate).toBe(true);
        },
        PHASE,
      );

      scenario(
        'can have a text',
        async ({ mount }) => {
          const mounted = await mount({
            template: bar(),
            props: {
              getValueText: (value, { formatted, percent }) =>
                value === null && percent === null && formatted === ''
                  ? 'Waiting'
                  : formatted,
            },
          });
          expect(attribute(mounted, 'aria-valuetext')).toBe('Waiting');
          expect(valueText(mounted)).toBe('Waiting');
          expect(attribute(mounted, 'aria-valuenow')).toBeNull();
        },
        PHASE,
      );
    });

    group('the end', () => {
      scenario(
        'every part says that it is complete',
        async ({ mount }) => {
          const mounted = await mount({
            template: bar(),
            props: { value: 11, maxValue: 12 },
          });
          expect(marked(mounted, 'data-complete')).toEqual([]);
          expect(mounted.state().isComplete).toBe(false);
          await mounted.setProps({ value: 12 });
          expect(marked(mounted, 'data-complete')).toEqual(PARTS);
          expect(mounted.state().isComplete).toBe(true);
        },
        PHASE,
      );

      scenario(
        'a range of nothing is never complete',
        async ({ mount }) => {
          const mounted = await mount({
            template: bar(),
            props: { value: 0, maxValue: 0 },
          });
          expect(mounted.state().isComplete).toBe(false);
          expect(marked(mounted, 'data-complete')).toEqual([]);
        },
        PHASE,
      );
    });

    group('spoken output', () => {
      scenario(
        'reads the name, the bounds and the text, once',
        async ({ mount, spoken }) => {
          await mount({ template: bar(), props: { defaultValue: 37 } });
          const phrases = await spoken();
          expect(phrases).toContain(
            'progressbar, Storage, max value 100, min value 0, current value 37%',
          );
          expect(phrases).not.toContain('37%');
        },
        PHASE,
      );

      scenario(
        'announces nothing as it grows and ends',
        async ({ mount, listen }) => {
          const mounted = await mount({ template: bar() });
          const heard = await listen();
          for (const value of [37, 38, 39, 100]) {
            await mounted.call('setValue', value);
          }
          expect(await heard()).toEqual([]);
        },
        PHASE,
      );

      scenario(
        'a real screen reader says how far it is, and is silent as it grows',
        async ({ mount, screenReader }) => {
          const mounted = await mount({
            template: [
              h('input', { id: 'field', 'aria-label': 'Name' }),
              bar(),
            ],
            props: { defaultValue: 37 },
          });
          const field = mounted.container.querySelector<HTMLElement>('#field')!;
          await screenReader.startFrom(field);
          for (const value of [38, 39, 40, 60, 80, 100]) {
            await mounted.call('setValue', value);
            await new Promise((resolve) => setTimeout(resolve, 700));
          }
          // No key was pressed, so nothing waits for the speech.
          let silence = '';
          for (let asked = 0; asked < 6; asked++) {
            silence += await screenReader.spoken();
            await new Promise((resolve) => setTimeout(resolve, 500));
          }
          expect.soft(silence).not.toMatch(/\d|percent|progress/i);

          await mounted.call('setValue', 37);
          await screenReader.next();
          expect(await screenReader.spoken()).toMatch(
            {
              voiceover: /37% Storage.*progress indicator/,
              nvda: /Storage.*progress bar.*37 percent/,
            }[screenReader.name],
          );
          await mounted.call('setValue', null);
          await screenReader.startFrom(field);
          await screenReader.next();
          expect(await screenReader.spoken()).toMatch(
            {
              voiceover: /Storage indeterminate progress indicator/,
              nvda: /Storage.*busy indicator/,
            }[screenReader.name],
          );
        },
        SCREEN_READER,
      );
    });
  },
);
