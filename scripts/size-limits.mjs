/**
 * Bundle size limits that stay out of the way of small changes (owner,
 * 2026-12-22). Run on a build (`pnpm build`):
 *
 * - `pnpm size:check` fails when an entry is over its limit. CI runs it.
 * - `pnpm size:limits` writes `.size-limits.json`: a limit for an entry that
 *   has none, and a new one for an entry over its limit or far below it.
 *
 * A limit is set 15% above the size, so most changes never meet one. The
 * published versions show how that plays out: from 0.7 to 0.19.1, some 20
 * releases, Button (13.3 kB to 17.3 kB) would have met its limit once, and
 * TextField once, in the release that added 30% to it. That is what the
 * limits are for: a jump, or growth nobody decided on.
 */

import { execFile } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

/** How far above the size a new limit is set. */
export const HEADROOM = 1.15;

/** A limit this far above the size no longer catches much: set it anew. */
export const TOO_LOOSE = 1.35;

const FILE = fileURLToPath(new URL('../.size-limits.json', import.meta.url));

/**
 * @typedef {{ name: string, size: number, sizeLimit?: number }} Measured
 *   Sizes in bytes, as size-limit's `--json` gives them.
 */

/** The limit to set for a size in bytes, in kB, rounded up to a half. */
export function limitFor(/** @type {number} */ size) {
  return Math.ceil((size / 1000) * HEADROOM * 2) / 2;
}

/**
 * The limits to write: the ones there, changed only where one is missing,
 * exceeded or too loose, so a run rewrites nothing else.
 * @param {Record<string, number>} limits
 * @param {readonly Measured[]} measured
 * @param {readonly string[]} names The entries that have a limit of their own.
 */
export function nextLimits(limits, measured, names) {
  const sizes = new Map(measured.map(({ name, size }) => [name, size]));
  return Object.fromEntries(
    names.map((name) => {
      const size = sizes.get(name);
      if (size === undefined) throw new Error(`Nothing measures ${name}.`);
      const limit = limits[name];
      const isKept =
        limit !== undefined &&
        size <= limit * 1000 &&
        limit <= limitFor(size * (TOO_LOOSE / HEADROOM));
      return [name, isKept ? limit : limitFor(size)];
    }),
  );
}

const kB = (/** @type {number} */ size) => `${(size / 1000).toFixed(1)} kB`;

/**
 * What a check found, as Markdown, and whether it passed.
 * @param {readonly Measured[]} measured
 */
export function review(measured) {
  const limited = measured.flatMap(({ name, size, sizeLimit }) =>
    sizeLimit === undefined ? [] : [{ name, size, sizeLimit }],
  );
  const over = limited.filter(({ size, sizeLimit }) => size > sizeLimit);
  const rows = (over.length > 0 ? over : limited)
    .toSorted((a, b) => b.size / b.sizeLimit - a.size / a.sizeLimit)
    .map(
      ({ name, size, sizeLimit }) =>
        `| ${name} | ${kB(size)} | ${kB(sizeLimit)} | ${Math.round((size / sizeLimit) * 100)}% |`,
    );
  const table = [
    '| Entry | Size | Limit | Used |',
    '| --- | --: | --: | --: |',
  ];
  const intro =
    over.length > 0
      ? [
          `Over the limit: ${over.length} of ${limited.length} bundles.`,
          '',
          '1. Find what grew: `pnpm size` on this branch and on `main`.',
          '2. Make it smaller, or load it only where it is used.',
          '3. If the size is worth it, run `pnpm size:limits`, commit',
          '   `.size-limits.json`, and say in the pull request what the size',
          '   buys. An "every component" entry has its limit in',
          '   `.size-limit.js` (`PER_COMPONENT`).',
        ]
      : [`All ${limited.length} bundles are within their limits.`];
  return {
    isPassed: over.length === 0,
    report: [...intro, '', ...table, ...rows].join('\n'),
  };
}

/** @returns {Promise<Measured[]>} */
async function measure(/** @type {Record<string, string>} */ env) {
  const run = promisify(execFile)('pnpm', ['exec', 'size-limit', '--json'], {
    env: { ...process.env, ...env },
    maxBuffer: 1024 ** 3,
  });
  // size-limit exits with 1 when an entry is over its limit, and still
  // prints every size.
  const { stdout } = await run.catch((error) => {
    if (error.stdout?.startsWith('[')) return error;
    throw error;
  });
  return JSON.parse(stdout);
}

async function main(/** @type {string | undefined} */ command) {
  if (command === 'check') {
    const { isPassed, report } = review(await measure({ SIZE_LIMITED: '1' }));
    console.log(report);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `## Bundle sizes\n\n${report}\n`,
      );
    }
    if (!isPassed) process.exitCode = 1;
  } else if (command === 'set') {
    const { LIMITED } = await import('../.size-limit.js');
    const limits = JSON.parse(readFileSync(FILE, 'utf8'));
    const names = [...new Set([...Object.keys(limits), ...LIMITED])];
    const next = nextLimits(limits, await measure({}), names);
    writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`);
    for (const name of names) {
      if (next[name] !== limits[name]) {
        console.log(`${name}: ${limits[name] ?? 'none'} → ${next[name]} kB`);
      }
    }
  } else {
    throw new Error('Usage: node scripts/size-limits.mjs check | set');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(process.argv[2]);
}
