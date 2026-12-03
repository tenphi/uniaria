/**
 * The protocol's shapes (agent bridge spec, Shapes): UI SDK's
 * `AgentComponent`, `AgentStep`, `AgentAction` and `AgentChange`, kept as
 * they are, and what `act` and `query` return. The JSON keeps UI SDK's
 * names (`checked`, `open`); UniAria's own API keeps its predicates.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/agent/agent.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

/** One component as an agent sees it. */
export interface AgentComponent {
  /** What a step's `ref` and `query`'s `within` take. Stable while the component stays on the page. */
  ref: string;
  /** The component, like `"select"`. */
  component: string;
  /** Its accessible name, from its label or its element. */
  label?: string;
  /** Other text on its row, like the name beside a member's menu. */
  row?: string;
  /** Its value, checked or open state, and more it reports, like `min` and `max`. */
  [state: string]: unknown;
  /** The items it takes, like a radio group's, when they're few. `query` finds the rest. */
  items?: { value: string; label: string }[];
  /** How many items it has that `items` leaves out. `query` with `within` lists them. */
  more?: number;
  /** Text it shows, like a dialog's title and description. */
  text?: string[];
  /** Buttons inside it, for `press`, like a dialog's Cancel and Delete. */
  buttons?: string[];
  /** The labelled regions it's in, like `"Notifications > Email"`, when another component has its name. */
  section?: string;
  /** What `data-agent-confirm` says it does, when a person must make its change. */
  confirm?: string;
  /** True for a component that left the page, with the state it had. */
  offPage?: boolean;
  /** The actions it takes now. None while it's disabled or read-only. */
  actions: string[];
}

/** A change a call made, as the component's change callback saw it. */
export interface AgentChange {
  component: string;
  label?: string;
  key: string;
  value: unknown;
}

/** One step for `act`: a component's ref or label, and one of its `actions` with its arguments. */
export interface AgentStep {
  ref: string;
  action: string;
  args?: unknown[];
}

/** A step an agent asks to run, resolved to its component, for `allow` to decide. */
export interface AgentAction {
  ref: string;
  component: string;
  label?: string;
  /** One of the component's `actions`, like `"setValue"`, or `"press"` with the button's text, if any, as its argument. */
  action: string;
  args: unknown[];
  /** What `data-agent-confirm` says the step does, when a person must approve it. */
  confirm?: string;
}

/** What one step of an `act` call did. */
export interface ActStep {
  step: number;
  ref: string;
  result?: unknown;
  changes?: AgentChange[];
  gone?: string[];
}

/** What `act` returns. */
export interface ActResult {
  ok: boolean;
  error?: { step: number; message: string };
  steps: ActStep[];
  /** Components the call acted on that are still open. */
  open?: AgentComponent[];
  /** Components new on the page during the call. */
  appeared: AgentComponent[];
  /** `${ref} ${label}` → value, the fields the steps touched first. */
  values: Record<string, unknown>;
}

/** A change a person or an agent made to a component, as `subscribe` reports it. */
export interface ObservedChange {
  /** The component's ref, as in `snapshot`. */
  ref: string;
  component: string;
  /** The instance's id. */
  id: string;
  label?: string;
  row?: string;
  /** What changed, under the protocol's name: `value`, `checked`, `open`. */
  key: string;
  value: unknown;
  /** The value before, redacted the same way, so a log can undo it. */
  previous: unknown;
  /** Why it changed, as the change details say: `press`, `option`, `action`. */
  reason: string;
  /** Who changed it: `mouse`, `keyboard`, `touch`, `pen`, `virtual`, `programmatic` or `agent`. */
  source: string;
}

/** What `query` takes. */
export interface AgentQuery {
  text?: string;
  within?: string;
  kind?: string;
  closed?: boolean;
  from?: number;
}

/**
 * Whether a step may run, given its component. Return false, or a promise
 * of false, to refuse it. `signal` aborts when the step stops waiting.
 */
export type Allow = (
  step: AgentAction,
  context: { signal: AbortSignal },
) => boolean | Promise<boolean>;
