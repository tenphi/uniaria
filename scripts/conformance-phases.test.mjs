import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  loweredPhases,
  PHASE_FILES,
  readPhases,
} from './conformance-phases.mjs';

/** @param {number} reached @param {Record<string, number>} ahead */
const file = (reached, ahead) =>
  [
    `export const REACHED = ${reached};`,
    '',
    'const AHEAD: Readonly<Record<string, number>> = {',
    ...Object.entries(ahead).map(([name, phase]) => `  '${name}': ${phase},`),
    '};',
    '',
  ].join('\n');

it.each(PHASE_FILES)('reads the phases of %s', (path) => {
  const { reached, ahead } = readPhases(
    readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'),
  );
  expect(reached).toBeGreaterThanOrEqual(50);
  // Quoted, and not.
  expect(ahead.get('number-field')).toBeGreaterThanOrEqual(68);
  expect(ahead.get('slider')).toBeGreaterThanOrEqual(79);
});

it('fails for a file it can no longer read, and does not pass it', () => {
  expect(() => readPhases('')).toThrow('Change both together');
  expect(() =>
    readPhases(file(50, { slider: 77 }).replace('77', 'LATE')),
  ).toThrow('Change both together');
});

describe('loweredPhases', () => {
  const before = file(50, { slider: 77, 'text-field': 69 });

  it('finds a component a merge dropped, or set back', () => {
    expect(loweredPhases(before, file(50, { slider: 78 }))).toEqual([
      { component: 'text-field', from: 69, to: 50 },
    ]);
    expect(
      loweredPhases(before, file(50, { slider: 70, 'text-field': 69 })),
    ).toEqual([{ component: 'slider', from: 77, to: 70 }]);
  });

  it('takes a phase that goes up, a new component, and entries REACHED passed', () => {
    for (const after of [
      before,
      file(50, { slider: 78, 'text-field': 69, form: 51 }),
      file(80, {}),
      file(70, { slider: 77 }),
    ]) {
      expect(loweredPhases(before, after)).toEqual([]);
    }
  });

  it('finds REACHED set back', () => {
    expect(
      loweredPhases(before, file(49, { slider: 77, 'text-field': 69 })),
    ).toEqual([{ component: 'every other component', from: 50, to: 49 }]);
  });
});
