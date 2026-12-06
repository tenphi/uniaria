import { describe, expect, it } from 'vitest';

import { decimalsOf } from './decimals';

describe('decimalsOf', () => {
  it('counts the decimals a number shows, exponent form included', () => {
    expect(decimalsOf(1)).toBe(0);
    expect(decimalsOf(0.01)).toBe(2);
    expect(decimalsOf(2.5)).toBe(1);
    expect(decimalsOf(1e-7)).toBe(7);
    expect(decimalsOf(2.5e-8)).toBe(9);
    expect(decimalsOf(1e21)).toBe(0);
  });
});
