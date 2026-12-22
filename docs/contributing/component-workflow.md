---
title: Component workflow
description: From spec to conformance scenarios to definition to adapters and docs, and the rules around them.
---

A component is one task, built in small commits, in this order:

1. **Spec.** What the component does, approved by the owner before anything
   else.
2. **Conformance scenarios.** The tests every adapter must pass, written from
   the spec.
3. **Definition.** The behavior, iterated until the scenarios pass in both
   adapters.
4. **Adapters and docs.** The element entry, the React and Vue named hooks,
   and the component's page with a live demo.

The binding version of this workflow is in the
[root `AGENTS.md`](https://github.com/tenphi/uniaria/blob/main/AGENTS.md)
(Component workflow, Conformance, Stop and ask the owner, Dependencies).

## 1. Spec

Copy
[`docs/_internal/component-spec-template.md`](https://github.com/tenphi/uniaria/blob/main/docs/_internal/component-spec-template.md)
to `packages/core/src/components/<name>/spec.md` and fill it in:

| Section                              | What it settles                                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Summary                              | What the component is for, the native element underneath, the WAI-ARIA pattern, what it builds on (`ctx.use()`, `dom/`), its owner, and whether it gets a custom element. |
| Anatomy                              | The parts, their elements and the attributes UniAria owns on each. Element-owned parts, whose content UniAria writes, are marked.                                         |
| Props                                | Type, default, whether it is bindable and its change event.                                                                                                               |
| Public state                         | What `expose()` returns. Selectors read it, so it is public API: adding a field is a feature, changing one is a breaking change.                                          |
| Keyboard                             | Each key, where it applies, and what it does.                                                                                                                             |
| ARIA and state attributes per state  | The attributes on each part in each state.                                                                                                                                |
| Focus                                | Where focus goes on open, close, selection and dismissal, and what restores it.                                                                                           |
| Pointer and touch                    | Press behavior, press and hold, outside interaction, hover.                                                                                                               |
| Styling tokens                       | What the consumer's CSS can bind to: state attributes, CSS variables and public state. Tokens, never a look; styles UniAria writes only where a behavior needs them.      |
| Expected spoken output               | What the virtual screen reader should announce in the main flows. These become conformance checks.                                                                        |
| Deviations from the WAI-ARIA pattern | None, or each one with its reason.                                                                                                                                        |
| Open questions                       | Questions for the owner.                                                                                                                                                  |

Then:

- **Commit the spec on its own and ask the owner to review it.** Do not go
  further until the owner sets its status line to
  `Status: approved by @tenphi on <date>`. A spec with open questions is not
  approved; the owner's answers go under a Resolved questions section, which
  the code cites by number.
- **Complex components start from Cube UI Kit**, not React Aria: the
  overlays and collections (Dialog, Popover, Tooltip, Listbox, Select,
  Combobox). Cube UI Kit is UniAria's first consumer, and it replaced React
  Aria patterns that hurt its users: its ComboBox is its own implementation,
  and one click outside a popover acts. Read the component's source, tests
  and docs in `references/cube-ui-kit`, and list in the spec every place it
  differs from React Aria or the APG, with the reason. The owner decides each
  one. React Aria stays the reference for browser and assistive-technology
  edge cases.
- **Interactions** have a catalogue: before building or changing one in
  `dom/`, read its section of `docs/_internal/interaction-layer.md` (the
  behaviors, the browser bugs, where UniAria differs) and update the status
  there.

## 2. Conformance scenarios

Scenarios are written from the approved spec in `conformance/src/<name>/`, in
commits of their own:

- `types.ts` declares the suite's `Props` and `State` types from the spec,
  not from a definition, so the suite exists before the implementation does.
- `<name>.conformance.ts` defines the suite with
  `defineConformance<Props, State>('<name>', …)`, mirroring the spec's
  keyboard map and ARIA table, and including spoken-output checks with the
  virtual screen reader.
- `conformance/src/index.ts` exports the suite and adds it to `suites`, which
  every adapter's conformance run reads.

Every change under `conformance/` needs the owner's approval, and no commit
or pull request changes both `conformance/` and implementation under
`packages/*/src/`. Scenarios never import a definition or an adapter. See
[Testing](./testing.md#conformance) for the mount contract, phases and the
checks CI runs.

## 3. Definition

The definition lives in `packages/core/src/components/<name>/`: the
definition module, an `index.ts` that exports it with its `<Name>Props` and
`<Name>State` types (`PropsOf` and `StateOf`), and its unit tests. Each
module starts with a JSDoc block stating its responsibility and the design
decision it implements.

- **Iterate until the scenarios pass in every adapter.** Never edit a
  scenario to make the implementation pass. If a scenario looks wrong, stop
  and describe the problem to the owner.
- **Compose, don't duplicate.** A composite component composes other
  definitions with `ctx.use()`; separate instances link through owners. See
  [Architecture](./architecture.md#composition).
- **Report every change's details.** Pass `changeOf(reason, event)` from
  `dom/` to `Bindable.set()`, with a reason from the
  [change details spec](https://github.com/tenphi/uniaria/blob/main/packages/core/src/components/change-details.md),
  and pass a composed definition's details on. `set()` returns whether the
  value took: where the browser changed an element first, put it back when
  it didn't. See [Bindables](./architecture.md#bindables).
- **Describe it for agents.** The definition's `agent` field, after
  `connect()`, gives the agent bridge its kind, its state under UI SDK's
  names and its actions
  ([agent bridge spec](https://github.com/tenphi/uniaria/blob/main/packages/core/src/agent/spec.md)).
  Every agent action runs through the `api` function a person's input
  calls, so move work a part handler does inline into one.
- **Register the subpath in three places:** an entry in
  `packages/core/tsdown.config.ts`, an `exports` entry in
  `packages/core/package.json` with the `uniaria-source` condition first,
  and a line in `packages/core/src/ssr-safety.test.ts`.
- **Run its conformance in every adapter:** add
  `src/conformance/<name>.browser.test.ts` to `packages/react`,
  `packages/vue` and `packages/elements`, naming the component and the ones
  its scenarios nest, and add the component to `AHEAD` in each adapter's
  `conformance-run.ts` with its scenarios' phase. CI finds the files and
  gives them a job (see
  [How CI splits the browser tests](./testing.md#how-ci-splits-the-browser-tests)).

## 4. Adapters and docs

- **Element entry.** `packages/elements/src/<name>.ts` calls
  `defineElement(definition)` with the default `uni-` prefix, exports the
  class and its element type, and declares the tag in
  `HTMLElementTagNameMap`. Like a core subpath it needs an entry in
  `tsdown.config.ts`, an `exports` entry and a line in
  `src/ssr-safety.test.ts`, plus a place in `sideEffects` in
  `packages/elements/package.json`, because importing it registers the
  element.
- **Named hooks.** Every component, TextInput and NumberInput included, gets an entry in
  React and in Vue: `packages/react/src/<name>.ts` and
  `packages/vue/src/<name>.ts` export `use<Name>`, built with `namedHook()`
  from `src/named-hooks.ts`, `use<Name>State`, which is `useBehaviorState`
  typed for the component, and the `<Name>Handle` type. Register each in
  its package's `tsdown.config.ts`, `package.json` `exports`,
  `src/ssr-safety.test.ts` and `src/named-hooks.test.ts`, and add the
  component to the root `.size-limit.js` (`COMPONENTS`, or `DEFINITIONS`
  for one without an element), then run `pnpm build && pnpm size:limits` to
  give it a size limit. The entries only name the generic hooks:
  `@uniaria/react` and `@uniaria/vue` still hold no component-specific
  behavior.
- **Docs.** A page in `docs/components/<name>.mdx` with a live demo, listed
  in the site's navigation. See [Documentation](./documentation.md).

## Naming

| What                           | Rule                                        | Example                                                         |
| ------------------------------ | ------------------------------------------- | --------------------------------------------------------------- |
| Folder and subpath             | kebab-case                                  | `checkbox-group`, `@uniaria/core/checkbox-group`                |
| Definition export              | camelCase                                   | `checkboxGroup`                                                 |
| Definition `name`              | kebab-case                                  | `name: 'checkbox-group'`                                        |
| Element                        | `uni-` plus the name                        | `<uni-checkbox-group>`                                          |
| Root part's marker             | `data-uni` with the name                    | `data-uni="checkbox-group"`                                     |
| A part outside the root        | `data-uni-part` with the name and the part  | `data-uni-part="popover-trigger"`                               |
| Part names                     | camelCase; `data-element` capitalizes them  | `hiddenInput`, `data-element="HiddenInput"`                     |
| A name that is a reserved word | A descriptive export instead                | `toggleSwitch` for `name: 'switch'`                             |
| Booleans                       | Predicates                                  | `isDisabled`, `isOpen`, `shouldPreventFocusOnPress`, `hasArrow` |
| Events                         | camelCase; DOM lowercase; props `on` + name | `pressStart`, `pressstart`, `onPressStart`                      |
| Bindable change events         | `<name>Change`, without the `is` prefix     | `isOpen` → `openChange`, seeded by `defaultOpen`                |

- **Booleans read as predicates** everywhere, in public API and inside the
  code: `is…` for states; `should…`, `has…`, `allows…` or `can…` for
  behavior. That covers props, public state, options, variables, parameters
  and functions that return booleans. Names the DOM defines stay as they are
  (`shiftKey`, the `disabled` attribute).
- **The brand stays out of APIs.** Exports get descriptive names.
- **Names are chosen as if from scratch,** consistent and standard: for a
  component and for its parts, props, events and state. Cube UI Kit's names
  are historical, so they set no precedent. In order:
  1. UniAria's own patterns: `<Item>Group` for a set of items
     (CheckboxGroup, RadioGroup), `<Name>Field` and `<Name>Input`, and the
     names existing components use for the same thing (`value` for what
     is selected, `selectionMode`, `isOpen`).
  2. The WAI-ARIA, APG and HTML names.
  3. React Aria's names.

  A spec that names something differently from UI Kit mentions UI Kit's
  name once, for the migration.

- **No near-duplicate components.** Button covers links (link mode with
  `href`). A Field plus a text control is `<Name>Field` (TextField,
  NumberField), and TextField covers `<textarea>` too.

## Stop and ask the owner

Before any of these, stop and ask the owner in the conversation:

- Starting a component without an approved spec.
- Any change to `conformance/`.
- Changing the runtime contract (`defineBehavior`, bindables, the store,
  part props) or the custom-element contract.
- Adding a dependency that isn't on the approved list.
- Changing the boundary rules in `oxlint.config.ts`, `tsconfig.core.json`,
  `types/host.d.ts`, `pnpm-workspace.yaml`, or anything in `scripts/` or
  `.github/`.
- Deviating from the WAI-ARIA Authoring Practices pattern for a component.
- Anything that contradicts `AGENTS.md` or the rules it points to.

## Dependencies

Small utilities are built in-house; only large, domain-heavy packages are
reused. The approved runtime dependencies:

| Package                     | Used for                                                         |
| --------------------------- | ---------------------------------------------------------------- |
| `@internationalized/number` | Locale-aware number parsing and formatting (NumberField, Slider) |
| `@internationalized/date`   | Calendars and date math, for later date components               |
| `@tanstack/virtual-core`    | Virtualization, bundled into `@uniaria/core/virtual`             |

`@tanstack/virtual-core` is a development dependency, pinned to one exact
version and bundled into `@uniaria/core/virtual` with its development checks
compiled out. Upgrade it by hand once a newer release passes the 14-day
release-age policy and the virtualization scenarios.

The approved development dependencies for testing are
`@guidepup/virtual-screen-reader`, `@guidepup/guidepup`,
`@guidepup/playwright`, `react-aria` in `@uniaria/react`, used only for
the comparison with React Aria, and `@ui-sdk/core` and `@ui-sdk/web`, at
the version the agent bridge pins, used only to compare the bridge with
UI SDK's. `@harnesspm/cli` at the root runs the
[agent harness](./index.md#agent-harness). **Any other dependency needs the
owner's approval**, including small utility packages, Lit, state libraries
(nanostores, signals) and Zag.js packages.

The documentation site's are approved too: `@tenphi/cookbook`, `astro` and
`vite` in `apps/docs`, and `@tenphi/eslint-plugin-tasty` at the root. So
are `@uniaria/styles`' (`@tenphi/tasty` and `@tenphi/glaze`, as optional
peers and development dependencies) and `@uniaria/vue`'s (`vue`, a peer
and a development dependency).

The web platform has a policy too. Use only features that are Baseline
widely available. A newer feature is allowed only behind feature detection
with a fallback that keeps the behavior working, or behind a page-wide
setting the consumer opts into (`configure()`, such as CSS mode for
positioning). Check a feature with the `web-features` development
dependency:

```sh
node -e "import('web-features').then(({features: f}) => console.log(f['popover'].status))"
```

`baseline: 'high'` is widely available; `'low'` and `false` need the
fallback. A feature's `status.by_compat_key` covers its single APIs, which
can lag the feature.
