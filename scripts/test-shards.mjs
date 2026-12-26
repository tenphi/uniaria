#!/usr/bin/env node
/**
 * Splits the browser tests into CI jobs by how long each file takes, so that
 * CI's time stays the same as the project grows: more test time makes more
 * jobs, not longer ones.
 *
 * 1. `plan [times.json]`, before the browser jobs: gives each browser as many
 *    shards as its files need to finish in about `TARGET_SECONDS`, and puts
 *    the longest files first, each into the shard with the least work. Writes
 *    `shard-plan.json` and the jobs' matrix. The times are the last run's; a
 *    file without one gets a guess, so a new file needs nothing.
 * 2. `run <plan> <job>`, in a browser job: starts Vitest, once per browser
 *    the job runs side by side (`PROCESSES`). `test-sequencer.mjs` gives it
 *    its files from the plan, longest first, and `test-times-reporter.mjs`
 *    records how long each took.
 * 3. `check <plan> <reports>`, after the jobs: merges the times into
 *    `test-times.json` for the next run, and fails when the split stops
 *    working and someone has to decide what to do (`review()`).
 */

import { execFileSync, spawn } from 'node:child_process';
import {
  appendFileSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

/** How long a shard's tests should take. A job's setup adds about a minute. */
export const TARGET_SECONDS = 180;

/**
 * The most browser jobs a run may need. GitHub runs 20 jobs at once for the
 * account, and a run has four more: past this, two pull requests queue.
 */
export const MAX_JOBS = 14;

/**
 * Files side by side in one browser. Browser tests mostly wait for timers,
 * transitions and frames rather than compute, so two share each of the
 * runner's four cores; at three, timers drift enough to fail scenarios that
 * wait out a delay or an animation (WebKit's submenu and dialog exits,
 * Chromium's tooltip warm-up). Firefox runs one file at a time
 * (vitest.config.ts): its pages take each other's focus.
 */
const FILES_PER_BROWSER = { chromium: 8, webkit: 8, firefox: 1 };
export const BROWSERS = Object.keys(FILES_PER_BROWSER);

/**
 * Browsers side by side in one job, each in a Vitest process of its own.
 * Firefox's pages only take focus from pages of the same browser, so three
 * Firefoxes do the work of three jobs. The runner has four cores, and each
 * process needs some of one for Vite.
 */
const PROCESSES = { chromium: 1, webkit: 1, firefox: 3 };

/** What opening a page for a file adds to its tests' time. */
const FILE_OVERHEAD_MS = 300;

const TEST_FILE =
  /^(?:packages\/[^/]+|conformance)\/src\/.*\.browser\.test\.tsx?$/;

/** The time a file with no recorded one probably takes, in milliseconds. */
export const guessTime = (file) =>
  file.includes('/src/conformance/') ? 12_000 : 2_000;

const sum = (values) => values.reduce((total, value) => total + value, 0);
const seconds = (ms) => Math.round(ms / 1000);

/** Deals items into `count` groups: the longest first, each to the lightest. */
function deal(items, count) {
  const groups = Array.from({ length: count }, () => ({ total: 0, items: [] }));
  for (const item of items) {
    const lightest = groups.reduce((a, b) => (b.total < a.total ? b : a));
    lightest.items.push(item);
    lightest.total += item.time;
  }
  return groups;
}

/** How long a job takes: its slowest browser, with files side by side in it. */
const wallOf = (runs, browser) =>
  Math.max(
    ...runs.flatMap((items) =>
      deal(items, FILES_PER_BROWSER[browser]).map((lane) => lane.total),
    ),
  );

/** A job's files, split between the browsers it runs. */
const runsOf = (items, browser) =>
  deal(items, PROCESSES[browser])
    .map((run) => run.items)
    .filter((run) => run.length > 0);

/** The fewest shards that hold a browser's files within the target. */
function planBrowser(browser, files, times) {
  const items = files
    .map((file) => ({
      file,
      time: (times[browser]?.[file] ?? guessTime(file)) + FILE_OVERHEAD_MS,
    }))
    // By name too, so the same times always give the same plan.
    .sort((a, b) => b.time - a.time || (a.file < b.file ? -1 : 1));
  if (items.length === 0) return [];
  // No split makes a shard shorter than its longest file.
  const limit = Math.max(TARGET_SECONDS * 1000 * 1.1, items[0].time);
  for (let count = 1; ; count++) {
    const shards = deal(items, count).map((group) => {
      const runs = runsOf(group.items, browser);
      return { runs, wall: wallOf(runs, browser) };
    });
    if (shards.every((shard) => shard.wall <= limit)) {
      return shards.map((shard, index) => ({
        id: `${browser}-${index + 1}`,
        browser,
        shard: `${index + 1}/${count}`,
        seconds: seconds(shard.wall),
        // One list of files per browser the job runs.
        runs: shard.runs.map((run) => run.map((item) => item.file)),
      }));
    }
  }
}

/** Every browser's shards. Each file is in exactly one shard per browser. */
export function plan(files, times = {}) {
  return BROWSERS.flatMap((browser) => planBrowser(browser, files, times));
}

/**
 * The recorded times with a run's own mixed in half and half, since a
 * runner can be half as fast again as the next. Deleted files drop out.
 */
export function mergeTimes(files, times, measured) {
  const merged = {};
  for (const browser of BROWSERS) {
    merged[browser] = {};
    for (const file of files) {
      const before = times[browser]?.[file];
      const now = measured[browser]?.[file];
      const time =
        before === undefined || now === undefined
          ? (now ?? before)
          : Math.round((before + now) / 2);
      if (time !== undefined) merged[browser][file] = time;
    }
  }
  return merged;
}

/**
 * What the split can't fix by itself. Errors fail CI:
 *
 * - a file no job ran, which would pass unseen;
 * - a file longer than one and a half shards, which no split makes shorter:
 *   its component's scenarios need a second file, or less waiting;
 * - more jobs than `MAX_JOBS`: the tests got too slow for the project's
 *   size, so make them faster, or raise the cap on purpose.
 *
 * A shard that took far longer than planned only warns: the next plan has
 * its new times.
 */
export function review({ files, shards, measured, times }) {
  const errors = [];
  const warnings = [];
  for (const browser of BROWSERS) {
    const missing = files.filter(
      (file) => measured[browser]?.[file] === undefined,
    );
    if (missing.length > 0) {
      errors.push(
        `${browser}: no job ran ${missing.length} of ${files.length} test files: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', …' : ''}`,
      );
    }
    for (const [file, time] of Object.entries(times[browser] ?? {})) {
      const message = `${browser}: ${file} takes ${seconds(time)}s, and a whole shard should take ${TARGET_SECONDS}s. Split its scenarios into two files, or make them wait less.`;
      if (time > TARGET_SECONDS * 1500) errors.push(message);
      else if (time > TARGET_SECONDS * 1000) warnings.push(message);
    }
  }
  const next = plan(files, times);
  if (next.length > MAX_JOBS) {
    errors.push(
      `The browser tests need ${next.length} jobs, and the cap is ${MAX_JOBS} (MAX_JOBS in scripts/test-shards.mjs). Make the slowest files faster, or raise the cap on purpose.`,
    );
  }
  for (const shard of shards) {
    const wall = wallOf(
      shard.runs.map((files) =>
        files.map((file) => ({
          time: (measured[shard.browser]?.[file] ?? 0) + FILE_OVERHEAD_MS,
        })),
      ),
      shard.browser,
    );
    if (seconds(wall) > Math.max(shard.seconds, TARGET_SECONDS) * 1.5) {
      warnings.push(
        `${shard.id} took ${seconds(wall)}s, planned as ${shard.seconds}s. The next run plans with the new times.`,
      );
    }
  }
  return { errors, warnings, next };
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function describe(shards) {
  return [
    '| Job | Files | Planned |',
    '| --- | ---: | ---: |',
    ...shards.map(
      (shard) =>
        `| ${shard.id} | ${shard.runs.flat().length} | ${shard.seconds}s |`,
    ),
  ].join('\n');
}

/** Prints text, and adds it to the run's summary page in CI. */
function show(text) {
  console.log(text);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, `${text}\n\n`);
}

function runPlan(timesPath) {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
    .split('\n')
    .filter((file) => TEST_FILE.test(file));
  let times = {};
  try {
    if (timesPath) times = readJson(timesPath);
  } catch {
    // No run has recorded times yet, or they expired: guess them all.
    console.log('No recorded times: planning with guesses.');
  }
  const shards = plan(files, times);
  writeFileSync('shard-plan.json', JSON.stringify({ files, times, shards }));
  show(describe(shards));
  if (process.env.GITHUB_OUTPUT) {
    const include = shards.map(({ id }) => ({ id }));
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `matrix=${JSON.stringify({ include })}\n`,
    );
  }
}

/** Runs one Vitest process, its lines marked with `label`. */
function runVitest(args, env, label) {
  return new Promise((resolve) => {
    const child = spawn('pnpm', ['vitest', 'run', ...args], {
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    for (const [from, to] of [
      [child.stdout, process.stdout],
      [child.stderr, process.stderr],
    ]) {
      createInterface({ input: from }).on('line', (line) =>
        to.write(`${label}${line}\n`),
      );
    }
    child.on('error', (error) => {
      console.error(error);
      resolve(false);
    });
    child.on('close', (code) => resolve(code === 0));
  });
}

async function runJob(planPath, id) {
  const job = readJson(planPath).shards.find((shard) => shard.id === id);
  if (!job) throw new Error(`The shard plan has no job ${id}.`);
  const workers = FILES_PER_BROWSER[job.browser];
  const passed = await Promise.all(
    job.runs.map((_, index) =>
      runVitest(
        [
          `--project=browser (${job.browser})`,
          `--shard=${job.shard}`,
          // Vitest allows no worker count beside `fileParallelism: false`.
          ...(workers > 1 ? [`--maxWorkers=${workers}`] : []),
          '--reporter=default',
          '--reporter=./scripts/test-times-reporter.mjs',
        ],
        {
          TEST_SHARD_PLAN: planPath,
          TEST_RUN: String(index),
          TEST_TIMES: `times-${id}-${index + 1}.json`,
        },
        job.runs.length > 1 ? `[${index + 1}] ` : '',
      ),
    ),
  );
  // Every browser runs to its end first, so one run shows all that fails.
  if (passed.includes(false)) process.exitCode = 1;
}

function runCheck(planPath, reportsPath) {
  const { files, times: before, shards } = readJson(planPath);
  const measured = {};
  for (const name of readdirSync(reportsPath)) {
    if (!name.endsWith('.json')) continue;
    for (const [browser, own] of Object.entries(
      readJson(join(reportsPath, name)),
    )) {
      Object.assign((measured[browser] ??= {}), own);
    }
  }
  const times = mergeTimes(files, before, measured);
  writeFileSync('test-times.json', JSON.stringify(times));
  const { errors, warnings, next } = review({ files, shards, measured, times });
  for (const warning of warnings) console.log(`::warning::${warning}`);
  for (const error of errors) console.log(`::error::${error}`);
  const total = BROWSERS.map(
    (browser) =>
      `${browser} ${seconds(sum(Object.values(measured[browser] ?? {})))}s`,
  );
  show(
    `Test time: ${total.join(', ')}. The next run needs ${next.length} browser jobs (cap ${MAX_JOBS}).`,
  );
  if (errors.length > 0) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'plan') runPlan(args[0]);
  else if (command === 'run' && args.length === 2) await runJob(...args);
  else if (command === 'check' && args.length === 2) runCheck(...args);
  else {
    console.error(
      'Usage: test-shards.mjs plan [times.json] | run <plan> <job> | check <plan> <reports>',
    );
    process.exit(2);
  }
}
