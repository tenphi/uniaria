/**
 * Every component is known everywhere it should be. Each entry point,
 * adapter and page lists the components by hand, and a list nobody checks
 * goes stale: the README missed three. A new component fails here until its
 * conformance runs in every adapter and its page and lists name it
 * (AGENTS.md → Component workflow).
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const folders = (path) =>
  readdirSync(new URL(path, root), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

/** A folder with only a spec is a component approved but not built yet. */
const isBuilt = (name) =>
  existsSync(new URL(`packages/core/src/components/${name}/index.ts`, root));

const components = folders('packages/core/src/components/').filter(isBuilt);

/** Components another one's suites and page cover, and which. */
const COVERED_BY = {
  radio: 'radio-group',
  'text-input': 'text-field',
  'number-input': 'number-field',
  'date-input': 'date-field',
  'time-input': 'time-field',
};
/** Components whose page is another's, though their suites are their own. */
const PAGE_OF = { ...COVERED_BY, 'disclosure-group': 'disclosure' };

const ADAPTERS = ['react', 'vue', 'elements'];

/** `tag-field` as prose writes it: `TagField`. */
const titleOf = (name) =>
  name.replace(/(^|-)(\w)/g, (_, _dash, letter) => letter.toUpperCase());

describe.each(components)('%s', (name) => {
  const isOwn = !(name in COVERED_BY);

  it.runIf(isOwn).each(ADAPTERS)('runs its conformance in %s', (adapter) => {
    const file = `packages/${adapter}/src/conformance/${name}.browser.test.ts`;
    expect(existsSync(new URL(file, root)), file).toBe(true);
  });

  it('has a documentation page', () => {
    const page = `docs/components/${PAGE_OF[name] ?? name}.mdx`;
    expect(existsSync(new URL(page, root)), page).toBe(true);
  });

  it
    .runIf(isOwn)
    .each([
      'README.md',
      'docs/guide/introduction.md',
      'docs/components/index.mdx',
    ])('is named in %s', (page) => {
    expect(read(page)).toMatch(new RegExp(`\\b${titleOf(name)}\\b`));
  });
});

it('has no conformance file for a component that is gone', () => {
  for (const adapter of ADAPTERS) {
    const files = readdirSync(
      new URL(`packages/${adapter}/src/conformance/`, root),
    ).map((file) => file.replace('.browser.test.ts', ''));
    expect(components).toEqual(expect.arrayContaining(files));
  }
});

/**
 * Phases decide which scenarios run, and a wrong one only skips them, so
 * nothing else tells of a misspelt name or a list somebody forgot
 * (docs/contributing/testing.md → Phases).
 */
describe('conformance phases', () => {
  /** The entries of `AHEAD` in an adapter's `conformance-run.ts`. */
  const aheadOf = (adapter) => {
    const [, entries] = read(
      `packages/${adapter}/src/conformance-run.ts`,
    ).match(/\nconst AHEAD\b[^=]*= \{\n(.*?)\n\};/s);
    return entries.split('\n').map((line) => {
      const [, name, phase] = line.match(/^ {2}'?([\w-]+)'?: (\d+),$/);
      return [name, Number(phase)];
    });
  };
  const withSuites = folders('conformance/src/');

  it.each(ADAPTERS)('%s names only components that have suites', (adapter) => {
    const names = aheadOf(adapter).map(([name]) => name);
    expect(names).not.toEqual([]);
    expect(withSuites).toEqual(expect.arrayContaining(names));
  });

  it('is the same in every adapter', () => {
    const [first, ...others] = ADAPTERS.map((adapter) =>
      Object.fromEntries(aheadOf(adapter)),
    );
    for (const other of others) expect(other).toEqual(first);
  });

  it('counts for a component that has suites', () => {
    const waitedFor = readdirSync(new URL('conformance/src/', root), {
      recursive: true,
    })
      .filter((file) => file.endsWith('.conformance.ts'))
      .flatMap((file) => [
        ...read(`conformance/src/${file}`).matchAll(/\bphaseOf: '([^']*)'/g),
      ])
      .map(([, name]) => name);
    expect(withSuites).toEqual(expect.arrayContaining(waitedFor));
  });
});
