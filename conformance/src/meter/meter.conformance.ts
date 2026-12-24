/**
 * Meter conformance, from the Progress and Meter spec approved by @tenphi on
 * 2026-12-24 (`packages/core/src/components/progress/spec.md`): what it shares
 * with Progress (`../progress/gauge-scenarios.ts`), and that it always has a
 * value and is never complete. Phase 57.
 */

import { defineConformance, h } from '@uniaria/testing';
import { expect } from 'vitest';

import {
  PHASE,
  SCREEN_READER,
  attribute,
  bar,
  gaugeScenarios,
} from '../progress/gauge-scenarios';
import type { GaugeProps, GaugeState } from '../progress/types';

export const meterConformance = defineConformance<GaugeProps, GaugeState>(
  'meter',
  (suite) => {
    const { scenario, group } = suite;
    gaugeScenarios(suite, {
      component: 'meter',
      role: 'meter',
      variable: '--meter-value',
    });

    group('always a value', () => {
      scenario(
        'its minimum without one, or for one that is no number',
        async ({ mount }) => {
          const mounted = await mount({
            template: bar(),
            props: { minValue: 10 },
          });
          expect(attribute(mounted, 'aria-valuenow')).toBe('10');
          await mounted.call('setValue', 50);
          expect(attribute(mounted, 'aria-valuenow')).toBe('50');
          await mounted.call('setValue', Number.NaN);
          expect(attribute(mounted, 'aria-valuenow')).toBe('10');
          expect(
            mounted.part('root').style.getPropertyValue('--meter-value'),
          ).toBe('0%');
        },
        PHASE,
      );

      scenario(
        'is never unknown and never complete',
        async ({ mount }) => {
          const mounted = await mount({
            template: bar(),
            props: { defaultValue: 100 },
          });
          const root = mounted.part('root');
          expect(root.hasAttribute('data-complete')).toBe(false);
          expect(root.hasAttribute('data-indeterminate')).toBe(false);
          expect(mounted.state()).toEqual({
            value: 100,
            percent: 100,
            valueText: '100%',
          });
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
            'meter, Storage, min value 0, max value 100, current value 37%',
          );
          expect(phrases).not.toContain('37%');
        },
        PHASE,
      );

      scenario(
        'a real screen reader says the text',
        async ({ mount, screenReader }) => {
          const mounted = await mount({
            template: [
              h('input', { id: 'field', 'aria-label': 'Name' }),
              bar(),
            ],
            props: {
              defaultValue: 3.2,
              maxValue: 5,
              getValueText: (value) => `${value} GB of 5 GB`,
            },
          });
          await screenReader.startFrom(
            mounted.container.querySelector<HTMLElement>('#field')!,
          );
          await screenReader.next();
          expect(await screenReader.spoken()).toMatch(
            {
              voiceover: /3\.2 GB of 5 GB Storage level indicator/,
              // It has one word for both.
              nvda: /Storage.*progress bar.*3\.2 GB of 5 GB/,
            }[screenReader.name],
          );
        },
        SCREEN_READER,
      );
    });
  },
);
