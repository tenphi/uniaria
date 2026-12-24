/**
 * What Progress and Meter have in common (their spec, `progress/spec.md`), so
 * both suites run it: the role and the name, the value between its bounds, its
 * text in the page's language, the CSS variable, `setValue()` without a
 * render, the agent bridge and what a screen reader reads.
 */

import { createAgent } from '@uniaria/core/agent';
import { h } from '@uniaria/testing';
import type {
  ConformanceBuilder,
  Mounted,
  TemplateElement,
} from '@uniaria/testing';
import { expect } from 'vitest';

import type { GaugeProps, GaugeState, GaugeTextDetails } from './types';

export type MountedGauge = Mounted<GaugeProps, GaugeState>;

export const PHASE = { phase: 57 } as const;
export const SCREEN_READER = { phase: 57, needs: ['screenReader'] } as const;

export interface GaugeKind {
  readonly component: 'progress' | 'meter';
  readonly role: 'progressbar' | 'meter';
  readonly variable: string;
}

export interface BarOptions {
  /** The label's text; `null` renders no label part. */
  readonly label?: string | null;
  readonly labelId?: string;
  readonly ariaLabel?: string;
  readonly lang?: string;
}

/** The root around a label, the value's text, and a track with its fill. */
export function bar({
  label = 'Storage',
  labelId,
  ariaLabel,
  lang = 'en-US',
}: BarOptions = {}): TemplateElement {
  return h(
    'div',
    { lang },
    h(
      'div',
      {
        part: 'root',
        style: 'display: block; width: 200px',
        ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
      },
      ...(label === null
        ? []
        : [
            h(
              'span',
              { part: 'label', ...(labelId ? { id: labelId } : {}) },
              label,
            ),
          ]),
      h('span', { part: 'valueText' }),
      h(
        'div',
        { part: 'track', style: 'height: 8px; background: #ccc' },
        h('div', { part: 'fill', style: 'height: 8px; background: #06c' }),
      ),
    ),
  );
}

/** Intl puts a no-break space before a German percent sign. */
export const plain = (text: string | null) =>
  (text ?? '').replace(/[\u00A0\u202F]/g, ' ');

export const attribute = (mounted: MountedGauge, name: string) =>
  mounted.part('root').getAttribute(name);

export const valueText = (mounted: MountedGauge) =>
  plain(mounted.part('valueText').textContent);

export function gaugeScenarios(
  { scenario, group }: ConformanceBuilder<GaugeProps, GaugeState>,
  { component, role, variable }: GaugeKind,
): void {
  const filled = (mounted: MountedGauge) =>
    mounted.part('root').style.getPropertyValue(variable);

  group('the bar', () => {
    scenario(
      'has its role, its bounds, its value and its text',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: { defaultValue: 37 },
        });
        const root = mounted.part('root');
        expect(root.getAttribute('role')).toBe(role);
        expect(root.getAttribute('aria-valuemin')).toBe('0');
        expect(root.getAttribute('aria-valuemax')).toBe('100');
        expect(root.getAttribute('aria-valuenow')).toBe('37');
        expect(root.getAttribute('aria-valuetext')).toBe('37%');
        expect(root.hasAttribute('tabindex')).toBe(false);
        expect(filled(mounted)).toBe('37%');
        expect(mounted.state()).toMatchObject({
          value: 37,
          percent: 37,
          valueText: '37%',
        });
      },
      PHASE,
    );

    scenario(
      'is named by its label, whatever its id',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar({ labelId: 'storage-label' }),
          props: { defaultValue: 37 },
        });
        expect(mounted.part('label').id).toBe('storage-label');
        expect(attribute(mounted, 'aria-labelledby')).toBe('storage-label');
      },
      PHASE,
    );

    scenario(
      'gives the label an id of its own, and adds labelledBy after it',
      async ({ mount }) => {
        const mounted = await mount({
          template: [h('span', { id: 'disk' }, 'Disk A'), bar()],
          props: { defaultValue: 37, labelledBy: 'disk' },
        });
        const { id } = mounted.part('label');
        expect(id).not.toBe('');
        expect(attribute(mounted, 'aria-labelledby')).toBe(`${id} disk`);
      },
      PHASE,
    );

    scenario(
      'leaves an aria-label alone, and refers to no label that is not there',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar({ label: null, ariaLabel: 'Storage' }),
          props: { defaultValue: 37 },
        });
        expect(attribute(mounted, 'aria-label')).toBe('Storage');
        expect(attribute(mounted, 'aria-labelledby')).toBeNull();
      },
      PHASE,
    );

    scenario(
      'writes the value text, and hides it from a screen reader',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: { defaultValue: 37 },
        });
        expect(valueText(mounted)).toBe('37%');
        expect(mounted.part('valueText').getAttribute('aria-hidden')).toBe(
          'true',
        );
      },
      PHASE,
    );
  });

  group('the value', () => {
    scenario(
      'stays between its bounds, and is not reported for that',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: { value: 140 },
          events: ['valueChange'],
        });
        expect(attribute(mounted, 'aria-valuenow')).toBe('100');
        expect(filled(mounted)).toBe('100%');
        await mounted.setProps({ value: -5 });
        expect(attribute(mounted, 'aria-valuenow')).toBe('0');
        expect(filled(mounted)).toBe('0%');
        expect(mounted.events).toEqual([]);
      },
      PHASE,
    );

    scenario(
      'a percent is its share of the range',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: { value: 30, minValue: 20, maxValue: 60 },
        });
        expect(attribute(mounted, 'aria-valuemin')).toBe('20');
        expect(attribute(mounted, 'aria-valuemax')).toBe('60');
        expect(attribute(mounted, 'aria-valuenow')).toBe('30');
        expect(attribute(mounted, 'aria-valuetext')).toBe('25%');
        expect(filled(mounted)).toBe('25%');
        expect(mounted.state().percent).toBe(25);
      },
      PHASE,
    );

    scenario(
      'another style formats the value itself',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: {
            value: 3.2,
            maxValue: 5,
            formatOptions: { style: 'unit', unit: 'gigabyte' },
          },
        });
        expect(valueText(mounted)).toBe('3.2 GB');
        expect(plain(attribute(mounted, 'aria-valuetext'))).toBe('3.2 GB');
        expect(filled(mounted)).toBe('64%');
      },
      PHASE,
    );

    scenario(
      'follows a range that changes',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: { value: 5, maxValue: 10 },
        });
        expect(filled(mounted)).toBe('50%');
        await mounted.setProps({ maxValue: 20 });
        expect(filled(mounted)).toBe('25%');
        expect(valueText(mounted)).toBe('25%');
      },
      PHASE,
    );
  });

  group('the text', () => {
    scenario(
      'is in the language of the page, and follows it',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar({ lang: 'de-DE' }),
          props: { defaultValue: 37 },
        });
        expect(valueText(mounted)).toBe('37 %');
        expect(plain(attribute(mounted, 'aria-valuetext'))).toBe('37 %');
        mounted
          .part('root')
          .parentElement!.closest('[lang]')!
          .setAttribute('lang', 'en-US');
        await expect.poll(() => valueText(mounted)).toBe('37%');
      },
      PHASE,
    );

    scenario(
      'the locale prop wins over the page',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: { defaultValue: 37, locale: 'de-DE' },
        });
        expect(valueText(mounted)).toBe('37 %');
      },
      PHASE,
    );

    scenario(
      'getValueText writes it, from the value and what is known of it',
      async ({ mount }) => {
        const seen: [number | null, GaugeTextDetails][] = [];
        const mounted = await mount({
          template: bar(),
          props: {
            value: 3,
            maxValue: 12,
            getValueText: (value, details) => {
              seen.push([value, details]);
              return `${value} of ${details.maxValue} files`;
            },
          },
        });
        expect(valueText(mounted)).toBe('3 of 12 files');
        expect(attribute(mounted, 'aria-valuetext')).toBe('3 of 12 files');
        expect(mounted.state().valueText).toBe('3 of 12 files');
        expect(seen.at(-1)).toEqual([
          3,
          { formatted: '25%', percent: 25, minValue: 0, maxValue: 12 },
        ]);
      },
      PHASE,
    );
  });

  group('setValue()', () => {
    scenario(
      'moves the bar without a render, and reports an action',
      async ({ mount }) => {
        const reasons: string[] = [];
        const mounted = await mount({
          template: bar(),
          props: {
            defaultValue: 10,
            onValueChange: (_value, { reason }) => {
              reasons.push(reason);
            },
          },
          events: ['valueChange'],
        });
        const renders = mounted.renderCount();
        for (const value of [20, 30, 40]) {
          await mounted.call('setValue', value);
          expect(attribute(mounted, 'aria-valuenow')).toBe(String(value));
          expect(valueText(mounted)).toBe(`${value}%`);
          expect(filled(mounted)).toBe(`${value}%`);
        }
        expect(mounted.renderCount()).toBe(renders);
        expect(mounted.events.map(({ detail }) => detail)).toEqual([
          20, 30, 40,
        ]);
        expect(reasons).toEqual(['action', 'action', 'action']);
      },
      PHASE,
    );

    scenario(
      'only asks an owner that controls the value',
      async ({ mount }) => {
        const mounted = await mount({
          template: bar(),
          props: { value: 10 },
          events: ['valueChange'],
        });
        await mounted.call('setValue', 50);
        expect(mounted.events.map(({ detail }) => detail)).toEqual([50]);
        expect(attribute(mounted, 'aria-valuenow')).toBe('10');
        expect(filled(mounted)).toBe('10%');
        await mounted.setProps({ value: 50 });
        expect(filled(mounted)).toBe('50%');
      },
      PHASE,
    );
  });

  scenario(
    'an agent reads it, and can change nothing',
    async ({ mount }) => {
      await mount({
        template: bar(),
        props: { defaultValue: 3, maxValue: 12 },
      });
      const [entry, ...others] = createAgent()
        .snapshot()
        .filter((each) => each.component === component && !each.offPage);
      expect(others).toEqual([]);
      expect(entry).toMatchObject({
        label: 'Storage',
        value: 3,
        min: 0,
        max: 12,
        text: '25%',
      });
      expect(entry!.actions ?? []).toEqual([]);
    },
    PHASE,
  );
}
