import { describe, expect, it } from 'vitest';

import { nearestEnabled, pickerPosition } from './scroll-picker';

describe('pickerPosition', () => {
  const centers = [18, 54, 90, 126];

  it('is the index of the option whose center it is', () => {
    expect(pickerPosition(centers, 18)).toBe(0);
    expect(pickerPosition(centers, 90)).toBe(2);
    expect(pickerPosition(centers, 126)).toBe(3);
  });

  it('is fractional between two centers', () => {
    expect(pickerPosition(centers, 72)).toBe(1.5);
    expect(pickerPosition(centers, 63)).toBe(1.25);
  });

  it('carries on at the spacing of the last two past either end', () => {
    expect(pickerPosition(centers, 0)).toBe(-0.5);
    expect(pickerPosition(centers, 162)).toBe(4);
  });

  it('follows options of different sizes', () => {
    expect(pickerPosition([10, 30, 90], 60)).toBe(1.5);
  });

  it('is 0 with fewer than two options', () => {
    expect(pickerPosition([], 40)).toBe(0);
    expect(pickerPosition([18], 40)).toBe(0);
  });
});

describe('nearestEnabled', () => {
  const none = () => false;

  it('rounds to the nearest option', () => {
    expect(nearestEnabled(1.4, 5, none)).toBe(1);
    expect(nearestEnabled(1.6, 5, none)).toBe(2);
  });

  it('stays within the options', () => {
    expect(nearestEnabled(-3, 5, none)).toBe(0);
    expect(nearestEnabled(9, 5, none)).toBe(4);
  });

  it('skips a disabled option for the closer neighbor', () => {
    const isDisabled = (index: number) => index === 2;
    expect(nearestEnabled(2.2, 5, isDisabled)).toBe(3);
    expect(nearestEnabled(1.8, 5, isDisabled)).toBe(1);
  });

  it('skips several disabled options', () => {
    const isDisabled = (index: number) => index > 0 && index < 4;
    expect(nearestEnabled(2, 6, isDisabled)).toBe(4);
    expect(nearestEnabled(1.9, 6, isDisabled)).toBe(0);
  });

  it('is -1 when every option is disabled, or there is none', () => {
    expect(nearestEnabled(1, 3, () => true)).toBe(-1);
    expect(nearestEnabled(0, 0, none)).toBe(-1);
  });
});
