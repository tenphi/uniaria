# Agent bridge spec

Status: approved by @tenphi on 2026-12-03

## Summary

An agent that operates a page today reads its accessibility tree or a
screenshot, then clicks and types one control at a time. Each control costs
a tool call or more, and the agent has to rediscover how every widget opens,
filters and chooses. UI SDK (`references/ui-sdk`) measured the alternative
on one settings screen. An agent that drove the components through their
own API used 2 tool calls instead of 17, took 13 s instead of 56 s, and cost
$0.021 instead of $0.138 (React against Base UI; Vue and Svelte alike;
`references/ui-sdk/benchmarks/agent/README.md`). UI SDK's own components
driven through the browser cost as much as the others, so the gain is the
bridge's, not the library's.

Its **agent bridge** (`agent.ts`, below) does that. `snapshot()` lists the
components on the page as data: a ref, a kind, a label, the value and the
actions each one takes. `act()` runs a whole task in one call, through each
component's own API and change callbacks, and stops at the first step that
fails. The app decides every step through `allow`, and marks with
attributes what an agent must never see, read or do without a person.

UniAria already has what such a bridge needs, in one place: every component
is one definition with a schema, public state and actions, and one DOM
binder serves React, Vue and custom elements. So one bridge drives a UniAria
page in every adapter, with no per-framework code.

This spec makes that bridge **protocol-compatible with UI SDK's**: the same
three tools with the same names, input schemas and descriptions, the same
JSON in and out, the same marks and the same WebMCP registration. An agent,
a tool definition or a harness written for UI SDK drives a UniAria page
unchanged.

- **Compatible with:** `@ui-sdk/core`'s bridge, read at 0.1.0-beta.24
  (`references/ui-sdk` at `0bb3e62`): the types and the tools it labels
  `@stable`, `AgentComponent`, `AgentStep`, `AgentAction`, `AgentChange`
  and `agentTools` (`agent.ts:51-119`, `agent.ts:4022-4069`). UI SDK is in
  beta, so the version is pinned, the pin moves with its releases
  (Resolved questions 6), and the tests that compare the bridge with
  `@ui-sdk/core` and `@ui-sdk/web` at that version fail when its protocol
  moves (Testing).
- **Tracked in:** #87.
- **Entry:** `@uniaria/core/agent`, opt-in. A page that doesn't import it
  pays only for the registry the binder keeps (Runtime changes 2).
- **Builds on:** the DOM binder (`dom/binder.ts`), the part markers, each
  definition's public state, and a new optional `agent` field in
  `defineBehavior()` (Runtime changes 1).

References to UI SDK's code: `agent.ts` is its bridge,
`references/ui-sdk/packages/core/src/page/agent/agent.ts`, and a path that
starts with `ui-sdk:` is under `references/ui-sdk/packages/core/src/`.
Other paths are UniAria's, under `packages/core/src/`.

It is done when:

- every component listed under Components appears in `snapshot()` and takes
  its actions through `act()`, in React, Vue and custom elements, checked by
  conformance scenarios;
- what `snapshot()`, `act()` and `query()` return validates against UI SDK's
  types, and the tools' names, schemas and descriptions equal
  `agentTools`;
- UI SDK's settings benchmark, rebuilt with UniAria, takes the same number
  of `act` calls with its unchanged harness (Testing);
- an internal interaction still re-renders nothing, and a step re-renders a
  framework component only where a person's change would (a controlled
  value, a selector).

## The protocol

Everything in this section is UI SDK's, kept as it is. Where UniAria's names
differ, the bridge translates (How it works). Code and text copied from UI
SDK keep its Apache 2.0 notice (root AGENTS.md → Reference repos).

### Entry points

```ts
import { agentTools, createAgent, registerTools } from '@uniaria/core/agent';
import type {
  AgentAction,
  AgentChange,
  AgentComponent,
  AgentStep,
} from '@uniaria/core/agent';

const agent = createAgent({ allow, timeout }); // timeout in ms, 5 min default
agent.snapshot(); // AgentComponent[], at once
await agent.act({ steps }, { signal }); // ActResult
await agent.query({ text, within, kind, closed, from });
const stop = registerTools(agent, { allow }); // WebMCP, where there is one
```

- `allow(step: AgentAction, { signal }) => boolean | Promise<boolean>` is
  asked before every step, and again before each place a step opens, each
  button behind a `data-agent-confirm`, and each label a step resolves to a
  value (`agent.ts:2418-2452`, `agent.ts:3076-3107`).
- `act` and `query` run one at a time, in call order, so a later call can't
  run while a step waits on `allow` (an agent can't press its own confirm;
  `agent.ts:3761-3766`).
- `registerTools` needs its own `allow`, run after the agent's. It registers
  the three tools with `document.modelContext.registerTool` and the
  annotations `readOnlyHint` (snapshot), `consequentialHint` (act) and
  `untrustedContentHint` (all), and does nothing where the browser has no
  WebMCP (`agent.ts:3950-4016`). WebMCP isn't Baseline, so this is the
  feature-detected fallback the root AGENTS.md asks for.

### Shapes

`AgentComponent`, `AgentStep`, `AgentAction` and `AgentChange` are UI SDK's
types as they are (`agent.ts:51-119`). The result of `act`:

```ts
type ActResult = {
  ok: boolean;
  error?: { step: number; message: string };
  steps: {
    step: number;
    ref: string;
    result?: unknown;
    changes?: AgentChange[];
    gone?: string[];
  }[];
  open?: AgentComponent[]; // components the call acted on that are still open
  appeared: AgentComponent[]; // new on the page during the call
  values: Record<string, unknown>; // `${ref} ${label}` → value, touched first
};
```

### Marks

The page marks elements, and each mark covers the element and everything in
it, across shadow roots:

| Mark                        | Effect                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| `data-agent-hidden`         | Left out everywhere. A step that names it fails: "isn't available to agents here".                     |
| `data-agent-secret`         | Its value reads `"[redacted]"`, and nothing reveals it (Safety).                                       |
| `data-agent-confirm="what"` | A step that changes it needs `allow` to answer `true`; without `allow` it fails with "Needs a person". |

### Text is protocol too

The tools' descriptions tell the model how to plan a task, and agents act
on the bridge's messages: "Needs a person", "didn't take", "is already",
"changed nothing", "Send it again with the N steps after it", the `more` and
`closed` entries, and refs shaped `c<N>`. They are copied as they are, and
a test compares them with the pinned version's (Testing).

## How it works

### Finding components

The bridge never walks the DOM looking for widgets. The binder already
knows every running instance and its part elements, so it keeps a registry
of them (Runtime changes 2): an instance joins when it starts with at least
one part element, and leaves when it stops. The registry is shared by every
copy of UniAria on the page through `Symbol.for('@uniaria/agents/v1')`, as
the layer stack is. A bridge created late still sees what started before
it, so there is no queue of earlier instances as UI SDK needs
(`ui-sdk:foundation/kernel/watchers.ts:51-122`).

One registered instance is one entry, with these exceptions:

- **A composed definition** (`ctx.use()`) runs on its composer's instance,
  so Select is one entry, not Select, Listbox and Popover.
- **Groups, as UI SDK has them** (Resolved questions 3). A RadioGroup is one
  entry, with its radios as items. A CheckboxGroup is an entry with a list
  value and its checkboxes as items, and each checkbox in it is also listed
  on its own.
- **TextInput** inside a field is that field's. On its own, rendered with
  `useBehavior`, it is an `input`.
- **NumberInput** inside NumberField is NumberField's. On its own, it is a
  `number-input` with NumberField's state and actions (#146).
- **Form** isn't listed. Its fields are, and its submit button is a Button.
  A Field is listed only while it shows errors, as UI SDK's is
  (`ui-sdk:components/field/field.ts:646`).
- **DisclosureGroup** isn't listed. Its disclosures are, each a
  `collapsible` whose `setOpen` goes through the group (the Disclosure
  spec, Agent bridge).

### Refs and order

- Refs are `c<N>` from one counter per realm, given when an instance is
  first listed and kept while it runs (a `WeakMap` from instance to ref).
  What the bridge remembers (refs, keys, off-page entries) lives on
  `globalThis` under `Symbol.for('@uniaria/agent-memory/v1')`.
- When a listed instance stops, its ref is kept under its kind, label, row
  and sections, and the next instance with the same key takes it back, so a
  field that remounts keeps its ref. The last 500 keys are kept
  (`ui-sdk:page/observe/registry.ts:126-179`).
- Entries come in document order of each instance's first shown part
  element, across shadow roots by their hosts. Off-page entries follow.

### What a definition declares

`defineBehavior()` takes an optional `agent` field (Runtime changes 1). UI
SDK guesses actions from its API's method names (`agent.ts:125-126`).
UniAria can't: its `api` is internal (owner, 2026-10-19), and its public
state reads `isOpen` and `isSelected` where the protocol says `open` and
`checked`. So each definition maps itself once, and the bridge stays
generic:

```ts
export const toggleSwitch = defineBehavior({
  name: 'switch',
  // …
  agent: {
    kind: 'switch',
    state: { checked: (state) => state.isSelected },
    actions: {
      setChecked: {
        args: ['boolean'],
        run: (api, [isSelected]) => api.select(isSelected as boolean),
      },
    },
  },
});
```

```ts
interface AgentSurface<State, Api> {
  /** The kind agents see in `component`. The definition's name by default. */
  readonly kind?: string | ((state: State, api: Api) => string);
  /** What the snapshot reports, by the protocol's key; `api` reads the rest.
   * A reader that returns `undefined` leaves its key out. */
  readonly state?: Readonly<
    Record<string, (state: State, api: Api) => unknown>
  >;
  /** The actions it takes, by the protocol's name. */
  readonly actions?: Readonly<Record<string, AgentActionSpec<Api>>>;
  /** Its items as `{ value, label }`, from its data, never its elements; a
   * group's from the instances it owns. */
  readonly items?: (
    api: Api,
    members: readonly AgentMember[],
  ) => readonly AgentItem[];
  /** The part whose accessible name labels it, when it isn't the default. */
  readonly labelPart?: string;
  /** A closed list: a value must be one of its items. */
  readonly isClosed?: boolean;
  /** It hides other components, as tabs do, and a step may open it. */
  readonly reveals?: boolean;
  /** Its value is never shown, as a password's isn't. */
  readonly isSecret?: boolean;
  /** Whether it is listed now: Field only while it has errors. */
  readonly isShown?: (state: State) => boolean;
}

interface AgentActionSpec<Api> {
  /** Kinds the bridge checks and converts the args to before `run`. */
  readonly args?: readonly AgentArg[];
  /** Changes state through the same `api` function a person's input calls. */
  run(api: Api, args: readonly unknown[]): unknown;
  /** Whether it takes the action now; left out, always (TagGroup spec). */
  isShown?(api: Api): boolean;
}

/** An item as the protocol shows it: its key and its text. */
interface AgentItem {
  readonly value: string;
  readonly label: string;
  /** Refused as a value; not in the protocol's JSON. */
  readonly isDisabled?: boolean;
}

type AgentArg = 'boolean' | 'number' | 'text' | 'item' | 'items';

/** An instance this one owns, such as a radio group's radio. */
interface AgentMember {
  readonly props: Readonly<Record<string, unknown>>;
  readonly state: unknown;
  readonly label: string | undefined;
  readonly isDisabled: boolean;
}
```

The `agent` field comes after `connect()` in a definition: TypeScript types
its callbacks from what `setup()` and `expose()` return only once it has
read them, in the order they come. `api` reads what the public state doesn't
hold, such as NumberField's `min` and `max` and Dialog's role. `item` takes
one item, or a list while the component holds a list (a multiple Select).

Booleans read as predicates in this interface, as everywhere in UniAria
(`isClosed`, `isSecret`, `isShown`); the protocol's JSON keeps UI SDK's
names.

`select()` doesn't exist yet. Checkbox's and Switch's `input` handler does
the work inline: it sets `isSelected`, or asks its group to
(`components/checkbox/toggle.ts`, `onInput`). That work moves into an `api`
function both call, so a person's toggle and an agent's go through one
path. Other definitions need the same move wherever a handler does the work
itself (Runtime changes 3).

A definition without `agent` is listed with what the bridge reads on its
own: its kind (the name), its label, `disabled`, and `press` when it is
pressable. A custom component opts in the same way, and the custom
components guide shows how.

### Running a step

A step resolves its target as UI SDK does (`find`, `agent.ts:1231-1377`): an
exact ref, then a label or row text by whole words, then an item's label,
then a kind, with the same tie-breakers and the same "names N components"
failure. Then:

1. **Disabled refuses.** `disabled: true` and no actions when the state's
   `isDisabled` or `isReadOnly` is true, inside an inert subtree or a
   disabled fieldset, or behind an open modal dialog (`agent.ts:640-685`).
2. **Args are checked** against the action's `args`: a label resolves to its
   item's key from the definition's items, a closed list refuses anything
   else and a disabled item, a number outside `min` and `max` is refused
   (`valueFor`, `agent.ts:393-424`).
3. **`allow` decides,** with the resolved step.
4. **The action runs** inside the instance's batch, through the same `api`
   function a person's input calls (Switch's `select()`, `open()`), so
   validation, form values and change callbacks run as for a person. It
   never sets props or writes the DOM.
5. **The bridge waits and checks.** Two frames, or up to about a second
   while a controlled value comes back through props. A value still the old
   one fails with "didn't take"; one the consumer refused fails with
   "changed nothing" (`agent.ts:3123-3351`). Dates and times the component
   holds already, sent another way, are "already" so: a range sent end first
   (#509), or `14:30:00` where the field holds `14:30` (#514).

`press [text]` clicks the button with that text inside the component, or
its own trigger, with `element.click()`. UniAria's press already takes that
as a virtual click (`dom/press.ts`, `isVirtualClick`), the one a screen
reader sends. A component may have a `press` of its own that takes items: a
toast region's runs a toast's action, named by the toast's title, since two
toasts can both have an "Undo" (ToastRegion spec, Agent bridge). `expect`
checks and changes nothing.

Lists need no trick UniAria lacks: its collections are data and its
overlays stay mounted, so a closed Select lists its items from `items`
without opening, where UI SDK has to open a list for a moment to read
items that render only while it's open (`listItems`, `agent.ts:3398-3462`).

### Labels, rows and sections

- **Label:** the accessible name of the definition's `labelPart`, else the
  first of its `label`, `input`, `title`, `trigger` and `root` parts that
  has one, shown parts first, so an open dialog is named by its title and a
  closed one by its trigger: `aria-labelledby`, `aria-label`, a `<label>`, then text content,
  capped at 80 characters (`ui-sdk:page/observe/marks.ts:90-140`). UniAria's
  parts carry their ARIA references already, so this reads what a screen
  reader reads.
- **Row:** the other text on the component's `li`, `tr`, `[role=row]` or
  `[role=listitem]`, as "Jane Doe" names the menu on her row.
- **Section:** the names of the labelled regions around it, added when
  another entry has the same label or it is off the page.

### Change source

UI SDK's change callbacks receive `source: "agent"` for every change a step
sets off, so an app can log, gate or undo an agent's changes on their own
(`ui-sdk:foundation/kernel/details.ts:302-305`). UniAria's do too: a step
runs inside `withChangeSource('agent', …)` (change details spec), so every
change it sets off, a press's included, reports the source `agent`.

### Safety

- **Only what a person can reach.** A component whose parts are all hidden
  (`checkVisibility()`, Baseline widely available since 2026-09-05), under
  `aria-hidden` or exiting isn't listed. A closed overlay's content is
  hidden while closed, in the top layer and in the fallback alike.
- **Secrets.** A definition's `isSecret`, `data-agent-secret`, or an input
  whose `type` or `autocomplete` is a password, a one-time code or a card
  number: values, queries, errors and failure messages read `"[redacted]"`,
  `expect` is refused, and the "didn't take" check is skipped, so a guess
  can't be tested (`ui-sdk:page/observe/registry.ts:231-282`).
- **Page text is data.** Labels and rows can hold what users wrote. The
  tools' descriptions say so, and an exact label never wins over another
  component whose label or row holds the same words
  (`agent.ts:1226-1230`).
- **One call at a time,** and every place a step opens is its own `allow`
  check.

## Components

| UniAria           | Kind (`component`)         | Snapshot state                                                    | Actions                                                                      | Items                              |
| ----------------- | -------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------- |
| Button            | `button`                   | —                                                                 | `press`                                                                      | —                                  |
| ToggleButton      | `toggle`                   | `pressed` ← `isSelected`                                          | `setPressed`                                                                 | —                                  |
| TextField         | `input` or `textarea`      | `value`                                                           | `setValue`, `clear`                                                          | —                                  |
| NumberField       | `number-input`             | `value`, `min`, `max`                                             | `setValue`, `increment`, `decrement`                                         | —                                  |
| FileField         | `file-input`               | `value` (the names), `multiple`, `accept`                         | `remove`, `clear`                                                            | the files, by key                  |
| OneTimeCodeField  | `otp-input`                | `value`, never shown                                              | `setValue`, `clear`                                                          | —                                  |
| Checkbox          | `checkbox`                 | `checked` ← `isSelected`                                          | `setChecked`                                                                 | —                                  |
| Switch            | `switch`                   | `checked` ← `isSelected`                                          | `setChecked`                                                                 | —                                  |
| CheckboxGroup     | `checkbox`                 | `value` (a list)                                                  | `setValue`                                                                   | its checkboxes                     |
| RadioGroup        | `radio`                    | `value`                                                           | `setValue`                                                                   | its radios                         |
| ColorArea         | `color-area`               | `value`. Not listed inside a ColorPicker                          | `setValue` (any color text)                                                  | —                                  |
| ColorField        | `color-field`              | `value`. Not listed inside a ColorPicker                          | `setValue` (any color text), `clear`                                         | —                                  |
| ColorChannelField | `color-channel-field`      | `value`. Not listed inside a ColorPicker                          | `setValue` (any color text), `clear`                                         | —                                  |
| ColorSwatchGroup  | `color-swatch-group`       | `value`. Not listed inside a ColorPicker                          | `setValue` (any color text)                                                  | —                                  |
| ColorPicker       | `color-picker`             | `value`, `open`                                                   | `setValue` (any color text), `clear`, `setOpen`                              | —                                  |
| ColorSlider       | `color-slider`             | `value`. Not listed inside a ColorPicker                          | `setValue` (any color text)                                                  | —                                  |
| Rating            | `rating`                   | `value`, `max`                                                    | `setValue`, and `clear` with the `clear` part. None when read-only           | —                                  |
| Listbox           | `listbox`                  | `value`, `multiple`                                               | `setValue`, `clear`                                                          | `items`                            |
| Select            | `select`                   | `open`, `value`                                                   | `setOpen`, `setValue`, `clear`                                               | `items`                            |
| Combobox          | `combobox`                 | `open`, `value`, `query` ← `inputValue`                           | `setOpen`, `setValue`, `clear`, `setQuery`                                   | `items`                            |
| Autocomplete      | `autocomplete`             | `open`, `value`                                                   | `setOpen`, `setValue`, `clear`                                               | `items`                            |
| Dialog            | `dialog` or `alert-dialog` | `open`, `text`, `buttons`                                         | `setOpen`, `press`                                                           | —                                  |
| Drawer            | `drawer`                   | `open`, `snapPoint`, `text`, `buttons`                            | `setOpen`, `setSnapPoint` (with two or more snap points), `press`            | —                                  |
| Popover           | `popover`                  | `open`, `text`, `buttons`                                         | `setOpen`, `press`                                                           | —                                  |
| Tooltip           | `tooltip`                  | `open`                                                            | `setOpen`                                                                    | —                                  |
| Field             | `field`                    | `errors`                                                          | —                                                                            | —                                  |
| Tabs              | `tabs`                     | `value` ← `selectedKey`                                           | `setValue`                                                                   | its tabs                           |
| Slider            | `slider`                   | `value` (a number, or a list with one per thumb), `min`, `max`    | `setValue`                                                                   | —                                  |
| Progress          | `progress`                 | `value`, `min`, `max`, `text`                                     | —                                                                            | —                                  |
| Meter             | `meter`                    | `value`, `min`, `max`, `text`                                     | —                                                                            | —                                  |
| Calendar          | `calendar`                 | `value`, `month`, `mode`                                          | `setValue`, `setMonth`, `previous`, `next`                                   | —                                  |
| DateField         | `date-input`               | `value`                                                           | `setValue`, `clear`                                                          | —                                  |
| TimeField         | `time-input`               | `value`                                                           | `setValue`, `clear`                                                          | —                                  |
| DatePicker        | `date-picker`              | `value`, `open`                                                   | `setValue`, `clear`, `setOpen`                                               | —                                  |
| Splitter          | `resizable`                | `layout`, `collapsed` ← `collapsedKeys`                           | `setLayout`, `collapse`, `expand`                                            | its panels                         |
| Toolbar           | `toolbar`                  | `buttons`                                                         | `press`                                                                      | —                                  |
| Disclosure        | `collapsible`              | `open` ← `isExpanded`                                             | `setOpen`                                                                    | —                                  |
| MenuList          | `menu`                     | `value` while any group is selectable                             | `activate`                                                                   | `items`                            |
| Menu              | `menu`                     | `open`, `value` while any is selectable                           | `setOpen`, `activate`                                                        | `items`                            |
| CommandList       | `command-list`             | `page`                                                            | `activate`                                                                   | `items`                            |
| CommandPalette    | `command-list`             | `open`, `page`                                                    | `setOpen`, `activate`                                                        | `items`                            |
| Tree              | `tree`                     | `expanded`; `value` or `checked`                                  | `setExpanded`, `expand`, `collapse`                                          | every row                          |
| TagGroup          | `tag-group`                | `value`, `multiple` while selectable                              | `setValue`, `clear` while selectable; `remove` while removable               | `items`                            |
| TagField          | `tag-field`                | `value` (a list), `query` ← `inputValue`; `open` with suggestions | `add`, `remove`, `setValue`, `clear`, `setQuery`; `setOpen` with suggestions | its options, then its other values |
| ToastRegion       | `toast-region`             | —                                                                 | `close` for dismissable toasts; `press` for a toast's action                 | its toasts                         |

The kinds are UI SDK's names for the same widgets (Resolved questions 1),
so an agent's step like
`{ "ref": "dialog", "action": "press", "args": ["Delete"] }` finds a UniAria
dialog too. A CheckboxGroup reports `checkbox`, as UI SDK's checkbox group
does, and tells itself apart by its list value and its items. The page
keeps UniAria's names in its markers (`data-uni="text-field"`). A menu's
`activate` takes an item's key and runs it as a press does: it checks a
checkable item, follows a link through the item's `click()`, and refuses a
disabled item (the Menu spec, Agent bridge). A tree reports `expanded`
(`expandedKeys`), and `value` with `multiple` while it selects or
`checked` (`value`) while it checks; it also takes `expandAll`,
`collapseAll`, and `setValue` or `setChecked`, which refuse disabled rows
and links, and lists every row, closed ones included, so `expand` shows
one (the Tree spec, Agent bridge). A splitter's `setLayout`, `collapse` and
`expand` move panels only across the handles a person can drag: they
refuse a layout that moves a disabled handle, and stop at one as Enter
does (owner, 2026-12-08, #362; the Splitter spec, Agent bridge).

Every entry also reports, where it applies, `disabled`, `required`,
`errors` (the text of its Field's error part), `placeholder`, `step` and
`multiple`.

## Package layout

```
packages/core/src/agent/
├── spec.md            This spec
├── index.ts           createAgent, registerTools, agentTools, the types
├── bridge.ts          snapshot, act, query, one call at a time
├── find.ts            Resolving a step's target
├── describe.ts        One entry: kind, label, state, items, actions
├── names.ts           Accessible names, rows and sections
├── marks.ts           data-agent-hidden, -secret, -confirm
├── tools.ts           The tools' descriptions and schemas (Apache 2.0)
└── *.test.ts, *.browser.test.ts
```

The `agent/` layer is generic over definitions, like the adapters: it may
import `runtime/` and `dom/`, never `components/`. Components import only
the `AgentSurface` type, which lives with `defineBehavior()` in `runtime/`.
The subpath goes in `tsdown.config.ts`, `package.json` `exports`,
`src/ssr-safety.test.ts` and `.size-limit.js`.

## Runtime changes

Each changes the runtime contract; the owner approved them with this spec
(2026-12-03).

1. **`agent` in `defineBehavior()`.** An optional `AgentSurface` (What a
   definition declares). It types its `state` against the definition's
   `expose()` and its actions against `setup()`'s `api`, and the
   development build checks that every action's `run` exists. It is data:
   nothing reads it unless the bridge is imported.
2. **A page registry in the binder.** `dom/registry.ts`: a `Set` of started
   instances with a part element, kept on `globalThis` under
   `Symbol.for('@uniaria/agents/v1')`. The binder adds an instance when it
   starts with an element and removes it when it stops. That is one `Set`
   write per start and stop, with no listener and no render.
3. **One path for a person and an agent.** Where a part handler changes
   state inline, as Checkbox's and Switch's `input` handler does, the work
   moves into an `api` function the handler and the agent surface both
   call. Behavior doesn't change; conformance scenarios check it.
4. **Change source.** Steps run with the source `agent` in change
   callbacks, through change details (#86, Resolved questions 2).
5. **Changes for `subscribe()`.** An instance reports each change to one of
   its own bindables, after its change callback and unless it was
   cancelled, to observers kept on `globalThis` under
   `Symbol.for('@uniaria/changes/v1')` (`runtime/observe.ts`). A composed
   definition's bindables report through their composer's, so a change
   reports once; with no observer, a change costs one lookup. The bridge
   turns each into the protocol's keys by reading the surface's `state`
   with the value before and after: a report's `readWith(value, read)`
   runs `read` with the bindable reading `value` and `getState()`
   computed afresh, so a key derived from it (Tabs' `value` from the tab
   shown, Splitter's `collapsed` from its layout) moves with it, and a
   controlled value reads as asked before its owner passes it back. A
   `<key>Commit` event with details
   (Slider's `valueCommit`, Splitter's `layoutCommit`) reports the commit
   of `key` too, and the bridge reports a person's steps on such a key
   once, at the commit, with the value from before the first step, as UI
   SDK does (`ui-sdk:page/observe/registry.ts:597-650`); a change no
   person made reports at once. `observe()` and `elementOf()` give the
   same stream without an agent (UI SDK's `/observe`).

## Testing

- **Node:** each definition's `agent` surface: state keys, args, actions
  run against `createInstance()`, with no DOM.
- **Browser, every engine:** the bridge on pages built from the custom
  elements, for target resolution, marks, secrets, disabled and inert
  states, waits, "didn't take" and "changed nothing".
- **Conformance:** a `snapshot` and `act` scenario per component, through
  React, Vue and custom elements (owner approval, as any change to
  `conformance/`).
- **Protocol fixtures:** the tools' names, schemas and descriptions, and
  the messages under Text is protocol too, compared with the pinned UI SDK
  version's. The snapshot and act results of a settings page compared,
  field by field, with UI SDK's for the same page, recorded in CI from
  `@ui-sdk/core` and `@ui-sdk/web` at the pinned version (Resolved
  questions 5): `tools.test.ts` compares the tools with the package's
  `agentTools`, and `packages/elements/src/agent-ui-sdk.browser.test.ts`
  builds one settings page with each library's elements and compares their
  snapshots, a task's `act` results and failing steps' messages. Where a
  UniAria entry differs on purpose, the test says so: a Select lists its
  items without opening, and has no search query.
- **Benchmark, by hand:** UI SDK's harness
  (`references/ui-sdk/benchmarks/agent`), unchanged, against the same
  settings screen built with UniAria's elements. It needs Claude Code and a
  model, so it isn't in CI. The screen is `apps/agent-benchmark`; its
  README has the run and the results (2026-12-03: one `act` and `done`,
  $0.021, as on UI SDK's own screen).

## Delivery

1. **Runtime, `snapshot`, `act` and `query`:** the `agent` field, the
   registry and the shared paths (Runtime changes 1 to 4); every component
   under Components; the marks, `allow` and secrets; `query` by text, kind
   and list (`within`, `from`); `registerTools`; the tools' comparison; and the
   docs pages (`docs/guide/agents.md`, `docs/api/agent.md`).
2. **Conformance scenarios:** a `snapshot` and `act` scenario per
   component, through React, Vue and custom elements, in a pull request of
   their own.
3. **Closed places and off-page entries:** `query({ closed: true })`,
   opening tabs behind a step (`reveals`), the `closed` entry, off-page
   entries, refs taken back on remount, and `subscribe()`.
4. **The pinned development dependencies and the benchmark run:** the
   tools' and the page's comparison with `@ui-sdk/core` and `@ui-sdk/web`
   at 0.1.0-beta.24, and UI SDK's settings benchmark against UniAria's
   elements.

## Not included

- UI SDK's history, staging and undo (`ui-sdk:page/history/`), which write
  values back through the bridge. They followed change details (#86) in
  their own entry, `@uniaria/core/history` (#112), so the bridge's bundle
  doesn't grow.
- Controls that aren't UniAria components. UI SDK lists only its own
  components too; a plain `<button>` is reached through `press` on the
  component around it.
- One page with both UI SDK and UniAria components: each library has its
  own registry, so each has its own bridge.
- A `window` global. The app decides where its agent finds the bridge, as
  UI SDK's benchmark puts it on `window.__agent` itself.

## Resolved questions

Decided by @tenphi on 2026-12-03. Questions 2 and 3 were left to the
agent's recommendation, which they follow.

1. **Kinds are UI SDK's** (owner, 2026-12-03). `component` reports UI SDK's
   name for the same widget (`input`, `number-input`, `radio`, `toggle`,
   and `checkbox` for a checkbox group), so a step that names a kind, and an
   agent used to UI SDK pages, finds UniAria's components. UniAria's own
   names stay on the page (`data-uni`) and may be re-assessed apart from
   this spec. Booleans drop `is` only in the protocol's JSON (`checked`,
   `open`): UniAria's own API keeps its predicates (owner, 2026-12-03).
2. **Change details get their own spec** (#86). A second argument to every
   change callback, `{ reason, event, source, cancel() }`, changes every
   component's callbacks. Until it lands, an agent's change reaches the app
   as any other does, and `allow` is the app's hook.
3. **Groups as UI SDK has them.** A RadioGroup is one entry with its radios
   as items, since a radio can't be turned off on its own: UI SDK's radios
   are its radio group's parts (`ui-sdk:components/radio/radio.ts:162`). A
   CheckboxGroup is an entry with a list value and its checkboxes as items,
   and each checkbox is listed too, so a step can name "Push" or set
   "Channels". UI SDK's checkbox group is its own primitive
   (`ui-sdk:components/checkbox/checkbox-group.ts:360`), and nothing in its
   registry leaves a grouped checkbox out.
4. **`@uniaria/core/agent`** (owner, 2026-12-03): a subpath of the core,
   sharing the binder's registry and the one version.
5. **UI SDK as a development dependency** (owner, 2026-12-03).
   `@ui-sdk/core` and `@ui-sdk/web` record the protocol fixtures in CI, at
   the pinned version, and nothing else uses them. They're on the approved
   list in the root AGENTS.md.
6. **The pin moves** (owner, 2026-12-03). A UI SDK minor release is
   reviewed against the protocol, and so is, while UI SDK is in beta, a
   release that changes the bridge's stable types, its tools or its
   messages (the comparisons show it), and the pin moves to it. UI SDK
   moves fast in beta, so `@ui-sdk/*` is exempt from the release-age
   policy in `pnpm-workspace.yaml` (owner, 2026-12-04).
