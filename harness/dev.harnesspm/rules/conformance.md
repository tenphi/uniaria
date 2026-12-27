---
description: 'Conformance scenarios and the mount contract'
paths:
  [
    '/conformance/**',
    '/packages/testing/src/conformance/**',
    '/packages/*/src/conformance*',
    '/packages/*/src/conformance/**',
  ]
---

# Conformance

## Conformance

- Conformance scenarios are the oracle. An agent never edits a scenario to
  make an implementation pass.
- Every change to `conformance/` needs the owner's approval, with one
  exception (owner, 2026-12-24): new scenarios for a bug, which follow from
  the approved spec and fail without the fix. Add them with every fix a
  scenario can catch, without asking. To change or remove a scenario, ask.
- Scenarios and implementation never change in the same commit or pull
  request. `scripts/check-conformance-separation.mjs` fails any commit pushed
  to `main` (and any pull request) that touches both `conformance/` and
  non-test files under `packages/*/src/`. Run `pnpm check:conformance` before
  pushing. Only the owner may override it, and only on a pull request, with
  the `conformance-approved` label.
- If a scenario looks wrong, stop and describe the problem to the owner; do
  not work around it.

## The mount contract

Scenarios depend only on `@uniaria/testing`; adapters implement one
function. Source: `packages/testing/src/conformance/`.

- **Suites** are data: `defineConformance<Props, State>('button', ({ scenario,
group }) => …)` in `conformance/src/<name>/`. They name the component by
  string and never import a definition, so they exist before the
  implementation does. `Props` and `State` types in the suite come from the
  spec.
- **Templates** describe the consumer's markup adapter-neutrally:
  `h('button', { part: 'root', class: 'x' }, 'Save')`. `part` names the UniAria
  part; every other key is a consumer-owned attribute.
  `nested('checkbox', { value: 'email' }, …)` puts another component inside:
  React renders it with its own `useBehavior()` inside its owner's
  `OwnerProvider`, Vue with its own `useBehavior()`, which injects its
  owner, custom elements wrap its children in `<uni-checkbox>`. Its
  `on<Event>` props are the scenario's handlers of its events.
- **Adapters** implement `mount(request)`: render the template (React spreads
  part props onto it, Vue binds them as `v-bind` does; custom elements wrap
  it in `<uni-<name>>`), apply props
  the way their consumers do, call `record()` for the component's own events
  (not a nested component's, which bubble through a custom element), and
  return `setProps`, `state` (what `expose()` returns), `renderCount` (React
  or Vue renders of the owning component; 0 for elements) and `unmount`. Attribute
  changes must be visible as soon as the interaction that caused them
  resolves.
- **Events** are camelCase in scenarios (`pressStart`); the DOM event is
  lowercase (`pressstart`) and the React and Vue prop is `onPressStart`.
- **Rows.** `rows(({ keys, sections, toasts }) => …)` renders from the
  component's state, as a virtualized list's or a toast region's consumer
  does. The elements adapter replaces everything beside it in the same
  parent, so render a neighbour inside the callback, with a `data-key`.
- **`create(name, …args)`** calls a function that ships beside a component
  (`createToastQueue`). The adapter's test file hands it over:
  `runComponent(toastRegion, [], { createToastQueue })`.
- **Scenarios** get `mount`, real `pointer` and `keyboard` input through
  Playwright (they can hold a button or key), `spoken()` for the virtual
  screen reader, `listen()` to hear what live regions announce, and
  `screenReader` for a real one in scenarios that declare
  `needs: ['screenReader']`. `mounted.part(name)` finds the part by its
  markers (`partSelector()`: the root by `data-uni`, a part outside it by
  `data-uni-part`, others by `data-element` inside the root) and fails
  loudly unless exactly one matches.
- **Keep what a scenario presses within 414 px.** That is the test page's
  width, and a press beyond it reaches nothing, which looks like a bug in the
  component.
- **Act through the real screen reader with a key.** VoiceOver is heard only
  after a key pressed through it, so a scripted `click()` seems silent there,
  though NVDA hears it: focus the element and press Space.
- **Hear a button through the component's event** (`press`, `openChange`), not
  a `click` listener. UniAria prevents the click a real Enter or Space would
  cause, so none comes from the keyboard or VoiceOver, while NVDA in browse
  mode sends one.
- **Run the real screen readers before the pull request exists.** Push the
  scenarios and the code to the branch as commits of their own, start the
  workflow, then push the scenarios alone and open their pull request. The
  run keeps the commit it started on, and the separation check reads a whole
  diff only on a pull request.
- **Phases.** A scenario declares the roadmap phase whose features it needs
  (`{ phase: 2 }`); an adapter run declares the phase it has reached
  (`runConformance(adapter, suites, { phase: 1 })`) and later scenarios are
  skipped, not failed. A suite that mounts one component to test another in it
  (a form with a file field) names the one it waits for, as the third argument
  of `defineConformance`: `{ phaseOf: 'file-field' }`. Without it, another
  change to `form` would turn its scenarios on too early.
  A component's phase never goes down: a merge that dropped one line of
  `AHEAD` left four scenarios skipped, and nobody saw it (#681), so
  `pnpm check:conformance` and CI fail for it.
