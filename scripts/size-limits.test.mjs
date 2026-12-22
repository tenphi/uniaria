import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { LIMITED } from '../.size-limit.js';
import { limitFor, nextLimits, review } from './size-limits.mjs';

const limits = JSON.parse(
  readFileSync(new URL('../.size-limits.json', import.meta.url), 'utf8'),
);

it('every component has a size limit', () => {
  // Missing one? `pnpm build && pnpm size:limits` adds it.
  expect(Object.keys(limits)).toEqual(expect.arrayContaining(LIMITED));
});

describe('nextLimits', () => {
  it('sets a limit 15% above the size, rounded up to half a kB', () => {
    expect(limitFor(10_000)).toBe(11.5);
    expect(limitFor(17_200)).toBe(20);
    expect(nextLimits({}, [{ name: 'a', size: 10_000 }], ['a'])).toEqual({
      a: 11.5,
    });
  });

  it('keeps a limit while the size moves below it, and changes one it passed or left far behind', () => {
    const next = (/** @type {number} */ size) =>
      nextLimits({ a: 11.5 }, [{ name: 'a', size }], ['a']).a;
    expect(next(9_000)).toBe(11.5);
    expect(next(11_500)).toBe(11.5);
    expect(next(11_600)).toBe(13.5);
    expect(next(6_000)).toBe(7);
  });

  it('fails for a limit nothing measures any more', () => {
    expect(() => nextLimits({ gone: 5 }, [], ['gone'])).toThrow('gone');
  });
});

describe('review', () => {
  it('passes at the limit, and lists the entries closest to theirs first', () => {
    const { isPassed, report } = review([
      { name: 'far', size: 5_000, sizeLimit: 10_000 },
      { name: 'at', size: 10_000, sizeLimit: 10_000 },
      { name: 'unlimited', size: 99_000 },
    ]);
    expect(isPassed).toBe(true);
    expect(report).toContain('All 2 bundles');
    expect(report.indexOf('| at')).toBeLessThan(report.indexOf('| far'));
  });

  it('fails over a limit, lists only those and says what to do', () => {
    const { isPassed, report } = review([
      { name: 'over', size: 10_001, sizeLimit: 10_000 },
      { name: 'fine', size: 5_000, sizeLimit: 10_000 },
    ]);
    expect(isPassed).toBe(false);
    expect(report).toContain('| over |');
    expect(report).not.toContain('| fine |');
    expect(report).toContain('pnpm size:limits');
  });
});
