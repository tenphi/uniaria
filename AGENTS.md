# AGENTS.md — UniAria

UniAria is a framework-agnostic headless UI library. Component behavior (state,
keyboard, focus, ARIA, dismissal, selection) is written once in plain
TypeScript; thin adapters bind it to React, to Vue and to light-DOM custom
elements.
Internal state changes never re-render a framework component: they go straight
to the DOM, and a component re-renders only for state it reads explicitly.
This is the reason UniAria exists.
Styling is out of scope: every part exposes its part markers and state
attributes for the design system to target. UniAria is not a styling library:
the consumer's CSS comes separately and binds to the tokens UniAria provides
(state attributes, CSS variables, public state), so it can change with state.
Specs list those tokens, never a look (owner, 2026-10-16). UniAria ships CSS
only where a behavior can't work without it, and as little as possible.
Per-element rules go inline and yield to an inline value the consumer set
(press sets `touch-action: pan-x pan-y pinch-zoom` on pressable parts). A rule
that must be global is adopted as a constructed stylesheet inside an anonymous
`@layer`, so any consumer CSS wins, and only while the behavior is active.
The optional `@uniaria/styles` package (owner, 2026-10-19) gives every
component a default look, written against those same tokens; no other package
depends on it, and specs still list no look.

UniAria is built by AI agents. The owner, **@tenphi**, approves specs and reviews
APIs at phase gates. Manual screen-reader testing is deferred until the
approach proves viable (owner, 2026-10-15): no gate waits on it. Read this
whole file before changing anything, and the rules for what you change
(Where the rules are): together they are the binding summary of the design.

## Goals

In this order (owner, 2026-12-22):

1. **A complete library.** Enough behaviors that a person who builds custom
   components, in their app or on a [Cookbook](https://cookbook.tenphi.me)
   site, finds what they need here: every common component, the blocks they
   are made of (`@uniaria/core/dom`), and motion. Between two pieces of work,
   prefer the one that covers a case nothing here covers yet.
2. **The quality of what is there.** The same behavior in every adapter,
   checked by conformance; no render for internal state; small bundles.
3. **Replacing React Aria in Cube UI Kit**, once the library covers what UI
   Kit needs. UI Kit still shows which cases are real (Component workflow).

[The roadmap](docs/contributing/roadmap.md) says what comes next.

## Design source

- The full design doc lives in the owner's Claude Docs. A local snapshot may
  exist at `specs/design.md`. `specs/` is gitignored, so it may be missing in
  your checkout; never commit anything under it.
- This file and the rules it points to are the contract for agents. If they
  and the design doc disagree, stop and ask the owner.

## Where the rules are

Read the rules for what you change before you change it. Claude Code loads
most of them when you open a matching file; other agents read them here. Code
and specs cite a section by its name ("root AGENTS.md → Part markers"): this
table says which file has it. The rules bind as this file does.

| Sections                                                                       | Read before you change                            | File                                                                   |
| ------------------------------------------------------------------------------ | ------------------------------------------------- | ---------------------------------------------------------------------- |
| Behavior lives in definitions, Controlled and uncontrolled values, Collections | a definition, its props, values or items          | [definitions.md](harness/dev.harnesspm/rules/definitions.md)           |
| No re-renders for internal state, Store, Part props, Part markers              | the runtime, the binder, an adapter or part props | [state-and-parts.md](harness/dev.harnesspm/rules/state-and-parts.md)   |
| Composition between instances                                                  | how a component finds its owner or a linked one   | [owners-and-links.md](harness/dev.harnesspm/rules/owners-and-links.md) |
| DOM, lifecycle and SSR, Overlays and positioning                               | ids, lifecycle, SSR, an overlay or positioning    | [dom-and-overlays.md](harness/dev.harnesspm/rules/dom-and-overlays.md) |
| Custom elements (light DOM)                                                    | `@uniaria/elements`, or a prop an element reads   | [custom-elements.md](harness/dev.harnesspm/rules/custom-elements.md)   |
| Component workflow                                                             | a component to add, or a name to choose           | [components.md](harness/dev.harnesspm/rules/components.md)             |
| Conformance, The mount contract                                                | `conformance/`, or an adapter's mount contract    | [conformance.md](harness/dev.harnesspm/rules/conformance.md)           |
| Testing                                                                        | tests                                             | [testing.md](harness/dev.harnesspm/rules/testing.md)                   |
| Dependencies                                                                   | a dependency, or a Dependabot pull request        | [dependencies.md](harness/dev.harnesspm/rules/dependencies.md)         |
| Reference material, Reference repos                                            | how another library solves it                     | [references.md](harness/dev.harnesspm/rules/references.md)             |
| Documentation, Agent harness                                                   | the site, or what UniAria ships to agents         | [documentation.md](harness/dev.harnesspm/rules/documentation.md)       |

## Packages

| Package                | Path                | Contents                                                                                                                                                                                                       | Published |
| ---------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `@uniaria/core`        | `packages/core`     | Runtime (`.`), DOM binder (`./dom`), collections (`./collections`), virtualizer (`./virtual`), agent bridge (`./agent`), history (`./history`), motion (`./motion`), one subpath per component (`./button`, …) | Yes       |
| `@uniaria/react`       | `packages/react`    | Generic `useBehavior(definition, props)` and `useBehaviorState(instance, selector)`, `mergeProps`, named hooks per component (`./button`: `useButton`); peer `react` ≥ 18                                      | Yes       |
| `@uniaria/vue`         | `packages/vue`      | The same two composables for Vue, called in `setup()`, and named ones per component (`./button`); peer `vue` ≥ 3.5; its own `spec.md`                                                                          | Yes       |
| `@uniaria/elements`    | `packages/elements` | Generic `defineElement(definition, options)`; light DOM, `uni-` prefix by default; one registering entry per component that has an element (`./button`)                                                        | Yes       |
| `@uniaria/testing`     | `packages/testing`  | The mount contract, the conformance runner, virtual and real screen-reader helpers; development only                                                                                                           | Yes       |
| `@uniaria/styles`      | `packages/styles`   | Optional default styles: prebuilt CSS (`./css`), a Tasty style object per component (`./button`), the palette; its own `spec.md`                                                                               | Yes       |
| `@uniaria/conformance` | `conformance`       | Adapter-agnostic scenarios every adapter must pass                                                                                                                                                             | No        |

All published packages share one version (Changesets `fixed` group). Each
package has its own short `AGENTS.md` with local rules.

## Project structure

```
uniaria/
├── packages/
│   ├── core/
│   │   ├── src/
│   │   │   ├── index.ts            Runtime public API (re-exports runtime/)
│   │   │   ├── runtime/            Store, bindables, defineBehavior, instances — DOM-free
│   │   │   ├── collections/        Keys, navigation, selection, typeahead — DOM-free
│   │   │   ├── dom/                Interaction layer and positioning
│   │   │   └── components/<name>/  spec.md, definition, tests (created per component)
│   │   ├── types/host.d.ts         Host globals the DOM-free core may use
│   │   ├── tsconfig.json           Whole package, with DOM lib
│   │   ├── tsconfig.core.json      runtime/ + collections/ without DOM lib
│   │   └── tsdown.config.ts
│   ├── react/
│   ├── vue/                        Vue adapter; spec.md there
│   ├── elements/
│   ├── testing/
│   └── styles/                     Optional default styles; spec.md there
├── conformance/                    Scenarios; changed only as Conformance allows
├── apps/docs/                      The documentation site (Cookbook); see Documentation
├── apps/agent-benchmark/           UI SDK's agent benchmark screen, built with the elements
├── apps/agent-eval/                Agents build with only the uniaria-build skill; tests judge them
├── harness/                        The rules this file points to (Where the rules are)
├── docs/                           The site's pages (Markdown and MDX)
│   └── _internal/                  Not published: the spec template, and
│                                   interaction-layer.md (what dom/ must do; status)
├── scripts/                        Repo checks run by CI
├── specs/                          Owner's local design notes (gitignored)
├── references/                     Read-only clones of related repos (gitignored)
├── oxlint.config.ts                Includes the architecture boundary rules
├── vitest.config.ts                `node` and `browser` projects
├── .size-limit.js                  Bundle sizes per entry point (`pnpm size`)
├── .size-limits.json               The limits CI holds them to
├── tsconfig.base.json
└── pnpm-workspace.yaml             Workspace + 14-day minimum release age
```

## Commands

| Command                                          | Description                                                                                |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `pnpm install`                                   | Install. Versions younger than 14 days are refused on purpose.                             |
| `pnpm build`                                     | Build every published package with tsdown (ESM, `.d.ts`, sourcemaps).                      |
| `pnpm check`                                     | Check what CI would fail on, before a push (see Before pushing changes).                   |
| `pnpm test`                                      | All tests: `node` project, then `browser` (Chromium, Firefox, WebKit).                     |
| `pnpm test:node`                                 | Only the DOM-free tests.                                                                   |
| `pnpm test:browser`                              | Only the browser tests.                                                                    |
| `pnpm vitest run --project "browser (chromium)"` | One browser engine.                                                                        |
| `pnpm test:setup`                                | Install the Playwright browsers.                                                           |
| `pnpm typecheck`                                 | Type-check every package, including the DOM-free core config.                              |
| `pnpm lint` / `pnpm lint:fix`                    | Oxlint, including architecture boundaries.                                                 |
| `pnpm format` / `pnpm format:check`              | Prettier.                                                                                  |
| `pnpm hygiene`                                   | Lint, format check and typecheck in one go, each cached in `node_modules/.cache`.          |
| `pnpm check:conformance`                         | Check that no unpushed commit changes both conformance and implementation. CI runs it too. |
| `pnpm check:harness`                             | Write the docs `@uniaria/core` ships to agents and validate its harness. CI runs it too.   |
| `pnpm metadata`                                  | Rewrite `@uniaria/elements`' editor metadata. `pnpm test:node` fails while it is stale.    |
| `pnpm size`                                      | Build, then report each entry point's bundle size (size-limit, `.size-limit.js`).          |
| `pnpm size:check`                                | On a build: fail when a bundle is over its limit. CI runs it.                              |
| `pnpm size:limits`                               | On a build: give a limit to a new entry, or to one over its own (Before pushing changes).  |
| `pnpm references [name ...]`                     | Clone or update the reference repos (see Reference repos).                                 |
| `pnpm changeset`                                 | Create a changeset for a user-visible package change (Before pushing changes).             |
| `pnpm -C apps/docs dev`                          | The documentation site with live reload (see Documentation).                               |
| `pnpm -C apps/docs validate`                     | Type check, Cookbook's checks, the production build and its output checks. CI runs it.     |

## Stack

- **Language:** TypeScript 6 (strict, `noUncheckedIndexedAccess`,
  `verbatimModuleSyntax`). Not TypeScript 7 yet: TypeScript's major
  versions are raised by hand (Dependencies).
- **Build:** [tsdown](https://tsdown.dev) per package — ESM only, `.d.ts`,
  sourcemaps.
- **Test:** Vitest 5. `node` project for pure logic, `browser` project in real
  Chromium, Firefox and WebKit through Playwright.
- **Lint:** [Oxlint](https://oxc.rs) (`oxlint.config.ts`; owner,
  2026-12-08): ESLint's and typescript-eslint's recommended rules as Oxlint
  implements them, the architecture boundaries, and the Tasty plugin's
  rules through `jsPlugins`. It reads `eslint-disable` comments too.
- **Format:** Prettier — single quotes, semicolons, trailing commas, 80 cols.
- **Versioning:** Changesets with `@changesets/changelog-github`. Every
  user-visible change to a published package carries a changeset (Before
  pushing changes); the owner releases them in batches (Releasing).
- **Package manager:** pnpm 11 workspaces. Node ≥ 22.

Workspace packages resolve each other's `src/` through the `uniaria-source`
export condition (set in `tsconfig.base.json` and `vitest.config.ts`), so
typechecking and tests never need a build.

## Architecture rules

These are design decisions, not preferences. Changing any of them needs the
owner's approval. In short, with the details in the rules below:

- **Internal state renders nothing.** The binder writes it to the DOM; a
  React or Vue component renders only for state it reads.
- **Behavior lives in a definition** (`defineBehavior` in
  `packages/core/src/components/`). Adapters hold no component-specific
  behavior. A composite composes definitions with `ctx.use()`, never copies
  one.
- **Every stateful value is a bindable.** A controlled one changes only when
  the consumer changes it: never assume a requested change took effect.
- **Contexts carry instances, never state.**
- **The consumer owns their markup:** content, `class`, ids and attributes.
  UniAria writes ARIA state, state attributes and part markers, and removes
  only what it wrote. Elements are light DOM, and never create, move or
  remove a node they didn't create.
- **Overlays use the top layer.** Only `dom/` may stop an event's
  propagation.
- **An idle component costs nothing,** and nothing touches `document` or
  `window` at module scope.

### Layers

```
@uniaria/react, @uniaria/vue, @uniaria/elements  →  components/  →  dom/  →  runtime/, collections/
```

An arrow means "may import". Nothing imports upward. `runtime/` and
`collections/` compile without the DOM lib (`tsconfig.core.json`): no
`document`, `window`, `Event` or element types, as values or as types. The only
host globals allowed there are listed in `types/host.d.ts`; everything else
reaches the core through `ctx.env`. Framework imports never appear in
`@uniaria/core`. Oxlint enforces the import rules.

## Code conventions

- Booleans read as predicates, in public API and inside the code alike:
  `is…` for states (`isDisabled`, `isOpen`, `isPressed`), `should…`,
  `has…`, `allows…` or `can…` for behavior (`shouldPreventFocusOnPress`,
  `hasArrow`). This covers props, public state, options, variables,
  parameters and functions that return booleans. DOM-defined names stay as
  the DOM has them (`shiftKey`, the `disabled` attribute).
- Use only web platform features that are Baseline widely available. A newer
  feature is allowed only behind feature detection, with a fallback that
  keeps the behavior working, or behind a page-wide setting the consumer
  opts into (`dom/settings.ts`, such as CSS mode for positioning; owner,
  2026-10-16). Check with the `web-features` development
  dependency:
  `node -e "import('web-features').then(({features: f}) => console.log(f['<id>'].status))"`.
  `baseline: 'high'` is widely available; `low` and `false` need the
  fallback. A feature's `status.by_compat_key` covers its single APIs, which
  can lag the feature (`api.KeyboardEvent.isComposing`, under
  `keyboard-events`, is only `low`).
- Each module starts with a JSDoc block stating its responsibility (and the
  design decision it implements, if any). Keep it in sync with behavior.
- Functional style: factories and plain objects. The only classes are custom
  element classes created inside `defineElement`.
- `consistent-type-imports`; extensionless relative imports.
- Unused variables prefixed with `_` are allowed.
- Comments explain why, not what.
- Public exports are deliberate: export from an entry's `index.ts` only what
  consumers need.

## Stop and ask the owner

Before any of these, stop and ask the owner in the conversation:

- Starting a component without an approved spec.
- Any change to `conformance/`, except new scenarios for a bug
  (Conformance).
- Changing the runtime contract (`defineBehavior`, bindables, store, part
  props) or the custom-element contract.
- Adding a dependency not in the approved list.
- Changing `oxlint.config.ts` boundary rules, `tsconfig.core.json`,
  `types/host.d.ts`, `pnpm-workspace.yaml` or anything in `scripts/` and
  `.github/`.
- Deviating from the WAI-ARIA Authoring Practices pattern for a component.
- Anything that contradicts this file or the rules it points to.

## Not set up yet

Planned by the design, added when the owner asks: public API reports (API
Extractor).

## Releasing

Only the owner releases. `.github/workflows/release.yml` runs by hand, never
on a push (`gh workflow run release.yml` on `main`). With changesets in
`.changeset/`, a run opens or updates the "chore: version packages" pull
request; once it is merged, the next run publishes the new versions to npm
with trusted publishing and creates the GitHub release. It doesn't test the
commit again: it fails unless CI passed on it, so start it once that run
has. The published packages share one version, the `fixed`
group in `.changeset/config.json`. The documentation site deploys on its own,
also by hand (`gh workflow run pages.yml` on `main`).

## Before pushing changes

Since the first release (owner, 2026-10-21), work lands through pull
requests, and bigger ones: a branch per piece of work, carrying all of it
(a spec's implementation, its tests, docs and changeset) rather than a pull
request per commit. The owner merges and releases. Follow
[`.cursor/commands/submit-changes.md`](.cursor/commands/submit-changes.md).
At minimum:

1. **Branch** from an up-to-date `main`.
2. **Commit** with Conventional Commits (`feat`, `fix`, `refactor`, `test`,
   `docs`, `chore`, `perf`, `ci`); scope is the component or layer
   (`feat(checkbox): …`, `fix(runtime): …`). Conformance scenarios and
   implementation go in separate commits, and separate pull requests
   (Conformance).
3. **Changeset.** `pnpm changeset` for every user-visible change to a
   published package: `minor` for a feature or a breaking change while
   versions are 0.x, `patch` for the rest. Tests, docs and tooling need
   none.
4. `pnpm check` (`scripts/check.mjs`) passes. Side by side, it runs lint,
   the format check and the type check (cached, so they re-check only what
   changed), the DOM-free tests, `pnpm check:conformance` on the branch's
   commits, the agent harness's checks and, when the branch changes the
   site, its checks; then the
   browser tests the branch's changes reach, in Chromium. Fix what it
   reports and commit again. For a change one engine may break, also run
   its tests there (`pnpm vitest run --project "browser (webkit)" <files>`).
5. **Bundle size.** Limits stand 15% above each bundle's size when set, so a
   small change never needs a new one (owner, 2026-12-22). When CI says a
   bundle is over its limit, first make it smaller; if the size is worth it,
   `pnpm build && pnpm size:limits` sets the new limit, and the pull request
   says what the size buys. Never raise one that isn't exceeded.
6. **Push** the branch and open a pull request against `main` with
   `gh pr create`. CI runs every test in every engine: make sure it passes,
   fixing a failure in a follow-up commit, and leave the merge to the
   owner.

<!-- BEGIN:harnesspm — generated by `harnesspm sync`. Do not edit. To change a rule, run `npx -y @harnesspm/cli why <ID>`. -->

- Every package of this harness: `npx -y @harnesspm/cli help`. A package's rules and tools in full: `npx -y @harnesspm/cli help <package>`.
- Run a tool: `npx -y @harnesspm/cli run <tool> [args]`. Its options: `npx -y @harnesspm/cli help <tool>`.
- From outside this folder, add `-C <path to this folder>` before `help` or `run`.

## Workspaces

These folders have harness rules of their own in their `AGENTS.md`: `apps/agent-benchmark`, `apps/agent-eval`, `apps/docs`, `conformance`, `packages/core`, `packages/elements`, `packages/react`, `packages/styles`, `packages/testing`, `packages/vue`. Read a folder's `AGENTS.md` before you change files in it.

## @harnesspm/cli

- Always-on rule: Files generated by harnesspm — Never edit outputs, Run sync after a change. Read it with `help @harnesspm/cli` (harnesspm:rules/generated-files)
- When editing `harnesspm.json`, `harnesspm.local.json`, `harness/**`, read node_modules/.harnesspm/pkgs/@harnesspm/cli/harness/dev.harnesspm/rules/harnesspm-config.md — How to change harnesspm configuration and harness files safely (harnesspm:rules/harnesspm-config)
- Docs: .harnesspm/docs/harnesspm/llms.txt (harnesspm:docs)

## @tenphi/eslint-plugin-tasty

- Docs: .harnesspm/docs/tasty-lint/llms.txt (tasty-lint:docs)
- Tool: `tasty-lint:check` — Lint files or folders with only the tasty/* rules, as the project's Oxlint or ESLint config sets them (else the recommended preset, or --strict), and print each problem with its rule's page (tasty-lint:scripts/check)
- Edit files with your file tools, not shell commands such as `sed`, so the hook that checks each edit runs (tasty-lint:hooks/check-edit)

## @uniaria/core (this project)

- Always-on rule: UniAria components — Using a component, Writing your own. Read it with `help @uniaria/core` (uniaria:rules/usage)

## uniaria-monorepo (this project)

- When editing `packages/core/src/components/**/*.md`, read harness/dev.harnesspm/rules/components.md — Adding, naming or renaming a component, its parts, props or events: the steps, the names, and which components exist (uniaria-dev:rules/components)
- When editing `conformance/**`, `packages/testing/src/conformance/**`, `packages/*/src/conformance*`, `packages/*/src/conformance/**`, read harness/dev.harnesspm/rules/conformance.md — Conformance scenarios and the mount contract (uniaria-dev:rules/conformance)
- When editing `packages/elements/**`, read harness/dev.harnesspm/rules/custom-elements.md — The custom-element contract: light DOM, attributes, parts, properties and events (uniaria-dev:rules/custom-elements)
- When editing `packages/core/src/components/**`, `packages/core/src/collections/**`, `packages/core/src/virtual/**`, read harness/dev.harnesspm/rules/definitions.md — How a component's behavior is defined and composed, its values and its items (uniaria-dev:rules/definitions)
- When editing `package.json`, `packages/*/package.json`, `apps/*/package.json`, `pnpm-workspace.yaml`, read harness/dev.harnesspm/rules/dependencies.md — Which dependencies are approved, and how they are updated (uniaria-dev:rules/dependencies)
- When editing `docs/**`, `apps/docs/**`, `packages/core/harness/**`, read harness/dev.harnesspm/rules/documentation.md — The documentation site, its demos, and the harness UniAria ships to its users' agents (uniaria-dev:rules/documentation)
- When editing `packages/core/src/dom/**`, `packages/core/src/components/**`, read harness/dev.harnesspm/rules/dom-and-overlays.md — Ids, lifecycle, SSR, overlays and positioning (uniaria-dev:rules/dom-and-overlays)
- When editing `packages/core/src/runtime/**`, `packages/core/src/dom/owner*`, `packages/core/src/dom/link*`, `packages/react/src/owner*`, `packages/vue/src/owner*`, `packages/elements/src/**`, read harness/dev.harnesspm/rules/owners-and-links.md — How a component finds its owner or a linked component: contexts, ids and request events (uniaria-dev:rules/owners-and-links)
- Reading how another library solves something: the APG, specifications and the repositories in references/: read harness/dev.harnesspm/rules/references.md (uniaria-dev:rules/references)
- When editing `packages/core/src/runtime/**`, `packages/core/src/dom/**`, `packages/core/src/components/**`, `packages/react/src/**`, `packages/vue/src/**`, `packages/elements/src/**`, read harness/dev.harnesspm/rules/state-and-parts.md — State without re-renders, the store, part props and part markers (uniaria-dev:rules/state-and-parts)
- When editing `packages/**/*.test.ts`, `packages/**/*.test.tsx`, `scripts/*.test.mjs`, `vitest.config.ts`, read harness/dev.harnesspm/rules/testing.md — Which tests to write, where they run, and render counts (uniaria-dev:rules/testing)

<!-- END:harnesspm -->
