import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
  publishedReleaseNotes,
  publishedSource,
  publishedVersions,
  releaseNotes,
} from './release-notes.mjs';

const core = `# @uniaria/core

## 0.18.1

### Patch Changes

- [#5](https://example.test/5) A Listbox fix.

## 0.18.0

### Minor Changes

- [#2](https://example.test/2) A new Tree.

  It has rows.

- [#3](https://example.test/3) Typed events.

### Patch Changes

- [#4](https://example.test/4) A Menu fix.

## 0.17.0

### Minor Changes

- [#1](https://example.test/1) Something older.
`;

const react = `# @uniaria/react

## 0.18.1

### Patch Changes

- Updated dependencies [[\`def\`](https://example.test/def)]:
  - @uniaria/core@0.18.1

## 0.18.0

### Minor Changes

- [#3](https://example.test/3) Typed events.

### Patch Changes

- [#2](https://example.test/2) A new Tree.

  It has rows.

- Updated dependencies [[\`abc\`](https://example.test/abc)]:
  - @uniaria/core@0.18.0

## 0.17.0

### Patch Changes

- Updated dependencies []:
  - @uniaria/core@0.17.0
`;

const changelogs = [
  { name: '@uniaria/core', text: core },
  { name: '@uniaria/react', text: react },
];

describe('releaseNotes', () => {
  it('lists each change once, under its heaviest bump, with its packages', () => {
    expect(releaseNotes('0.18.0', changelogs, { repo: 'tenphi/uniaria' }))
      .toBe(`## Minor Changes

- [#2](https://example.test/2) A new Tree.

  It has rows.

  _\`@uniaria/core\`, \`@uniaria/react\`_

- [#3](https://example.test/3) Typed events.

  _\`@uniaria/core\`, \`@uniaria/react\`_

## Patch Changes

- [#4](https://example.test/4) A Menu fix.

  _\`@uniaria/core\`_

**Full changelog**: https://github.com/tenphi/uniaria/compare/v0.17.0...v0.18.0
`);
  });

  it('says so when only dependencies changed', () => {
    expect(releaseNotes('0.17.0', [changelogs[1]])).toBe(
      'No changes beyond updated dependencies.\n',
    );
  });

  it('reads only the version asked for', () => {
    const notes = releaseNotes('0.17.0', changelogs);
    expect(notes).toContain('Something older.');
    expect(notes).not.toContain('A new Tree.');
  });

  it('has no notes for a version no changelog has', () => {
    expect(releaseNotes('9.9.9', changelogs)).toBeNull();
  });

  it('takes the versions after the last published one, and compares from it', () => {
    const notes = releaseNotes('0.18.1', changelogs, {
      repo: 'tenphi/uniaria',
      isPublished: (version) => version !== '0.18.0',
    });
    expect(notes).toMatch(
      /^_With the changes of 0\.18\.0, versioned but never published\._\n/,
    );
    expect(notes).toContain('A Listbox fix.');
    expect(notes).toContain('A new Tree.');
    expect(notes).not.toContain('Something older.');
    // Once, under its heaviest bump.
    expect(notes.match(/Typed events/g)).toHaveLength(1);
    expect(notes).toContain(
      '**Full changelog**: https://github.com/tenphi/uniaria/compare/v0.17.0...v0.18.1',
    );
  });

  it('compares from the base it is given', () => {
    expect(
      releaseNotes('0.18.1', changelogs, {
        repo: 'tenphi/uniaria',
        base: 'abc123',
      }),
    ).toContain('https://github.com/tenphi/uniaria/compare/abc123...v0.18.1');
  });
});

const sourceCommit = '23ddd21ec9104ab160a9f3975ab9d46c8ba83cd9';

/** A registry that has `versions`, each published from `sourceCommit`. */
function registry(versions) {
  const requests = [];
  const fetch = async (url) => {
    requests.push(url);
    const json = (body) => ({ ok: true, json: async () => body });
    if (url === 'https://registry.npmjs.org/@uniaria%2fcore') {
      return json({
        versions: Object.fromEntries(versions.map((v) => [v, {}])),
      });
    }
    const attestation = /attestations\/@uniaria\/core@(.+)$/.exec(url);
    if (attestation && versions.includes(attestation[1])) {
      const statement = {
        predicate: {
          buildDefinition: {
            resolvedDependencies: [{ digest: { gitCommit: sourceCommit } }],
          },
        },
      };
      return json({
        attestations: [
          {
            predicateType:
              'https://github.com/npm/attestation/tree/main/specs/publish/v0.1',
            bundle: {},
          },
          {
            predicateType: 'https://slsa.dev/provenance/v1',
            bundle: {
              dsseEnvelope: {
                payload: Buffer.from(JSON.stringify(statement)).toString(
                  'base64',
                ),
              },
            },
          },
        ],
      });
    }
    return { ok: false, json: async () => ({}) };
  };
  return { fetch, requests };
}

describe('the published versions', () => {
  it('reads the versions npm has', async () => {
    const { fetch } = registry(['0.17.0', '0.18.1']);
    expect(await publishedVersions('@uniaria/core', { fetch })).toEqual(
      new Set(['0.17.0', '0.18.1']),
    );
  });

  it('reads the commit a version was published from', async () => {
    const { fetch } = registry(['0.17.0']);
    expect(await publishedSource('@uniaria/core', '0.17.0', { fetch })).toBe(
      sourceCommit,
    );
    expect(await publishedSource('@uniaria/core', '0.18.0', { fetch })).toBe(
      null,
    );
  });

  it('is unknown when the registry fails', async () => {
    const fetch = async () => {
      throw new Error('offline');
    };
    expect(await publishedVersions('@uniaria/core', { fetch })).toBe(null);
    expect(await publishedSource('@uniaria/core', '0.17.0', { fetch })).toBe(
      null,
    );
  });
});

describe('publishedReleaseNotes', () => {
  let root;
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  function workspace() {
    root = mkdtempSync(join(tmpdir(), 'release-notes-'));
    for (const [folder, name, text] of [
      ['core', '@uniaria/core', core],
      ['react', '@uniaria/react', react],
    ]) {
      mkdirSync(join(root, 'packages', folder), { recursive: true });
      writeFileSync(join(root, 'packages', folder, 'CHANGELOG.md'), text);
      writeFileSync(
        join(root, 'packages', folder, 'package.json'),
        JSON.stringify({ name }),
      );
    }
    return root;
  }

  it('spans a version npm never got, compared from the published source', async () => {
    // 0.18.0 was versioned and never published (#381).
    const { fetch } = registry(['0.17.0', '0.18.1']);
    const notes = await publishedReleaseNotes('0.18.1', workspace(), {
      repo: 'tenphi/uniaria',
      fetch,
    });
    expect(notes).toContain('A new Tree.');
    expect(notes).toContain(
      `https://github.com/tenphi/uniaria/compare/${sourceCommit}...v0.18.1`,
    );
  });

  it('falls back to every version and its tag without the registry', async () => {
    const fetch = async () => {
      throw new Error('offline');
    };
    const notes = await publishedReleaseNotes('0.18.1', workspace(), {
      repo: 'tenphi/uniaria',
      fetch,
    });
    expect(notes).not.toContain('A new Tree.');
    expect(notes).toContain(
      'https://github.com/tenphi/uniaria/compare/v0.18.0...v0.18.1',
    );
  });
});
