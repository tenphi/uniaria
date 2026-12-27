# AGENTS.md — @uniaria/react

Read the root [AGENTS.md](../../AGENTS.md) first, especially "No re-renders
for internal state". Local rules:

- One generic `useBehavior(definition, props)` and one generic
  `useBehaviorState(instance, selector, isEqual?)`. No component-specific
  behavior here; optional sugar (`useButton`, `useButtonState`, JSX-children
  collections) only wraps them. Each component's named hooks are an entry of
  their own (`src/button.ts`, `@uniaria/react/button`), registered in
  `tsdown.config.ts`, `package.json` `exports`, `src/ssr-safety.test.ts`,
  `src/named-hooks.test.ts` and `.size-limit.js`. An entry is two typed
  constants: `namedHook()` from `src/named-hooks.ts` builds the hook, and the
  state hook is `useBehaviorState` itself, typed for the component, so an
  entry costs a few dozen bytes. JSDoc is stripped from the emitted
  JavaScript and kept in the declarations. When a value has several shapes, type
  what its callbacks get by the prop that decides it, with `ReportingProps`
  (`src/calendar.ts`, `src/slider.ts`), so plain `useState` fits (#508).
- Code only some definitions need is a half of its own, `src/items.ts` (item
  parts) or `src/owners.ts` (owners, inherited links), which `useInstance()`
  takes. `useBehavior` passes both; a named hook passes those its definition
  needs, so Button bundles neither (#457). `src/named-hooks.test.ts` fails for
  a hook that leaves out one it needs.
- `mergeProps(...props)` combines part props with the consumer's: handlers
  run from the last props to the first and stop at a prevented default,
  refs combine through a cache per pair (a new ref each render would detach
  the part), classes join, styles merge, and `undefined` replaces nothing.
- Internal state never re-renders. Render part props from the current
  snapshot with a `ref`, and let the DOM binder from `@uniaria/core/dom` write
  later changes. `useSyncExternalStore` appears only inside
  `useBehaviorState`, `useAsyncOptions` (`src/async-options.ts`, whose
  state is the items a component renders, not internal state) and
  `useInstance`, which subscribes to nothing: React asks for its server
  snapshot only while it hydrates, which is when `noteServed()` has to run. In
  `useBehaviorState` the snapshot is the selected value (cached per
  store version so it stays stable). It ignores the notification from the
  post-commit `sync()` when it already rendered the value that notification
  brings: React records the rendered snapshot only in a passive effect, so
  otherwise every prop change it reads would render twice.
- `OwnerProvider` provides an owner through a React context whose value
  never changes (the instance, never state). Children take an explicit
  `owner` prop first, then this context, then the DOM ancestor after mount.
- Handlers are stable wrappers that call the latest `connect()` handler with
  `event.nativeEvent`.
- Ids with `useId`. Call `setProps()` during render (silent) and
  `service.sync()` in a layout effect.
- A render's props last until the end of its task (#255): a microtask gives
  every instance a render gave props back the props of its last commit, and
  the commit's layout effect gives the render's back before it syncs. React
  may never commit a render (a transition it throws away, interrupts, keeps
  suspended or an urgent update supersedes, a sibling that suspends), so a
  handler, a flush, a timer or an action reads only props the page shows.
  `useBehaviorState`'s snapshot gives the latest render's props back when it
  was given that render's handle, so React's check of a transition's reads
  after rendering doesn't find them changed and render it again in full.
  `src/uncommitted-render.browser.test.tsx` covers each case. Owners and
  links found in React context during render aren't given back: they change
  only when a provider's instance does.
- Map neutral part props to React props: `focusin` → `onFocus`, `focusout` →
  `onBlur`, `input` → `onInput` (never `onChange`: a checkbox's fires on
  `click`, before a cancelled click is undone), `change` → a listener on the
  element (`NATIVE_EVENTS` in `src/props.ts`), `class` → `className`, `for`
  → `htmlFor`, `tabindex` → `tabIndex`.
- Warn in development when a consumer passes an attribute the binder owns
  (noted in the part's ref, against what React just rendered, and told once
  the definition saw the element, unless it keeps the consumer's: a Menu
  trigger's `aria-haspopup`). A named
  part's `id` isn't one: the consumer's, after the spread, is kept, and the
  binder points every reference at it (root AGENTS.md → DOM, lifecycle and
  SSR). An item part's is.
- The conformance adapter renders a template's `id` and `aria-haspopup`
  after the part spread, as a consumer overriding the part's id, or a menu
  trigger's popup kind, writes them.
- Tests: render counts (zero for internal interactions), StrictMode (double
  mount), SSR + hydration.
- `src/conformance-adapter.tsx` implements the mount contract (inside
  StrictMode). `src/conformance/<component>.browser.test.ts` runs one
  component's suites through `src/conformance-run.ts` and imports only the
  definitions its scenarios render; a new component needs its file, and its
  phase in `AHEAD` there.
- `react` stays a peer dependency (`^18 || ^19`).
- `src/compare/` holds the comparison with React Aria: Button without
  shared state, Button reading all its state, a button from React Aria's
  hooks and a plain one. `compare.browser.test.tsx` requires the same state
  attributes and presses as React Aria at every step of one real-input
  script, and no UniAria render for interactions. `bench/` times them in a
  production build: `pnpm bench` rewrites `bench/results.md`, so commit it
  only when the run was on a quiet machine. `react-aria` is used nowhere
  else.

<!-- BEGIN:harnesspm — generated by `harnesspm sync`. Do not edit. To change a rule, run `npx -y @harnesspm/cli why <ID>`. -->

- Every package of this harness: `npx -y @harnesspm/cli help`. A package's rules and tools in full: `npx -y @harnesspm/cli help <package>`.
- Run a tool: `npx -y @harnesspm/cli run <tool> [args]`. Its options: `npx -y @harnesspm/cli help <tool>`.
- From outside this folder, add `-C <path to this folder>` before `help` or `run`.

## @tenphi/eslint-plugin-tasty

- Always-on rule: Linting Tasty styles — After you change styles, Exceptions. Read it with `help @tenphi/eslint-plugin-tasty` (tasty-lint:rules/usage)

<!-- END:harnesspm -->
