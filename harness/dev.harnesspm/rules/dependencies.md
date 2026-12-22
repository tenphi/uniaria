---
description: 'Which dependencies are approved, and how they are updated'
paths:
  [
    '/package.json',
    '/packages/*/package.json',
    '/apps/*/package.json',
    '/pnpm-workspace.yaml',
  ]
---

# Dependencies

## Dependencies

Small utilities are built in-house; only large, domain-heavy packages are
reused. The approved runtime dependencies are:

| Package                     | Used for                                                         |
| --------------------------- | ---------------------------------------------------------------- |
| `@internationalized/number` | Locale-aware number parsing and formatting (NumberField, Slider) |
| `@internationalized/date`   | Calendars and date math (later date components)                  |
| `@tanstack/virtual-core`    | Virtualization (see Collections)                                 |

`@tanstack/virtual-core` is a development dependency bundled into
`@uniaria/core/virtual`, with `process.env.NODE_ENV` compiled out of its
files only, and pinned to one exact version (3.19.13). Upgrade it by hand
once a newer release passes the 14-day release-age policy and the
virtualization scenarios.

The documentation site's (owner, 2026-10-19): `@tenphi/cookbook`, `astro`
and `vite` in `apps/docs`, and `@tenphi/eslint-plugin-tasty` at the root.
`@uniaria/styles`' (owner, 2026-10-19): `@tenphi/tasty` and `@tenphi/glaze`,
as optional peers and development dependencies. `@uniaria/vue`'s (owner,
2026-10-21): `vue`, a peer (`^3.5.0`) and a development dependency. The
owner's own `@tenphi/*` packages are exempt from the 14-day release age
(`minimumReleaseAgeExclude` in `pnpm-workspace.yaml`).

Approved development dependencies for testing: `@guidepup/virtual-screen-reader`,
`@guidepup/guidepup`, `@guidepup/playwright`, and `react-aria` in
`@uniaria/react` for the comparison with React Aria only (owner request,
2026-10-15). `@ui-sdk/core` and `@ui-sdk/web`, at the version the agent
bridge pins, record its protocol fixtures and nothing else (owner,
2026-12-03, the agent bridge spec), exempt from the release age since UI
SDK moves fast in beta (owner, 2026-12-04). `@harnesspm/cli` at the root, for the
agent harness (owner, 2026-12-03, #89), exempt from the release age with
the owner's other namespaces. `oxlint` at the root replaces ESLint and
its plugins (owner, 2026-12-08). **Any other dependency needs the
owner's approval**, including small utility packages, Lit, state libraries
(nanostores, signals) and Zag.js packages.

Dependabot's pull requests wait for now (owner, 2026-10-21): leave them
open. When they resume, agents review them: land updates on `main` once CI
passes, and fix what they break (run `pnpm dedupe` when a workspace package
keeps the old version as a peer). Dependabot skips major versions of the
packages that set what we support (owner, 2026-10-15): `@types/node`, which
follows the oldest Node in `engines`; React and its types (@uniaria/react's
peer range); TypeScript (consumers' declarations); and
Vitest (@uniaria/testing's peer range). Raise those by hand only for a concrete
need, since the packages must keep working with older toolchains, SSR on older
React and Node included. Other major versions come as pull requests: take them
when CI passes after the fixes they need.
