---
title: Agents
description: Let an AI agent read and operate the UniAria components on a page, one call per task.
---

An agent that operates a page usually reads a screenshot or the
accessibility tree, then clicks and types one control at a time. Every
control costs it a tool call or more, and it has to work out again how each
widget opens, filters and chooses.

The agent bridge, `@uniaria/core/agent`, gives it the components instead.
`snapshot()` lists them as data: a ref, a kind, a label, the value and the
actions each one takes. `act()` runs a whole task in one call, through each
component's own definition, so validation, form values and change callbacks
run as they do for a person. On the settings screen of UI SDK's benchmark,
an agent that drove the components this way used 2 tool calls instead of 17,
and took a quarter of the time.

The bridge speaks [UI SDK](https://ui-sdk.dev)'s agent protocol: the same
three tools, input, output and messages. An agent, a tool definition or a
harness written for UI SDK drives a UniAria page unchanged.

This page is about agents that operate a page. A coding agent that writes
code with UniAria gets its docs and the `uniaria-build` skill instead: see
[Set up with your coding agent](./getting-started.mdx#set-up-with-your-coding-agent).

## Set it up

Create the bridge once, on the page, and hand its tools to your agent:

```ts
import { createAgent } from '@uniaria/core/agent';

const agent = createAgent({
  // Asked before every step; return false to refuse it.
  allow: (step) => (step.confirm ? confirmWithPerson(step.confirm) : true),
});

// The tools' names, descriptions and JSON Schemas, for a model API.
const tools = agent.tools;

// Run a tool call the model made.
const result = await agent[call.name](call.input);
```

The bridge works with every adapter: it reads the components React, Vue and
the custom elements render, with no code per framework. It sees what started
before it was created too. A page that doesn't import it pays nothing for it.

### In the browser's own agent

`registerTools()` hands the three tools to the browser's agent through
[WebMCP](https://webmachinelearning.github.io/webmcp/) where the browser has
it, and does nothing where it doesn't. That agent isn't one you wrote, so it
needs an `allow` of its own, asked after the bridge's:

```ts
import { createAgent, registerTools } from '@uniaria/core/agent';

const agent = createAgent();
const unregister = registerTools(agent, {
  allow: (step) => step.action !== 'press' || confirm(`Press ${step.args[0]}?`),
});
```

## What an agent sees

`snapshot()` lists the components a person can reach now, in page order:

```json
[
  {
    "ref": "c1",
    "component": "input",
    "actions": ["setValue", "clear"],
    "label": "Display name",
    "value": "Acme"
  },
  {
    "ref": "c2",
    "component": "switch",
    "actions": ["setChecked"],
    "label": "Auto renew",
    "checked": false
  },
  {
    "ref": "c3",
    "component": "select",
    "actions": ["setOpen", "setValue", "clear"],
    "label": "Region",
    "open": false,
    "value": null,
    "items": [
      { "value": "fra", "label": "Frankfurt" },
      { "value": "iad", "label": "Virginia" }
    ]
  },
  {
    "ref": "c4",
    "component": "dialog",
    "actions": ["setOpen", "press"],
    "label": "Delete project",
    "open": false
  }
]
```

- **`ref`** stays the component's while it is on the page. A step can also
  name a component by its label, by the text on its row ("Jane Doe" for the
  menu on her row) or by its kind ("dialog").
- **`component`** is UI SDK's name for the widget, so an agent used to UI
  SDK pages knows it. The page keeps UniAria's names in its markers.
- **State** comes under the protocol's names: `value`, `checked`, `pressed`,
  `open`, and `min`, `max`, `step`, `required`, `errors` and `placeholder`
  when they say something.
- **`items`** are a list's options or a group's radios and checkboxes, from
  their data, even while a select is closed. A list with more than ten has
  `more`, their count, instead: `query` with `within` lists them.
- **`text`** and **`buttons`** are what an open dialog or popover says and
  the buttons in it.
- **`disabled: true`** and no actions while a person can't change it:
  disabled, read-only, or behind an open modal dialog.

What is hidden from a person is left out: a closed dialog's contents, an
element under `aria-hidden`, an overlay on its way out.

A component that left the page, or that a person can no longer see, like a
field in a dialog that closed, follows with `offPage: true` and the state it
had, so an agent checks it without opening anything. A component that comes
back, like a field that remounts, takes its ref again.

### Closed sections and tabs

A component whose definition says it `reveals` others, such as a tab list or
a collapsible section, hides what it holds while it's closed. The snapshot
ends with `{ ref: "closed", closed: [...] }`, the places that are closed. A
step names a component in one by its label, and the bridge opens the way to
it first, asking `allow` for each place it opens, and leaves it open:

```ts
await agent.act({
  steps: [{ ref: 'Billing > Auto renew', action: 'setChecked', args: [false] }],
});
```

Put the place first when two hold the same label, as above. `query({ closed:
true })` reads what every closed place holds, opening each to look and going
back.

## Running a task

`act()` runs steps in order and stops at the first that fails:

```ts
await agent.act({
  steps: [
    { ref: 'Display name', action: 'setValue', args: ['Initech'] },
    { ref: 'Region', action: 'setValue', args: ['Virginia'] },
    { ref: 'Auto renew', action: 'setChecked', args: [true] },
    { ref: 'Delete project', action: 'press', args: ['Delete'] },
    { ref: 'Save', action: 'press' },
  ],
});
```

- **`setValue`** takes text, a number, or an item's label or value
  (`"Virginia"` or `"iad"`). A list that holds many takes a list.
- **`setChecked`**, **`setPressed`** and **`setOpen`** take `true` or
  `false`.
- **`press`** clicks a button by its text. A closed dialog or popover opens
  itself first to find it. UniAria takes the click as a screen reader's, so
  it runs the same handlers.
- **`expect`** checks a value, a checked state or a row's text and changes
  nothing, so an `expect` before the save guards it.
- **`clear`**, **`increment`**, **`decrement`** and **`setQuery`** (a
  combobox's text) where a component takes them.

The result says what each step changed, the components that appeared, and
every field's value after, so the agent needn't look again. A step fails, and
says why, when it names nothing on the page, when a value isn't one of a
closed list's items, when a number is out of range, or when the change
didn't take, as a controlled value the app never accepts doesn't. The
messages are written for the model: one that names nothing lists the labels
on the page.

`query()` finds components without listing the page: by the words of a
label or row (`{ text: 'renew' }`), by kind (`{ kind: 'select' }`), or a
list's items (`{ within: 'Country', text: 'ger' }`), 50 at a time with
`from`.

Calls run one at a time, in the order they were made.

## Keeping the person in charge

Three attributes mark what an agent may do alone. Each covers its element and
everything inside it, and none changes what a person sees or does:

| Mark                        | Effect                                                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `data-agent-hidden`         | Left out everywhere. A step that names it fails: "isn't available to agents here".                                                      |
| `data-agent-secret`         | Its values read `"[redacted]"`, in snapshots, results and messages. Password, one-time code and card fields are by default.             |
| `data-agent-confirm="what"` | A step that changes it needs `allow` to answer `true`, with `confirm` set to the text. Without `allow`, it fails with "Needs a person". |

```html
<div data-agent-confirm="Deletes the project for everyone">
  <uni-button><button data-uni="button">Delete</button></uni-button>
</div>
```

`allow(step, { signal })` is asked before every step, with the component, the
action, its arguments, and `confirm` when the page marked it. It may return a
promise, as a dialog asking the person does; `signal` aborts when the step
stops waiting. A step `allow` doesn't answer within `timeout` (five minutes
by default) fails.

## Telling an agent's changes apart

Every change a step makes reports `source: 'agent'` in its
[change details](./state.md#why-a-value-changed), so the app can log, gate or
undo an agent's changes on their own:

```ts
const region = useSelect({
  onValueChange(value, { source }) {
    if (source === 'agent') audit.log('Region', value);
  },
});
```

On a custom element, the change event's `source` says the same.

`subscribe()` hears every change on the page, a person's or an agent's, with
the component's ref and label, the protocol's key (`checked`, `value`,
`open`), the value before and after, and the reason and source:

```ts
const stop = agent.subscribe((change) => {
  log.push(
    `${change.label}: ${change.key} ${change.previous} → ${change.value} (${change.source})`,
  );
});
```

A private value reads `"[redacted]"` there too, and a component an agent
can't see reports only opening and closing. A Slider's drag or a Splitter's
resize comes once, when it commits, with the value from before the drag, so
an agent hears what a person did, not every pixel of it.

`observe()` reports the same changes without creating an agent, for an
activity log or analytics. `within` limits it to one part of the page,
`isLive` hears every step of a drag, and `elementOf(ref)` finds a change's
component on the page:

```ts
import { elementOf, observe } from '@uniaria/core/agent';

const stop = observe(
  (change) => {
    if (change.source === 'agent') {
      elementOf(change.ref)?.scrollIntoView({ block: 'nearest' });
    }
  },
  { within: () => document.querySelector('#settings') },
);
```

## Components

| Component              | Kind (`component`)                                            | State                                                                  | Actions                                                                                         |
| ---------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Button                 | `button`                                                      | —                                                                      | `press`                                                                                         |
| ToggleButton           | `toggle`                                                      | `pressed`                                                              | `setPressed`                                                                                    |
| TextField              | `input` or `textarea`                                         | `value`                                                                | `setValue`, `clear`                                                                             |
| NumberField            | `number-input`                                                | `value`, `min`, `max`, `step`                                          | `setValue`, `increment`, `decrement`, `clear`                                                   |
| FileField              | `file-input`                                                  | `value` (the names), `multiple`, `accept`                              | `remove`, `clear`, with its files                                                               | —   |
| OneTimeCodeField       | `otp-input`                                                   | `value`, never shown                                                   | `setValue`, `clear`                                                                             | —   |
| Checkbox               | `checkbox`                                                    | `checked`                                                              | `setChecked`                                                                                    |
| Switch                 | `switch`                                                      | `checked`                                                              | `setChecked`                                                                                    |
| CheckboxGroup          | `checkbox`                                                    | `value`, a list                                                        | `setValue`, with its checkboxes as items                                                        |
| RadioGroup             | `radio`                                                       | `value`                                                                | `setValue`, with its radios as items                                                            |
| Rating                 | `rating`                                                      | `value`, `max`                                                         | `setValue`, and `clear` with the `clear` part. None when read-only                              |
| Listbox                | `listbox`                                                     | `value`, `multiple`                                                    | `setValue`, `clear`                                                                             |
| Select                 | `select`                                                      | `open`, `value`, `multiple`                                            | `setOpen`, `setValue`, `clear`                                                                  |
| Combobox               | `combobox`                                                    | `open`, `value`, `query`                                               | `setOpen`, `setValue`, `clear`, `setQuery`                                                      |
| Autocomplete           | `autocomplete`                                                | `open`, `value`                                                        | `setOpen`, `setValue`, `clear`                                                                  |
| Dialog                 | `dialog` or `alert-dialog`                                    | `open`, `text`, `buttons`                                              | `setOpen`, `press`                                                                              |
| Drawer                 | `drawer`                                                      | `open`, `snapPoint`, `text`, `buttons`                                 | `setOpen`, `setSnapPoint` (with two or more snap points), `press`                               |
| Popover                | `popover`                                                     | `open`, `text`, `buttons`                                              | `setOpen`, `press`                                                                              |
| Tooltip                | `tooltip`                                                     | `open`                                                                 | `setOpen`                                                                                       |
| ToastRegion            | `toast-region`, while it has toasts                           | —                                                                      | `close` for toasts the user may dismiss, `press` for a toast's action, with its toasts as items |
| Tabs                   | `tabs`                                                        | `value`, the tab shown                                                 | `setValue`, with its tabs as items                                                              |
| Slider                 | `slider`                                                      | `value` (a number per thumb), `min`, `max`, `step`                     | `setValue`                                                                                      |
| ColorPicker            | `color-picker`                                                | `value`, `open`                                                        | `setValue` (a color's text), `clear`, `setOpen`                                                 |
| ColorArea, ColorSlider | `color-area`, `color-slider`, each only outside a ColorPicker | `value`                                                                | `setValue` (a color's text)                                                                     |
| ColorField             | `color-field`, only outside a ColorPicker                     | `value`                                                                | `setValue` (a color's text), `clear`                                                            |
| ColorChannelField      | `color-channel-field`, only outside a ColorPicker             | `value`                                                                | `setValue` (a color's text), `clear`                                                            |
| ColorSwatchGroup       | `color-swatch-group`, only outside a ColorPicker              | `value`                                                                | `setValue` (a color's text)                                                                     |
| Progress               | `progress`                                                    | `value`, `min`, `max`, `text`                                          | —                                                                                               | —   |
| Meter                  | `meter`                                                       | `value`, `min`, `max`, `text`                                          | —                                                                                               | —   |
| Calendar               | `calendar`                                                    | `value`, `month` (`2026-12`), `mode` (`single`, `multiple` or `range`) | `setValue`, `setMonth`, `previous`, `next`                                                      |
| DateField              | `date-input`                                                  | `value`                                                                | `setValue`, `clear`                                                                             |
| TimeField              | `time-input`                                                  | `value`                                                                | `setValue`, `clear`                                                                             |
| DatePicker             | `date-picker`                                                 | `value`, `open`                                                        | `setValue`, `clear`, `setOpen`                                                                  |
| Splitter               | `resizable`                                                   | `layout`, `collapsed`                                                  | `setLayout`, `collapse`, `expand`, with its panels as items                                     |
| Toolbar                | `toolbar`                                                     | `buttons`                                                              | `press`                                                                                         |
| Disclosure             | `collapsible`                                                 | `open`                                                                 | `setOpen`                                                                                       |
| MenuList               | `menu`                                                        | `value`, while an item can be checked                                  | `activate`, with its items                                                                      |
| Menu                   | `menu`                                                        | `open`, `value`, while an item can be checked                          | `setOpen`, `activate`, with its items                                                           |
| CommandList            | `command-list`                                                | `page`                                                                 | `activate`, with every command, matching or not                                                 |
| CommandPalette         | `command-list`                                                | `open`, `page`                                                         | `setOpen`, `activate`, with every command, open or closed                                       |
| Tree                   | `tree`                                                        | `expanded`, and `value` or `checked`                                   | `setExpanded`, `expand`, `collapse`, with its rows as items                                     |
| TagGroup               | `tag-group`                                                   | `value`, `multiple`, while tags are selectable                         | `setValue`, `clear` while selectable; `remove` while removable; with its tags                   |
| TagField               | `tag-field`                                                   | `value`, `query` (the typed text)                                      | `add`, `remove`, `setValue`, `clear`, `setQuery`, with its values                               |
| Field                  | `field`, while it shows errors                                | `errors`                                                               | —                                                                                               |

A radio is its group's item, and a checkbox in a group is listed on its own
too. A tag group whose selection can't be empty (`allowsEmptySelection:
false`) takes no `clear`. A form isn't listed: its fields are, and its submit button is a
Button. A disclosure group isn't listed either: its disclosures are, and
`setOpen` on one goes through the group, collapsing the others where only
one opens at a time. A menu's `activate` runs an item by its key as a press
does: it checks a checkable item and follows a link, and a disabled item
refuses it. A closed menu lists its items too, and `activate` runs one
without opening it. A tree reports `value` while it selects and `checked`
while it checks, and takes `expandAll` and `collapseAll` too, and
`setValue` or `setChecked`, which refuse disabled rows and links. It lists
every row, closed ones included, and `expand` opens a row's ancestors, so
it shows. A tag group's `remove` asks you to remove the tags, as Delete does:
it reports `remove`, and the tags go once you take them out of `items`.

## Your own components

A definition tells the bridge about itself through its `agent` field, written
after `connect()`. Its actions call the same functions a person's input does:

```ts
export const spiceLevel = defineBehavior({
  name: 'spice-level',
  // …
  setup(ctx) {
    const setLevel = (value: number) =>
      ctx.props.value.set(value, changeOf('action'));
    return { setLevel /* , … */ };
  },
  expose: ({ props }) => ({ value: props.value.get() }),
  connect: /* … */,
  agent: {
    kind: 'slider',
    state: { value: (state) => state.value, min: () => 1, max: () => 5 },
    actions: {
      setValue: {
        args: ['number'],
        run: (api, [value]) => api.setLevel(value as number),
      },
    },
  },
});
```

Without an `agent` field, a component is listed by its name and label, and
takes `press` when its root is a button. See
[`agent` in the core API](../api/core.md#agent-surface) for every field.

## Undo and history

[`@uniaria/core/history`](../api/history.md) records every change through
`subscribe()` and puts values back through `act()`, so "undo what the
assistant changed" takes two lines:

```ts
import { createHistory } from '@uniaria/core/history';

const history = createHistory(agent);
await history.undoSource('agent');
```

`seek(n)` steps the page back and forth through the entries, and
`stageChanges()` tries an agent's suggestion on the real controls and takes
it back if the person says no. Values go back as an agent's steps, so your
`allow` is asked; a private field's value is never put back, and a field the
person edited after staging keeps their edit. `createStagedPreview()` does
the same for a list of options, such as presets: hovering one shows its
values on the form, and choosing it keeps them.

## Not included

- **Controls that aren't UniAria components.** A plain `<button>` inside a
  dialog is one of the dialog's `buttons`, and `press` reaches it there.
