#!/usr/bin/env node
/**
 * Checks the `uniaria-build` skill (`../harness/skills/uniaria-build/`)
 * against the code and the docs it ships with, so it can't drift: every
 * `@uniaria/*` import in its examples names an entry its package exports
 * and names that entry exports, every docs page it points to is in the
 * docs `./agent-docs.mjs` writes, every entry in its table has a definition,
 * an element and a named hook, every pattern it lists is one
 * `checkPattern` takes, and every state attribute it lists is one a
 * component writes.
 *
 * Run by `pnpm check:harness`, after `./agent-docs.mjs`.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../../..');
const skill = path.resolve(
  import.meta.dirname,
  '../harness/skills/uniaria-build',
);
const docs = path.resolve(import.meta.dirname, '../docs');
const problems = [];

const files = [
  path.join(skill, 'SKILL.md'),
  ...readdirSync(path.join(skill, 'references')).map((name) =>
    path.join(skill, 'references', name),
  ),
];
const text = Object.fromEntries(
  files.map((file) => [path.relative(skill, file), readFileSync(file, 'utf8')]),
);

/** The source file a package's export points at, or undefined. */
function entryFile(specifier) {
  const [, scope, name, subpath] =
    /^(@uniaria)\/([^/]+)(?:\/(.+))?$/.exec(specifier) ?? [];
  if (!scope) return undefined;
  const folder = name === 'conformance' ? 'conformance' : `packages/${name}`;
  let manifest;
  try {
    manifest = JSON.parse(
      readFileSync(path.join(root, folder, 'package.json'), 'utf8'),
    );
  } catch {
    return undefined;
  }
  const target = manifest.exports?.[subpath ? `./${subpath}` : '.'];
  // An object's source, else its file (the CSS entries have no source).
  const source =
    typeof target === 'string'
      ? target
      : (target?.['uniaria-source'] ?? target?.default);
  return source && path.join(root, folder, source);
}

/** Whether a source file exports `name`, itself or from a file it re-exports. */
function exportsName(file, name, seen = new Set()) {
  if (seen.has(file)) return false;
  seen.add(file);
  let source;
  try {
    source = readFileSync(file, 'utf8');
  } catch {
    return false;
  }
  const word = new RegExp(`\\b${name}\\b`);
  for (const statement of source.match(/export\s[^;]*;/g) ?? []) {
    if (word.test(statement)) return true;
  }
  for (const [, from] of source.matchAll(/export \* from '([^']+)'/g)) {
    const next = path.resolve(path.dirname(file), from);
    const candidate = ['.ts', '.tsx', '/index.ts'].map(
      (ext) => `${next}${ext}`,
    );
    if (candidate.some((each) => exportsName(each, name, seen))) return true;
  }
  return false;
}

// Imports in the examples: the entry exists and exports each value name.
for (const [file, content] of Object.entries(text)) {
  for (const match of content.matchAll(
    /import (type )?(?:\{([^}]*)\} from )?'(@uniaria\/[^']+)'/g,
  )) {
    const [, isType, names = '', specifier] = match;
    const entry = entryFile(specifier);
    if (!entry || !statSync(entry, { throwIfNoEntry: false })) {
      problems.push(`${file}: ${specifier} is no entry of its package.`);
      continue;
    }
    for (const raw of names.split(',')) {
      const name = raw.replace(/^\s*type\s+/, '').trim();
      if (!name || isType || raw.trim().startsWith('type ')) continue;
      if (!exportsName(entry, name)) {
        problems.push(`${file}: ${specifier} exports no ${name}.`);
      }
    }
  }
}

// Docs pages it points to.
for (const [file, content] of Object.entries(text)) {
  for (const [page] of content.matchAll(
    /\b(?:components|guide|api)\/[\w-]+\.md\b/g,
  )) {
    if (!statSync(path.join(docs, page), { throwIfNoEntry: false })) {
      problems.push(`${file}: the docs have no ${page}.`);
    }
  }
}

// The table of components: a definition, an element and a named hook each.
const table = text['references/build-interface.md'];
for (const [, entry] of table.matchAll(/\| `([a-z-]+)` +\| `<uni-/g)) {
  const hook = `use${entry.replace(/(?:^|-)(\w)/g, (_, letter) => letter.toUpperCase())}`;
  for (const specifier of [
    `@uniaria/core/${entry}`,
    `@uniaria/elements/${entry}`,
  ]) {
    if (!entryFile(specifier)) {
      problems.push(`build-interface.md: ${specifier} is no entry.`);
    }
  }
  const react = entryFile(`@uniaria/react/${entry}`);
  if (!react || !exportsName(react, hook)) {
    problems.push(
      `build-interface.md: @uniaria/react/${entry} has no ${hook}.`,
    );
  }
}

// The patterns checkPattern takes.
const patternSource = readFileSync(
  path.join(root, 'packages/testing/src/pattern/check-pattern.ts'),
  'utf8',
);
const patterns = new Set(
  [
    ...(
      /export type Pattern =([^;]+);/.exec(patternSource)?.[1] ?? ''
    ).matchAll(/'([a-z-]+)'/g),
  ].map((match) => match[1]),
);
const listed = /Patterns: ([^.]+)\./.exec(text['references/testing.md'])?.[1];
const named = new Set(
  [...(listed ?? '').matchAll(/`([a-z-]+)`/g)].map((m) => m[1]),
);
for (const pattern of new Set([...patterns, ...named])) {
  if (!patterns.has(pattern) || !named.has(pattern)) {
    problems.push(
      `testing.md: its patterns differ from checkPattern's at "${pattern}".`,
    );
  }
}

// The state attributes it lists are ones a component writes.
const sources = [];
const walk = (folder) => {
  for (const name of readdirSync(folder)) {
    const file = path.join(folder, name);
    if (statSync(file).isDirectory()) walk(file);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) {
      sources.push(readFileSync(file, 'utf8'));
    }
  }
};
walk(path.join(root, 'packages/core/src'));
const all = sources.join('\n');
for (const [, attribute] of text['references/styling.md'].matchAll(
  /`(data-[a-z-]+)(?:="[^"]*")?`/g,
)) {
  if (
    ['data-uni', 'data-element', 'data-uni-part', 'data-key'].includes(
      attribute,
    )
  ) {
    continue;
  }
  if (!all.includes(`'${attribute}'`)) {
    problems.push(`styling.md: no component writes ${attribute}.`);
  }
}

if (problems.length) {
  console.error(problems.map((problem) => `❌ ${problem}`).join('\n'));
  process.exit(1);
}
console.log('✅ the uniaria-build skill matches the code and the docs');
