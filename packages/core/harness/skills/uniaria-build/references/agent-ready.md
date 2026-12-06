# Make it agent-ready

An AI agent can operate a UniAria page through the agent bridge, `@uniaria/core/agent`: one call per task instead of a click per control. It speaks UI SDK's agent protocol. Read `guide/agents.md` for the whole of it.

## The checklist

- **Every control has a name** an agent can say: a rendered `label` part, a `title` part for an overlay, or `aria-label` on the root. The bridge reads names as a screen reader does.
- **Two controls with one label** sit in different labelled regions (`<section aria-labelledby>`, `<fieldset><legend>`, `role="group"` with a name), so an agent can say "Billing > Auto renew".
- **A row's actions are on its row** (`li`, `tr`, `role="row"`), so "Jane Doe" names the menu beside her name.
- **Nothing is hand-rolled** that UniAria ships: the bridge drives components, not loose `<div role=…>`.
- **Marks** on what a person must decide or keep: `data-agent-confirm="Deletes the project"` on a destructive button (the app's `allow` then asks a person), `data-agent-secret` on private values, `data-agent-hidden` on what agents must never see. Password, one-time code and card fields are secret already.
- **A component of your own** gets an `agent` field, after `connect()`: its kind, its state under the protocol's names and its actions, each through the same function a person's input calls.

```ts
agent: {
  kind: 'collapsible',
  state: { open: (state) => state.isExpanded },
  actions: {
    setOpen: { args: ['boolean'], run: (api, [isOpen]) => api.setExpanded(isOpen as boolean) },
  },
  reveals: true, // it hides what it holds: a step opens it to reach a component inside
},
```

## Connect the bridge

```ts
import { createAgent, registerTools } from '@uniaria/core/agent';

const agent = createAgent({
  allow: (step) => (step.confirm ? askThePerson(step.confirm) : true),
});
// The tools for a model API, and a model's tool call:
const tools = agent.tools;
const result = await agent[call.name](call.input);
// Or hand them to the browser's own agent, where it has WebMCP:
const stop = registerTools(agent, { allow: (step) => !step.confirm });
```

Every change a step makes reports `source: 'agent'` in its change details, and `agent.subscribe(listener)` hears every change on the page; a drag (Slider, Splitter) comes once, when it commits. `observe(listener, { within, isLive })` from `@uniaria/core/agent` hears the same without an agent, and `elementOf(ref)` finds a change's component.

## Prove it with a test

```ts
import { createAgent } from '@uniaria/core/agent';

it('saves the settings in one call', async () => {
  // render the page first
  const result = await createAgent().act({
    steps: [
      { ref: 'Display name', action: 'setValue', args: ['Initech'] },
      { ref: 'Plan', action: 'setValue', args: ['Pro'] },
      { ref: 'Save', action: 'press' },
    ],
  });
  expect(result.error).toBeUndefined();
  expect(result.ok).toBe(true);
});
```

A step that fails says why, in words meant for the model: a label it can't find lists the labels on the page.
