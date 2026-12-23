#!/usr/bin/env node
/**
 * `pnpm check`: what CI would fail on, checked before a push, and fast
 * enough to run every time (AGENTS.md → Before pushing changes).
 *
 * 1. Side by side: lint (Oxlint, a second or two for the whole repository),
 *    the format check and the type check, which keep caches in
 *    `node_modules/.cache` and so re-check only what changed; the
 *    conformance separation check; the agent harness and the files
 *    harnesspm generates from it; and the documentation site's checks when
 *    the branch changes the site or its pages. Each prints its output only
 *    if it fails.
 * 2. The DOM-free tests, on their own: beside the checks above they take
 *    four times as long, and a test's timeout runs out.
 * 3. The browser tests the branch's changes reach, in Chromium only:
 *    `vitest --changed`, from where the branch left `main`, files not
 *    committed yet included. Two files per core, since browser tests
 *    mostly wait rather than compute; at three, a scenario that waits out
 *    a delay can run out of time. CI runs every browser test, in Firefox
 *    and WebKit too.
 *
 * A step that fails stops the ones after it.
 *
 * Options: `--all` runs every browser test in Chromium, not only those the
 * changes reach; `--base <ref>` compares with another branch than
 * `origin/main`.
 */

import { execFileSync, spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const args = process.argv.slice(2);
const isAll = args.includes('--all');
const baseAt = args.indexOf('--base');
const base = baseAt === -1 ? 'origin/main' : args[baseAt + 1];
if (!base) throw new Error('--base needs a branch or commit');

const git = (...gitArgs) =>
  execFileSync('git', gitArgs, { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);

// The files Vitest's `--changed` reads too: committed on the branch,
// staged, modified and new.
const changed = [
  ...git('diff', '--name-only', `${base}...HEAD`),
  ...git('diff', '--cached', '--name-only'),
  ...git('ls-files', '--others', '--modified', '--exclude-standard'),
];
const isDocsChanged = changed.some((file) => /^(docs|apps\/docs)\//.test(file));

/** Runs a command; resolves whether it passed. */
function run(name, command, commandArgs, { isLive = false } = {}) {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, commandArgs, {
      stdio: isLive ? 'inherit' : ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: process.stdout.isTTY ? '1' : '0' },
      shell: process.platform === 'win32',
    });
    let output = '';
    child.stdout?.on('data', (chunk) => (output += chunk));
    child.stderr?.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      const seconds = Math.round((Date.now() - started) / 1000);
      const isPassed = code === 0;
      console.log(`${isPassed ? '✔' : '✖'} ${name} (${seconds}s)`);
      if (!isPassed && output) console.log(`${output}\n`);
      resolve(isPassed);
    });
  });
}

function stopUnless(isPassed) {
  if (isPassed) return;
  console.log('Fix these first: the steps after them did not run.');
  process.exit(1);
}

const checks = await Promise.all([
  run('lint', 'pnpm', ['-s', 'lint']),
  run('format', 'pnpm', ['-s', 'format:check']),
  run('types', 'pnpm', ['-s', 'typecheck']),
  run('conformance separation', 'pnpm', ['-s', 'check:conformance']),
  run('agent harness', 'pnpm', ['-s', 'check:harness']),
  run('generated harness files', 'pnpm', [
    'exec',
    'harnesspm',
    'sync',
    '--check',
  ]),
  ...(isDocsChanged
    ? [run('documentation site', 'pnpm', ['-s', '-C', 'apps/docs', 'validate'])]
    : []),
]);
stopUnless(!checks.includes(false));

stopUnless(await run('node tests', 'pnpm', ['-s', 'test:node']));

const isPassed = await run(
  isAll ? 'browser tests' : 'browser tests the changes reach',
  'pnpm',
  [
    'vitest',
    'run',
    '--project',
    'browser (chromium)',
    `--maxWorkers=${Math.min(16, availableParallelism() * 2)}`,
    '--passWithNoTests',
    ...(isAll ? [] : ['--changed', base]),
  ],
  { isLive: true },
);
process.exit(isPassed ? 0 : 1);
