---
description: 'Which tests to write, where they run, and render counts'
paths:
  [
    '/packages/**/*.test.ts',
    '/packages/**/*.test.tsx',
    '/scripts/*.test.mjs',
    '/vitest.config.ts',
  ]
---

# Testing

## Testing

- Tests live next to the code: `*.test.ts(x)` runs in Node with no DOM;
  `*.browser.test.ts(x)` runs in Chromium, Firefox and WebKit.
- Import test functions explicitly from `vitest`; there are no globals.
- Interactions are tested in real browsers, not in a simulated DOM.
- React and Vue tests count renders: an internal interaction (hover, press, focus,
  highlight, opening an overlay) re-renders the owning component zero times.
  `render-counts.browser.test` in both adapters lists the exact renders of a
  component that reads all its state, among 20 of them (owner, 2026-12-22):
  add a new component there, and raise a number only for a new public state.
- Spoken output is checked with `@guidepup/virtual-screen-reader` in CI on
  every push. Real screen readers run nightly
  (`.github/workflows/screen-readers.yml`): VoiceOver on macOS and NVDA on
  Windows, both with Chromium, driven through `@guidepup/guidepup` in the
  `screen-readers` Vitest project, which exists only when
  `UNIARIA_SCREEN_READERS` is set. It runs the scenarios that declare
  `needs: ['screenReader']`, and only those. Running it locally would change
  the machine's privacy settings, so check a change with a manual run of the
  workflow; its `discover` input logs what the reader holds for the focus
  after each key, for writing a new scenario. A night with no new commit on
  `main` skips it.
- CI plans the browser jobs from how long each file took in the last run
  (`scripts/test-shards.mjs`; owner, 2026-12-22), so never assign files to
  jobs by hand. Its `shards` job fails when a file runs in no job, one file
  outgrows a job, or the tests need more jobs than `MAX_JOBS`: fix the cause
  it names, and raise a limit only with the owner's approval.
- Every component has a conformance file in each adapter,
  `packages/<adapter>/src/conformance/<name>.browser.test.ts`, that imports
  only what its scenarios render, so `pnpm check` reruns what a change
  reaches. `scripts/components.test.mjs` checks the files, the page and the
  lists that name each component.
- Test a virtualized list in a scroller with a `max-height`, and with a list
  that scrolls by itself, as the default styles have it. A fixed height hides
  rows that take no height, and a list that scrolls inside its scroller.
- The mouse stays where a test leaves it, and hovers what the next one
  renders there. `packages/testing/src/test-setup.ts` takes it away after
  each file. Between tests of one file, call `releaseInput()` in `afterEach`.
- If one engine fails to launch locally, run the others by project name
  (`browser (chromium)`, `browser (webkit)`) and rely on CI for the rest.
