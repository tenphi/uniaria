import { describe, expect, it } from 'vitest';

import { releaseNotes } from './release-notes.mjs';

const core = `# @uniaria/core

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
});
