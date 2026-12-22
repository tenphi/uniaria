/**
 * The rules agents work by: the root AGENTS.md, which every session reads,
 * and `harness/dev.harnesspm/rules/`, read by what an agent changes (owner,
 * 2026-12-22). Code and specs cite a section by its name ("root AGENTS.md →
 * Part markers"), so each name has to lead somewhere.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RULES = 'harness/dev.harnesspm/rules/';

/**
 * What every session pays for before it starts. A rule for some changes only
 * goes into a file in `harness/`, not here.
 */
const MAX_BYTES = 24_000;

const read = (/** @type {string} */ path) => readFileSync(ROOT + path, 'utf8');
const headings = (/** @type {string} */ text) =>
  [...text.matchAll(/^#{2,3} (.+)$/gm)].map((match) => match[1]);

/** The file without the block harnesspm writes. */
const agents = read('AGENTS.md').split('<!-- BEGIN:harnesspm')[0];

/** The sections each row of "Where the rules are" names, by file. */
const map = new Map(
  [...agents.matchAll(/^\| (.+?) +\| .+? +\| \[.+?\]\((.+?)\) +\|$/gm)].map(
    (row) => [row[2], row[1]],
  ),
);

it('AGENTS.md stays short enough to read in every session', () => {
  expect(Buffer.byteLength(agents)).toBeLessThan(MAX_BYTES);
});

it('AGENTS.md maps every section of every rule file, and only those', () => {
  const files = readdirSync(ROOT + RULES).map((file) => RULES + file);
  expect([...map.keys()].toSorted()).toEqual(files.toSorted());
  for (const [file, sections] of map) {
    expect(sections, file).toBe(headings(read(file)).join(', '));
  }
});

it('every section of AGENTS.md that a file cites exists', () => {
  const sections = [
    ...headings(agents),
    ...[...map.keys()].flatMap((file) => headings(read(file))),
  ];
  const files = execFileSync(
    'git',
    ['grep', '-lE', 'AGENTS\\.md($| →)', '--', ':!**/CHANGELOG.md'],
    { cwd: ROOT, encoding: 'utf8' },
  )
    .trim()
    .split('\n');
  const broken = files.flatMap((file) => {
    // One line, without comment markers and quotes: a citation wraps.
    const text = read(file).replace(/\s*\n\s*(?:\*|\/\/|>)?\s*/g, ' ');
    return [
      ...text.matchAll(
        /root\s+\[?AGENTS\.md\]?(?:\([^)]*\))?\s+→\s+(.{3,40})/g,
      ),
    ]
      .map((match) => match[1])
      .filter(
        (name) =>
          !sections.some((section) =>
            name.startsWith(section.slice(0, name.length)),
          ),
      )
      .map((name) => `${file}: ${name}`);
  });
  expect(broken).toEqual([]);
});
