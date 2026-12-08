/**
 * The notes of a GitHub release (#354): what the published packages'
 * changelogs say for the version. GitHub's generated notes list the pull
 * requests merged between two tags instead, which isn't what npm got when a
 * pull request lands after the version pull request.
 *
 * Each change shows once, under the heaviest bump it made, with the
 * packages it changed: Changesets writes a change into the changelog of
 * every package it bumps. "Updated dependencies" entries are left out,
 * since the packages share one version.
 *
 * A version can be versioned and never published (0.18.0 was, #381), so the
 * notes take every section back to the last version npm has, and the link
 * that ends them compares the source npm published that version from (its
 * provenance) with this one: the tag of a version that never shipped
 * doesn't exist, and older tags went on `main`, not the published commit
 * (#354).
 *
 * Usage: `node scripts/release-notes.mjs <version>` prints the notes the
 * release workflow posts.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KINDS = ['Major Changes', 'Minor Changes', 'Patch Changes'];

/**
 * The sections of a changelog from `version`'s `## <version>` heading down
 * to the first older version `isPublished` accepts: the versions, newest
 * first, their lines, and that published version, if any.
 */
function sectionsOf(text, version, isPublished) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.trim() === `## ${version}`);
  if (start === -1) return null;
  const versions = [version];
  let end = lines.length;
  let previous = null;
  for (let index = start + 1; index < lines.length; index += 1) {
    const heading = /^## (\S+)/.exec(lines[index]);
    if (!heading) continue;
    if (isPublished(heading[1])) {
      end = index;
      previous = heading[1];
      break;
    }
    versions.push(heading[1]);
  }
  return {
    lines: lines.slice(start + 1, end).filter((line) => !/^## /.test(line)),
    versions,
    previous,
  };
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
 *
 * - `isPublished(version)` says whether an older version reached npm; the
 *   notes also hold the sections of every version after the last one that
 *   did. Without it, every version did.
 * - `base` is the ref the link compares from, by default that last
 *   published version's tag.
 */
export function releaseNotes(
  version,
  changelogs,
  { repo, isPublished = () => true, base } = {},
) {
  /** @type {Map<string, { kind: string, text: string, packages: string[] }>} */
  const changes = new Map();
  let previous = null;
  let skipped = [];
  let hasVersion = false;
  for (const { name, text } of changelogs) {
    const section = sectionsOf(text, version, isPublished);
    if (!section) continue;
    hasVersion = true;
    previous ??= section.previous;
    if (section.versions.length > skipped.length + 1) {
      skipped = section.versions.slice(1);
    }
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
  if (skipped.length > 0) {
    const list = skipped.toReversed().join(', ');
    blocks.push(
      `_With the changes of ${list}, versioned but never published._`,
    );
  }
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
  if (changes.size === 0)
    blocks.push('No changes beyond updated dependencies.');
  const from = base ?? (previous && `v${previous}`);
  if (repo && from) {
    blocks.push(
      `**Full changelog**: https://github.com/${repo}/compare/${from}...v${version}`,
    );
  }
  return `${blocks.join('\n\n')}\n`;
}

const REGISTRY = 'https://registry.npmjs.org';

/**
 * The versions of `name` on npm, or `null` when the registry can't say:
 * the notes then count every version as published, as before #381.
 */
export async function publishedVersions(
  name,
  { fetch = globalThis.fetch } = {},
) {
  try {
    const response = await fetch(`${REGISTRY}/${name.replace('/', '%2f')}`, {
      headers: { accept: 'application/vnd.npm.install-v1+json' },
    });
    if (!response.ok) return null;
    const { versions } = await response.json();
    return new Set(Object.keys(versions ?? {}));
  } catch {
    return null;
  }
}

/**
 * The commit npm published `name@version` from, read from its provenance,
 * or `null` without one.
 */
export async function publishedSource(
  name,
  version,
  { fetch = globalThis.fetch } = {},
) {
  try {
    const response = await fetch(
      `${REGISTRY}/-/npm/v1/attestations/${name}@${version}`,
    );
    if (!response.ok) return null;
    const { attestations = [] } = await response.json();
    for (const { predicateType, bundle } of attestations) {
      if (!predicateType.startsWith('https://slsa.dev/provenance/')) continue;
      const payload = bundle?.dsseEnvelope?.payload;
      if (!payload) continue;
      const { predicate } = JSON.parse(
        Buffer.from(payload, 'base64').toString('utf8'),
      );
      const commit =
        predicate?.buildDefinition?.resolvedDependencies?.[0]?.digest
          ?.gitCommit;
      if (/^[0-9a-f]{40}$/.test(commit ?? '')) return commit;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * The notes the release workflow posts for `version`: the changelogs in
 * `root`, back to the last version `@uniaria/core` has on npm, compared
 * from the commit that version was published from, else from its tag.
 * `@uniaria/core` because every package shares its version and it was
 * published first.
 */
export async function publishedReleaseNotes(
  version,
  root,
  { repo, fetch = globalThis.fetch } = {},
) {
  const changelogs = readChangelogs(root);
  const published = await publishedVersions('@uniaria/core', { fetch });
  const isPublished = published
    ? (candidate) => published.has(candidate)
    : undefined;
  const notes = releaseNotes(version, changelogs, { repo, isPublished });
  if (notes === null || !published) return notes;
  const previous = changelogs
    .map(({ text }) => sectionsOf(text, version, isPublished)?.previous)
    .find(Boolean);
  if (!previous) return notes;
  const base = await publishedSource('@uniaria/core', previous, { fetch });
  return base
    ? releaseNotes(version, changelogs, { repo, isPublished, base })
    : notes;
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
  const notes = await publishedReleaseNotes(version, root, {
    repo: process.env.GITHUB_REPOSITORY ?? 'tenphi/uniaria',
  });
  if (notes === null) {
    console.error(`No changelog has version ${version}.`);
    process.exit(1);
  }
  process.stdout.write(notes);
}
