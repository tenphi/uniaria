# @uniaria/core

## 0.6.0

### Minor Changes

- [#135](https://github.com/tenphi/uniaria/pull/135) [`d8ff7e0`](https://github.com/tenphi/uniaria/commit/d8ff7e0ec651af06b133e66efd5fec2bd1487303) Thanks [@tenphi](https://github.com/tenphi)! - Add keyboard shortcut helpers to `@uniaria/core/dom`: `matchesShortcut(event, 'mod+s')` matches a key press (Command on Apple platforms, Control elsewhere, by physical key where the layout types another letter), `formatShortcut()` shows it ("⌘S", "Ctrl+S") and `ariaKeyshortcuts()` gives its `aria-keyshortcuts` value. Also `isApple(view)`.

- [#131](https://github.com/tenphi/uniaria/pull/131) [`ed3fca5`](https://github.com/tenphi/uniaria/commit/ed3fca5a4a28e6ad9d3c5c091c30fab101f9e395) Thanks [@tenphi](https://github.com/tenphi)! - Add Tabs: one panel of content at a time, chosen from a list of tabs, following the WAI-ARIA Tabs pattern. `@uniaria/core/tabs` exports the `tabs` definition, `@uniaria/react/tabs` and `@uniaria/vue/tabs` the `useTabs` and `useTabsState` hooks, `@uniaria/elements/tabs` registers `<uni-tabs>`, which reads its tabs from the markup, and `@uniaria/styles` gives it a default look. Tabs are items with a key, a tab and a panel for each; one tab is always shown, the arrows, Home and End move between the tabs and select the one they reach (or only move focus, with `keyboardActivation: 'manual'`), and a panel whose key has no tab yet is left alone, so it shows. The agent bridge lists it as `tabs` and opens the tab a component is behind. The collection hooks now take only the accessors their component reads, so Tabs takes no `getTextValue`.

### Patch Changes

- [#136](https://github.com/tenphi/uniaria/pull/136) [`3800e15`](https://github.com/tenphi/uniaria/commit/3800e15297edfbb3701b82455a3055fd17a6bffd) Thanks [@tenphi](https://github.com/tenphi)! - A change a pointer press sets off, such as a click on a radio, reports `source: 'mouse'` even within 50 ms of a key event. It reported `keyboard`, since a change right after a key was taken for one the key set off, before checking that a pointer was pressed since.

## 0.5.1

### Patch Changes

- [#110](https://github.com/tenphi/uniaria/pull/110) [`1319b80`](https://github.com/tenphi/uniaria/commit/1319b808325c8b5f3d9f6f382a1f165c20d39e9a) Thanks [@tenphi](https://github.com/tenphi)! - The agent bridge reports an empty Select's `placeholder`, as UI SDK's does, so an agent sees what the select asks for.

## 0.5.0

### Minor Changes

- [#101](https://github.com/tenphi/uniaria/pull/101) [`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa) Thanks [@tenphi](https://github.com/tenphi)! - The agent bridge reaches what is closed and remembers what left. A definition whose `agent` field says it `reveals` others, like a tab list or a collapsible section, is a closed place: a snapshot ends with a `closed` entry naming them, a step finds a component behind one and opens the way to it first (asking `allow` for each place), a name can carry its place (`"Billing > Auto renew"`), `query({ closed: true })` reads what every closed place holds, and a step that names nothing says what is behind them. A component that left the page, or that a person can't see now, like a field in a dialog that closed, follows in snapshots and `values` with `offPage: true` and the state it had, and takes its ref again when it comes back. `agent.subscribe(listener)` hears every change on the page, a person's or an agent's, with the component's ref, the protocol's key, the value before and after, and the reason and source.

- [#99](https://github.com/tenphi/uniaria/pull/99) [`7a3ddc6`](https://github.com/tenphi/uniaria/commit/7a3ddc60077d8f0f9bd1398bbc4e1c2c1c9771b7) Thanks [@tenphi](https://github.com/tenphi)! - Add the agent bridge, `@uniaria/core/agent`: an AI agent reads and operates the UniAria components on a page through their own definitions, in one call per task, in React, Vue and custom elements alike. `createAgent({ allow })` returns `snapshot()`, which lists the components a person can reach with a ref, a kind, a label, their state, items and actions; `act({ steps })`, which runs a whole task's steps (`setValue` by an item's label, `setChecked`, `press` with a button's text, `expect` and more) and stops at the first that fails; and `query()`, which finds components and list items. Its tools, input, output and messages are UI SDK's agent protocol, so an agent written for UI SDK drives a UniAria page unchanged; `agentTools` holds the tools as JSON Schema, and `registerTools()` hands them to the browser's agent through WebMCP where it exists. A page keeps the person in charge with `data-agent-hidden`, `data-agent-secret` and `data-agent-confirm`, and every change a step makes reports `source: 'agent'` in its change details. `defineBehavior()` takes an optional `agent` field that tells the bridge a definition's kind, state and actions; every component declares one. Checkbox and Switch gain an internal `select()`, ToggleButton `select()`, TextInput `setText()`, NumberField `setNumber()` and `step()`, and the lists `setValue()` or `choose()`, the paths a person's input and an agent's steps share.

- [#102](https://github.com/tenphi/uniaria/pull/102) [`5edf994`](https://github.com/tenphi/uniaria/commit/5edf994a2c6c75c919f1667323bd25681e6f57c8) Thanks [@tenphi](https://github.com/tenphi)! - `@uniaria/core` ships a harness for coding agents, through [harnesspm](https://harnesspm.tenphi.me): a short always-on rule on how to use UniAria's components (the named hooks and elements, styling state through its attributes, controlled values, `checkPattern` for components of your own), and the guide, component and API pages of the installed version as Markdown, with an `llms.txt` index. A project that runs `npx -y @harnesspm/cli init` gets them in its `AGENTS.md`, for the version it installs.

- [#104](https://github.com/tenphi/uniaria/pull/104) [`b1cc799`](https://github.com/tenphi/uniaria/commit/b1cc799781673bac97391522d6a7a198d185368e) Thanks [@tenphi](https://github.com/tenphi)! - The harness for coding agents ships a `uniaria-build` skill: a short routing page with two paths, building an interface from UniAria's components and building a component of your own, which both go on to styling, making it agent-ready and testing, plus the rules agents get wrong most (spread every part, never read state to style, controlled values come back through props, overlays stay mounted, items are data, never hand-roll a shipped widget) and a done checklist. Its references are read on demand, and a check keeps every import, entry, docs page, pattern and state attribute they name in step with the code. The always-on rule now points agents to it.

- [#95](https://github.com/tenphi/uniaria/pull/95) [`484b1fa`](https://github.com/tenphi/uniaria/commit/484b1fa3f845e7a3bdc0ecc578c11e32d47d30bd) Thanks [@tenphi](https://github.com/tenphi)! - Every change callback gets the change's details as its second argument: `onOpenChange(isOpen, details)`. `details.reason` says what asked for it (`press`, `input`, `option`, `trigger`, `escape`, `outside`, `reset`, `action` and more), `details.source` who (`keyboard`, `mouse`, `touch`, `pen`, `virtual`, `programmatic` or `agent`), `details.event` the DOM event, and `details.cancel()` vetoes it: an uncontrolled value goes back before anything renders, and so does an element the browser had changed. On custom elements, change events are cancelable and carry `reason` and `source`; `preventDefault()` cancels. `Bindable.set(value, change)` takes the change from `changeOf()` in `@uniaria/core/dom` and returns whether the value took.

- [#97](https://github.com/tenphi/uniaria/pull/97) [`a397790`](https://github.com/tenphi/uniaria/commit/a397790c7d9d7dc996f1c7026d897dd5ad33742f) Thanks [@tenphi](https://github.com/tenphi)! - Add public behaviors for building composites of your own: `createSelection()` and `arrowDirection()` in `@uniaria/core/collections`, and `createRovingFocus()` in `@uniaria/core/dom`. `createSelection` is the selection model Listbox runs on (toggle, Shift ranges from an anchor, select-all), `arrowDirection` the arrow-key rule Listbox and RadioGroup share, and `createRovingFocus` one Tab stop with arrows, Home, End and wrapping for a toolbar or a tab list. The custom components guide builds a toolbar on them.

### Patch Changes

- [#101](https://github.com/tenphi/uniaria/pull/101) [`1bd8c4f`](https://github.com/tenphi/uniaria/commit/1bd8c4fabbf904eb1abb3a2acad1008bb85ccffa) Thanks [@tenphi](https://github.com/tenphi)! - Popover no longer warns in development that it opened while a modal dialog was open when it closed again before the check ran, as it does when an agent's press inside it opens a dialog in the same task.

## 0.4.0

No changes in this release.

## 0.3.0

### Minor Changes

- [#19](https://github.com/tenphi/uniaria/pull/19) [`92ded6e`](https://github.com/tenphi/uniaria/commit/92ded6ea5d6fa02a344cb3082f69dcd673a59043) Thanks [@tenphi](https://github.com/tenphi)! - The functions that define and run a component's behavior are named for it:
  `defineComponent` is now `defineBehavior`, `useComponent` is `useBehavior`
  and `useComponentState` is `useBehaviorState`, in React and in Vue. Their
  types follow: `ComponentHandle` is `BehaviorHandle`, `ComponentConfig` is
  `BehaviorConfig`, and Vue's `ComponentProps` is `BehaviorProps`. A definition
  renders nothing, so the old names read like a framework component, and in Vue
  `defineComponent` clashed with Vue's own. Rename the imports; nothing else
  changes.

- [#22](https://github.com/tenphi/uniaria/pull/22) [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122) Thanks [@tenphi](https://github.com/tenphi)! - Composition. TextInput (`@uniaria/core/text-input`) is a native input or
  textarea with TextField's value handling and no labelling, for definitions to
  compose; it has no element. Autocomplete (`@uniaria/core/autocomplete`,
  `<uni-autocomplete>`) is a text input that filters a list always shown below
  it and moves a highlight through it while focus stays in the input, with
  `showAll()` to show every option again. TextField and NumberField are now
  built on TextInput, and Combobox on Autocomplete and Popover: their APIs
  don't change, Combobox's `filter` gets the item as a third argument, and a
  press on Combobox's list or scroller outside an option keeps focus in the
  input. `ctx.use()` returns the composed definition's `actions` and passes
  links on with `links`; a composed part with no part to render on is left
  out, with a warning in development, and a composed bindable its composer
  controls leaves the form reset to the composer.

- [#27](https://github.com/tenphi/uniaria/pull/27) [`ed1ba69`](https://github.com/tenphi/uniaria/commit/ed1ba69507ca58eadf7797359b7f14fab1baafa1) Thanks [@tenphi](https://github.com/tenphi)! - Add Form (`@uniaria/core/form`, `<uni-form>` from `@uniaria/elements/form`):
  the behavior of a `<form>`. It holds the values of the fields bound to it by
  `name`, checks them (`isRequired`, the native constraints on a field's
  input, and a field's `validate`, sync or async) on each field's trigger,
  shows each field's first error, focuses the first invalid field after a
  failed submit, and submits through `handleSubmit` or, without one, posts
  natively once the checks pass. Every field binds to it: TextField,
  NumberField, Checkbox, Switch, CheckboxGroup, RadioGroup, Select, Combobox
  and Field around a control of your own.
  
  Fields take the form props (`name`, `form`, `validate`, `validationTrigger`,
  `validationDelay`, `validationMessages`, `dependsOn`, `isEqual`,
  `shouldPreserve`) and an `errorText` part inside their error part, which a
  form fills with the first error. `isInvalid` is now unset by default, so a
  field in a form shows the form's errors; `true` or `false` still wins. Field
  gains a `setValue` action, follows a native control's value, and reports its
  binding in its state.
  
  The runtime adds inherited links (`LinkKey.isInherited`), which resolve
  from the nearest provider across other UniAria hosts; `ctx.link(key,
  select)`, which follows only what `select` picks from the linked instance;
  `null` for no link; and `Bindable.bind()` and `getDefault()`. React's
  `OwnerProvider` and Vue's provides answer inherited links.

- [#16](https://github.com/tenphi/uniaria/pull/16) [`33d5d06`](https://github.com/tenphi/uniaria/commit/33d5d069271c67f8330beb8db35ca1a35775a813) Thanks [@tenphi](https://github.com/tenphi)! - Items. Button and ToggleButton take `label` and `description` parts, which
  name and describe the button while rendered, and a `frame` around the button
  with `extras` beside it: your buttons, badges and counts, with the button's
  states, and hover over the frame counted as the button's. Popover's and
  Dialog's triggers and Select's take the same parts, and a popup is placed
  against its trigger's frame. Listbox, Select and Combobox take an
  `optionExtras` item part and an `optionTooltip`: one Tooltip for all their
  options, following hover and focus. Tooltip opens only for cut-off text with
  `shouldOpenOnlyWhenTruncated`, takes `relation: 'none'`, and writes the text it
  shows into a `text` part; Select takes a `tooltip` too. `isTruncated()` in
  `@uniaria/core/dom` tells whether an element cuts its text off.

- [#22](https://github.com/tenphi/uniaria/pull/22) [`3eed317`](https://github.com/tenphi/uniaria/commit/3eed31782896bc03de02a29e6f7080ccdf333122) Thanks [@tenphi](https://github.com/tenphi)! - A press focuses a Checkbox, Switch or Radio in every browser: a pointer
  press on the input, or on a `label` that activates it, focuses the input,
  where Safari and Firefox on macOS left focus where it was. Focus from a
  pointer stays not visible, so rings drawn on `data-focus-visible` don't show.
  `createPressFocus` in `@uniaria/core/dom` does the same for a native control
  in your own definition.

### Patch Changes

- [#41](https://github.com/tenphi/uniaria/pull/41) [`45b9d20`](https://github.com/tenphi/uniaria/commit/45b9d20448d0cdb62e7c2af227aa66b57d68cb74) Thanks [@tenphi](https://github.com/tenphi)! - Autocomplete, inline: in Safari, a pointer resting over the list no longer highlights the option under it when the page scrolls, as when a key scrolls the highlighted option into view. Safari sends a resting pointer a move after a scroll; only the pointer's real moves highlight now, as in other browsers.

- [#39](https://github.com/tenphi/uniaria/pull/39) [`d77fb10`](https://github.com/tenphi/uniaria/commit/d77fb10774fa40a29b80c565f3c4b6460929d1e9) Thanks [@tenphi](https://github.com/tenphi)! - Definitions type-check in a project that turns on `exactOptionalPropertyTypes`. A definition without an owner or links (Popover, Dialog, Tooltip, Form) can be passed to `defineElement()`, `useBehavior()` and anything else that takes a definition, with no cast. Types only: nothing changes at runtime.

- [#30](https://github.com/tenphi/uniaria/pull/30) [`f87986d`](https://github.com/tenphi/uniaria/commit/f87986d68f23ed0446849efd97c900eee56cfcaa) Thanks [@tenphi](https://github.com/tenphi)! - Field around a `<select multiple>` now shows the value a form or a
  controlled `value` gives it: a reset, the form's `setValue()` or a new
  `value` selects the matching options. Before, only the user's own
  selection reached the form.

- [#24](https://github.com/tenphi/uniaria/pull/24) [`0233f8e`](https://github.com/tenphi/uniaria/commit/0233f8efc7d00202eef736d499f3066948132a91) Thanks [@tenphi](https://github.com/tenphi)! - Select: a form's validation no longer moves focus through every invalid select. Focus goes to a select's trigger only when the browser reports it as the form's first invalid control, and shows there, and `form.checkValidity()` moves none.

## 0.2.0

### Patch Changes

- [#7](https://github.com/tenphi/uniaria/pull/7) [`54f214f`](https://github.com/tenphi/uniaria/commit/54f214f7be1a71b000311bb63275e50d3e08e353) Thanks [@tenphi](https://github.com/tenphi)! - The package READMEs link to their pages on https://uniaria.tenphi.me.

## 0.1.0

### Minor Changes

- [`194afcd`](https://github.com/tenphi/uniaria/commit/194afcdf3b6bf3fab5c3ef6e9b3a3f64a5bcfb01) Thanks [@tenphi](https://github.com/tenphi)! - The first release: framework-agnostic headless behavior for Button,
  ToggleButton, Field, TextField, NumberField, Checkbox, CheckboxGroup,
  Switch, Radio, RadioGroup, Dialog, Popover, Tooltip, Listbox, Select and
  Combobox, with a React adapter, light-DOM custom elements, the conformance
  suites and testing tools both adapters pass, and optional default styles:
  prebuilt CSS, a CSS builder and Tasty style objects.
