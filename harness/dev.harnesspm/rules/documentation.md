---
description: "The documentation site, its demos, and the harness UniAria ships to its users' agents"
paths: ['/docs/**', '/apps/docs/**', '/packages/core/harness/**']
---

# Documentation

## Documentation

The site is built by `apps/docs` with [Cookbook](https://cookbook.tenphi.me),
an Astro toolkit, from the pages in `docs/` (owner, 2026-10-19). CI
validates and builds it; the owner publishes it to https://uniaria.tenphi.me
by hand (`.github/workflows/pages.yml`, on `main`). `docs/contributing/` is the
readable overview of the root AGENTS.md and its rules for people; those stay
the binding ones.

- **Pages.** `docs/guide/`, `docs/components/<name>.mdx` (one per component,
  in the order and shape of `docs/components/button.mdx`), `docs/api/` and
  `docs/contributing/`. Navigation tabs are in `apps/docs/docs.config.ts`.
  Folders starting with `_` aren't published: `docs/_internal/` holds what
  agents need and readers don't.
- **Accuracy.** Pages are written for people using UniAria, from the code
  first and the spec second; no "Resolved questions", owner decisions or
  internal names outside `docs/contributing/`. A change to a component's
  behavior or API updates its page in the same commit.
- **Live demos** run the custom elements: `docs/components/demos/<page>.html`,
  `.css` and `.js`, imported with `?raw` into Cookbook's `<Preview>`, whose
  `scripts` prop inlines `/demo/<page>.js` into the sandboxed frame.
  `apps/docs/demo/<page>.ts` imports the elements a page's demos register;
  `apps/docs/scripts/build-demo.mjs` bundles each from the workspace sources
  into `apps/docs/public/demo/` (gitignored) before `dev` and `build`. Each
  component's demo imports its default styles, `uniaria-styles:<name>,…`,
  which the script builds with `@uniaria/styles`' `buildCss()`, so its CSS
  holds only the page's layout.
- **The site's own styling** is Tasty only: Cookbook's build rejects any other
  CSS. `oxlint.config.ts` lints `apps/docs` with the Tasty plugin's strict
  rules, against the tokens, states and presets `apps/docs/tasty.config.ts`
  reads from the theme.

## Agent harness

UniAria ships guidance to its users' coding agents, and takes it from what
it builds on, through [harnesspm](https://harnesspm.tenphi.me) (owner,
2026-12-03, #89).

- **What users get.** `@uniaria/core` publishes `harness/`: one short
  always-on rule (`harness/dev.harnesspm/rules/usage.md`; keep it under
  700 bytes), the `uniaria-build` skill (`harness/skills/uniaria-build/`:
  a routing `SKILL.md` and references read on demand, #94) and the docs of
  the installed version. `packages/core/scripts/check-skill.mjs` checks
  every import, entry, docs page, pattern and state attribute the skill
  names against the code, in `pnpm check:harness`. A change to the skill
  is measured with `apps/agent-eval` (its README).
  `packages/core/scripts/agent-docs.mjs` writes those docs on pack, from
  the guide, component and API pages in `docs/`, as plain Markdown with an
  `llms.txt` index, into `packages/core/docs/` (gitignored). A new page in
  those folders ships with no change here; a new docs folder needs one.
  `pnpm check:harness` writes them and validates the harness; CI runs it.
- **What this repository's agents get.** The root `AGENTS.md`, kept short
  because every session reads it, and the rules in `harness/`, which it maps
  by section (owner, 2026-12-22). A rule for some changes only goes into the
  file for those changes, with `paths` in its frontmatter; run
  `pnpm exec harnesspm sync` after. `scripts/agent-rules.test.mjs` checks the
  map, the length and every section code and specs cite.
- **What this repository gets from its packages.** `harnesspm.json` at the root, and a
  `postinstall` that runs `harnesspm sync`: the rules, docs and skills of
  Tasty, Glaze, Cookbook and the Tasty lint plugin, for the installed
  versions, in the managed block at the end of each workspace's
  `AGENTS.md`. Never edit a block or `harnesspm.lock.json` by hand: change
  the source and run `pnpm exec harnesspm sync`. CI runs `sync --check`.
  Whether a package's tools run (`trust` in `harnesspm.json`) is the
  owner's decision, never an agent's: the owner trusts Tasty, Glaze and the
  Tasty lint plugin (2026-12-04).
