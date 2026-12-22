/**
 * The shard planner and its gates (test-shards.mjs), without a CI run.
 */

import { describe, expect, it } from 'vitest';

import {
  BROWSERS,
  MAX_JOBS,
  TARGET_SECONDS,
  guessTime,
  mergeTimes,
  plan,
  review,
} from './test-shards.mjs';

const unit = (name) => `packages/core/src/${name}.browser.test.ts`;
const suite = (name) =>
  `packages/react/src/conformance/${name}.browser.test.ts`;

/** `count` files taking `seconds` each in every browser. */
function project(count, seconds) {
  const files = Array.from({ length: count }, (_, index) => unit(index));
  return { files, times: timesFor(files, () => seconds) };
}

function timesFor(files, seconds) {
  const own = Object.fromEntries(
    files.map((file) => [file, seconds(file) * 1000]),
  );
  return Object.fromEntries(BROWSERS.map((browser) => [browser, own]));
}

const of = (shards, browser) =>
  shards.filter((shard) => shard.browser === browser);

describe('plan', () => {
  it('puts every file in exactly one shard of each browser', () => {
    const files = [
      ...Array.from({ length: 90 }, (_, index) => suite(index)),
      ...Array.from({ length: 140 }, (_, index) => unit(index)),
    ];
    const times = timesFor(files, (file) => (file.length * 7) % 40);
    const shards = plan(files, times);
    for (const browser of BROWSERS) {
      const planned = of(shards, browser).flatMap((shard) => shard.files);
      expect(planned.sort()).toEqual([...files].sort());
    }
  });

  it('keeps each shard within the target as the project grows, with more shards', () => {
    const counts = [100, 200, 400].map((count) => {
      const { files, times } = project(count, 5);
      const shards = of(plan(files, times), 'firefox');
      for (const shard of shards) {
        expect(shard.seconds).toBeLessThanOrEqual(TARGET_SECONDS * 1.1);
      }
      return shards.length;
    });
    // Twice the tests, twice the jobs.
    expect(counts).toEqual([3, 6, 11]);
  });

  it('splits by time, not by the number of files', () => {
    const files = [
      suite('slow'),
      ...Array.from({ length: 50 }, (_, index) => unit(index)),
    ];
    const times = timesFor(files, (file) => (file === files[0] ? 170 : 3));
    const [first, second] = of(plan(files, times), 'firefox');
    expect(first.files).toEqual([suite('slow')]);
    expect(second.files).toHaveLength(50);
  });

  it('runs the longest files of a shard first', () => {
    const files = [unit('a'), unit('b'), unit('c')];
    const times = timesFor(files, (file) => files.indexOf(file) + 1);
    expect(of(plan(files, times), 'chromium')[0].files).toEqual(
      [...files].reverse(),
    );
  });

  it('counts files side by side where the browser runs them so', () => {
    const { files, times } = project(200, 5);
    const shards = plan(files, times);
    expect(of(shards, 'chromium')).toHaveLength(1);
    expect(of(shards, 'firefox')).toHaveLength(6);
  });

  it('guesses a new file, longer for a conformance suite', () => {
    expect(guessTime(suite('toast'))).toBeGreaterThan(guessTime(unit('toast')));
    expect(plan([suite('toast')])).toHaveLength(BROWSERS.length);
  });

  it('doesn’t split forever for a file longer than a shard', () => {
    const files = [suite('huge'), unit('a')];
    const times = timesFor(files, (file) => (file === files[0] ? 900 : 1));
    const shards = of(plan(files, times), 'firefox');
    expect(shards.map((shard) => shard.files)).toEqual([
      [suite('huge')],
      [unit('a')],
    ]);
  });
});

describe('mergeTimes', () => {
  it('mixes a run in by half, takes new files as measured and drops deleted ones', () => {
    const before = { firefox: { [unit('a')]: 1000, [unit('gone')]: 5000 } };
    const measured = { firefox: { [unit('a')]: 3000, [unit('new')]: 700 } };
    expect(
      mergeTimes([unit('a'), unit('new')], before, measured).firefox,
    ).toEqual({ [unit('a')]: 2000, [unit('new')]: 700 });
  });
});

describe('review', () => {
  function run({ files, times }, measured = times) {
    return review({ files, shards: plan(files, times), measured, times });
  }

  it('passes a split that works', () => {
    expect(run(project(200, 5))).toMatchObject({ errors: [], warnings: [] });
  });

  it('fails when a file ran in no job', () => {
    const { files, times } = project(3, 5);
    const { [files[1]]: _, ...rest } = times.webkit;
    const { errors } = run({ files, times }, { ...times, webkit: rest });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(files[1]);
  });

  it('warns about a file longer than a shard, and fails past one and a half', () => {
    const files = [suite('huge')];
    const long = timesFor(files, () => TARGET_SECONDS * 1.2);
    expect(run({ files, times: long }).errors).toEqual([]);
    expect(run({ files, times: long }).warnings).toHaveLength(BROWSERS.length);
    const longer = timesFor(files, () => TARGET_SECONDS * 1.6);
    expect(run({ files, times: longer }).errors).toHaveLength(BROWSERS.length);
  });

  it('fails when the tests need more jobs than the cap', () => {
    const { errors, next } = run(project(600, 5));
    expect(next.length).toBeGreaterThan(MAX_JOBS);
    expect(errors).toEqual([expect.stringContaining(`cap is ${MAX_JOBS}`)]);
  });

  it('warns about a shard that took far longer than planned', () => {
    const { files, times } = project(100, 5);
    const slow = timesFor(files, () => 12);
    const { errors, warnings } = run({ files, times }, slow);
    expect(errors).toEqual([]);
    expect(warnings.join('\n')).toContain('firefox-1 took');
  });
});
