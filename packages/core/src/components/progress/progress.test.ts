import { describe, expect, it } from 'vitest';

import { createInstance } from '../../runtime';
import type { MeterProps } from '../meter';
import { meter } from '../meter/meter';
import type { ProgressProps } from './index';
import { progress } from './progress';

const progressText = (props: ProgressProps) =>
  createInstance(progress, { id: 'p', props }).getState().valueText;
const meterText = (props: MeterProps) =>
  createInstance(meter, { id: 'm', props }).getState().valueText;

describe('the text of a value near its end', () => {
  it('says 100% only once Progress is complete', () => {
    expect(progressText({ value: 99.4 })).toBe('99%');
    expect(progressText({ value: 99.6 })).toBe('99%');
    expect(progressText({ value: 100 })).toBe('100%');
    // The rest rounds as Intl does.
    expect(progressText({ value: 37.6 })).toBe('38%');
  });

  it('with the decimals it is shown with', () => {
    const formatOptions = {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    } as const;
    expect(progressText({ value: 99.96, formatOptions })).toBe('99.9%');
    expect(progressText({ value: 100, formatOptions })).toBe('100.0%');
  });

  it('gets it to getValueText too', () => {
    expect(
      progressText({
        value: 99.6,
        getValueText: (_, details) => `${details.formatted} done`,
      }),
    ).toBe('99% done');
  });

  it('rounds for a Meter, which has no end', () => {
    expect(meterText({ value: 99.6 })).toBe('100%');
    expect(
      meterText({
        value: 50,
        getValueText: (value, { percent }) => (value + percent).toFixed(0),
      }),
    ).toBe('100');
  });
});
