/**
 * The notes of a GitHub release (#354): what the published packages'
 * changelogs say for the version. GitHub's generated notes list the pull
 * requests merged between two tags instead, which isn't what npm got when a
 * pull request lands after the version pull request.
 *
 * Each change shows once, under the heaviest bump it made, with the
 * packages it changed: Changesets writes a change into the changelog of
 * every package it bumps. "Updated dependencies" entries are left out,
 * since the packages share one version. The notes end with a link that
 * compares the version with the one before it.
 *
 * Usage: `node scripts/release-notes.mjs <version>` prints the notes the
 * release workflow posts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KINDS = ['Major Changes', 'Minor Changes', 'Patch Changes'];

/**
 * The section of one version in a changelog, from its `## <version>`
 * heading to the next, and the version before it.
 */
function sectionOf(text, version) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.trim() === `## ${version}`);
  if (start === -1) return null;
  let end = lines.length;
  let previous = null;
  for (let index = start + 1; index < lines.length; index += 1) {
    const heading = /^## (\S+)/.exec(lines[index]);
    if (heading) {
      end = index;
      previous = heading[1];
      break;
    }
  }
  return { lines: lines.slice(start + 1, end), previous };
}

/**
 * The entries of a section by kind: each a top-level `- ` item with the
 * lines that continue it, its trailing blank lines dropped.
 */
function entriesOf(lines) {
  const entries = [];
  let kind = null;
  let entry = null;
  const close = () => {
    if (!entry) return;
    while (entry.lines.at(-1)?.trim() === '') entry.lines.pop();
    entries.push(entry);
    entry = null;
  };
  for (const line of lines) {
    const heading = /^### (.+)$/.exec(line);
    if (heading) {
      close();
      kind = heading[1].trim();
    } else if (line.startsWith('- ')) {
      close();
      if (kind) entry = { kind, lines: [line] };
    } else if (entry) {
      entry.lines.push(line);
    }
  }
  close();
  return entries.filter(
    (item) => !item.lines[0].startsWith('- Updated dependencies'),
  );
}

/**
 * The notes for `version` from the packages' changelogs
 * (`[{ name, text }]`), or `null` when none has the version.
 */
export function releaseNotes(version, changelogs, { repo } = {}) {
  /** @type {Map<string, { kind: string, text: string, packages: string[] }>} */
  const changes = new Map();
  let previous = null;
  let hasVersion = false;
  for (const { name, text } of changelogs) {
    const section = sectionOf(text, version);
    if (!section) continue;
    hasVersion = true;
    previous ??= section.previous;
    for (const entry of entriesOf(section.lines)) {
      const body = entry.lines.join('\n');
      const known = changes.get(body);
      if (!known) {
        changes.set(body, { kind: entry.kind, text: body, packages: [name] });
        continue;
      }
      known.packages.push(name);
      if (KINDS.indexOf(entry.kind) < KINDS.indexOf(known.kind)) {
        known.kind = entry.kind;
      }
    }
  }
  if (!hasVersion) return null;
  const blocks = [];
  for (const kind of KINDS) {
    const ofKind = [...changes.values()].filter(
      (change) => change.kind === kind,
    );
    if (ofKind.length === 0) continue;
    const items = ofKind.map(
      (change) =>
        `${change.text}\n\n  _${change.packages.map((name) => `\`${name}\``).join(', ')}_`,
    );
    blocks.push(`## ${kind}\n\n${items.join('\n\n')}`);
  }
  if (blocks.length === 0)
    blocks.push('No changes beyond updated dependencies.');
  if (repo && previous) {
    blocks.push(
      `**Full changelog**: https://github.com/${repo}/compare/v${previous}...v${version}`,
    );
  }
  return `${blocks.join('\n\n')}\n`;
}

/** The changelogs of the packages in `packages/`, by package name. */
export function readChangelogs(root) {
  const folder = join(root, 'packages');
  const changelogs = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    try {
      const text = readFileSync(
        join(folder, entry.name, 'CHANGELOG.md'),
        'utf8',
      );
      const { name } = JSON.parse(
        readFileSync(join(folder, entry.name, 'package.json'), 'utf8'),
      );
      changelogs.push({ name, text });
    } catch {
      // A package without a changelog has published nothing yet.
    }
  }
  // The order the packages build on each other, then by name.
  const order = ['@uniaria/core'];
  return changelogs.sort(
    (a, b) =>
      (order.includes(b.name) ? 1 : 0) - (order.includes(a.name) ? 1 : 0) ||
      a.name.localeCompare(b.name),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [version] = process.argv.slice(2);
  if (!version) {
    console.error('Usage: node scripts/release-notes.mjs <version>');
    process.exit(1);
  }
  const root = fileURLToPath(new URL('..', import.meta.url));
  const notes = releaseNotes(version, readChangelogs(root), {
    repo: process.env.GITHUB_REPOSITORY ?? 'tenphi/uniaria',
  });
  if (notes === null) {
    console.error(`No changelog has version ${version}.`);
    process.exit(1);
  }
  process.stdout.write(notes);
}
