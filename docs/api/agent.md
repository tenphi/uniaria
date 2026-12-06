---
title: Agent bridge
description: '@uniaria/core/agent: createAgent, registerTools, observe and the protocol an AI agent reads.'
---

`@uniaria/core/agent` hands the UniAria components on a page to an AI agent.
It speaks [UI SDK](https://ui-sdk.dev)'s agent protocol, so its tools, input,
output and messages are UI SDK's. The [Agents guide](../guide/agents.md)
shows how to use it; this page lists the API.

```ts
import {
  agentTools,
  createAgent,
  elementOf,
  observe,
  registerTools,
} from '@uniaria/core/agent';
```

## createAgent

```ts
createAgent(options?: AgentOptions): Agent
```

| Option    | Type                                                             | Description                                                                                                                            |
| --------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `allow`   | `(step: AgentAction, { signal }) => boolean \| Promise<boolean>` | Asked before every step, and before each overlay a press opens. `false` refuses the step. `signal` aborts when the step stops waiting. |
| `timeout` | `number`                                                         | How long a step waits for `allow`, in ms. 5 minutes by default.                                                                        |

The bridge reads every UniAria component on the page, in every adapter,
including ones that started before it was created.

### Agent

| Member                        | Returns                                  | Description                                                                                                                           |
| ----------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `snapshot()`                  | `AgentComponent[]`                       | The components a person can reach now, in page order. A page with more than 100 ends with `{ ref: 'more', component: 'more', more }`. |
| `act({ steps }, { signal }?)` | `Promise<ActResult>`                     | Runs the steps in order and stops at the first that fails. With `signal` aborted, a step waiting on `allow` fails as cancelled.       |
| `query(input)`                | `Promise<AgentComponent[] \| { error }>` | Components whose label or row holds `text`, of `kind`, or one list's items (`within`), 50 at a time from `from`.                      |
| `subscribe(listener)`         | `() => void`                             | Calls `listener` with every [change](#observedchange) to a component an agent can see until the returned function runs.               |
| `tools`                       | `typeof agentTools`                      | The three tools, for a model API.                                                                                                     |

`act` and `query` run one at a time, in the order they were called.

A snapshot lists the components on the page first, then those that left it
(`offPage: true`, with the state they had), then, on a page with closed
places, `{ ref: 'closed', component: 'closed', closed, note }`: the labels
of the sections and tabs a step can open. `query({ closed: true })` reads
what those hold too.

## The protocol

### AgentComponent

| Key         | Type                 | Description                                                                                                                                    |
| ----------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `ref`       | `string`             | `c<N>`, the component's while it is on the page.                                                                                               |
| `component` | `string`             | Its kind: `input`, `select`, `dialog`. See [Components](../guide/agents.md#components).                                                        |
| `actions`   | `string[]`           | What it takes now. None while it's disabled.                                                                                                   |
| `label`     | `string`             | Its accessible name.                                                                                                                           |
| `row`       | `string`             | The other text on its row (`li`, `tr`, `[role=row]`).                                                                                          |
| state       | `unknown`            | `value`, `checked`, `pressed`, `open`; `min`, `max`, `step`, `placeholder`, `query`, `multiple`, `required`, `errors` when they say something. |
| `items`     | `{ value, label }[]` | Its items, when there are ten or fewer.                                                                                                        |
| `more`      | `number`             | How many items it has, when there are more: `query` with `within` lists them.                                                                  |
| `text`      | `string[]`           | What an open overlay says: its title, description and content.                                                                                 |
| `buttons`   | `string[]`           | The buttons inside an open overlay, for `press`.                                                                                               |
| `section`   | `string`             | The labelled regions around it, `"Billing > Email"`, when another component has its name.                                                      |
| `confirm`   | `string`             | What `data-agent-confirm` says, when a person must make its change.                                                                            |
| `disabled`  | `true`               | A person can't change it now.                                                                                                                  |

### AgentStep and ActResult

A step is `{ ref, action, args? }`: a component's ref, label, row text or
kind, one of its actions, and the arguments.

```ts
interface ActResult {
  ok: boolean;
  error?: { step: number; message: string };
  steps: {
    step: number;
    ref: string;
    result?: unknown;
    changes?: AgentChange[];
    gone?: string[];
  }[];
  open?: AgentComponent[]; // the components the call acted on that are still open
  appeared: AgentComponent[]; // new on the page during the call
  values: Record<string, unknown>; // `${ref} ${label}` → value, the touched fields first
}
```

An `AgentChange` is `{ component, label?, key, value }`. An `AgentAction`,
what `allow` receives, is the step resolved to its component:
`{ ref, component, label?, action, args, confirm? }`.

### ObservedChange

What `subscribe()` and `observe()` report: `{ ref, component, id, label?,
row?, key, value, previous, reason, source }`. `key` is the protocol's
(`checked`, `value`, `open`, `query`), `reason` the
[change's reason](../guide/state.md#why-a-value-changed), and `source`
`agent` for a step's change.

A change an interaction makes in steps and then commits, like a Slider's
drag or a Splitter's resize, comes once, when it commits: `previous` is the
value from before the drag, and `reason` and `source` are the commit's. A
drag put back with Escape reports nothing. A change no person made (code's,
an agent's) has no interaction to commit it, so it comes at once. A
cancelled change isn't reported. A controlled component reports the change
it asked for before its owner passes the value back. One change reports
each key it moves, like a Splitter's `layout` and `collapsed`, and an
autocomplete's `query` reports as its text changes.

## observe

```ts
observe(listener: (change: ObservedChange) => void, options?: ObserveOptions): () => void
```

Calls `listener` with every change to a UniAria component on the page, a
person's or an agent's, without an agent: for an activity log, analytics or
an audit trail. It names components as `snapshot()` does and reports what
`subscribe()` reports, also for components an agent can't see now (hidden
ones), except those inside `data-agent-hidden`. Returns a function that
stops it.

| Option   | Type                                              | Description                                                                                                               |
| -------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `within` | `Element \| (() => Element \| null \| undefined)` | Hears only components with a part inside this element. A function is read at each change, so the element may mount later. |
| `isLive` | `boolean`                                         | Hears every step of an interaction, like each move of a Slider's drag, and no commits.                                    |

## elementOf

```ts
elementOf(ref: string): Element | undefined
```

The element of a component by the ref `observe()`, `subscribe()` and
`snapshot()` give it: its root part, else its outermost part. For pointing
at a component, like scrolling an agent's change into view:

```ts
observe((change) => {
  if (change.source === 'agent') {
    elementOf(change.ref)?.scrollIntoView({ block: 'nearest' });
  }
});
```

## Marks

| Attribute                   | Effect                                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `data-agent-hidden`         | The element and everything in it is left out, and a step naming it fails.                                  |
| `data-agent-secret`         | Values, item labels and text inside read `"[redacted]"` or are left out, and failures say nothing of them. |
| `data-agent-confirm="what"` | A step that changes something inside needs `allow` to answer `true`; `confirm` is the text.                |

Password, one-time code and card fields (by `type` or `autocomplete`) are
secret without a mark.

## registerTools

```ts
registerTools(agent: Agent, options: { allow: Allow }): () => void
```

Registers the three tools with the browser's agent through WebMCP
(`document.modelContext.registerTool`), with `readOnlyHint` on `snapshot`,
`consequentialHint` on `act`, and `untrustedContentHint` on all three. Where
the browser has no WebMCP, it does nothing. `allow` is required and runs
after the agent's own. Returns a function that unregisters them.

## agentTools

The tools as JSON Schema: `act`, `query` and `snapshot`, each with its
`name`, `description` and `inputSchema`. They equal the version of
`@ui-sdk/core` the bridge follows, which a test checks.
