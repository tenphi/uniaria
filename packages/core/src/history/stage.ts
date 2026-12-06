/**
 * Trying values on the page and taking them back (issue #112): an agent's
 * suggestion shown on the real controls while a person looks at it, or a
 * preset previewed. The values go through the agent bridge like any agent
 * step, so `allow` decides and a controlled component can refuse, and
 * `revert()` puts back what each control had.
 *
 * Fixed over UI SDK (#184): `revert()` keeps a field someone changed after
 * its value went on, even back to the same value, since putting the old
 * value back would undo their edit. It hears changes through the bridge's
 * `subscribe()`, as history does, and writes through the bridge's guard, so
 * an edit made while a write waits on `allow` still wins. The first of
 * `revert()` and `accept()` decides (#205): `accept()` during a rollback
 * would stop the listening the rollback relies on.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/history/stage.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

import type { Agent, AgentComponent, AgentStep } from '../agent';
import { guardedActs } from '../agent/guard';

/** One value to put on a control: its ref or label, the key, and the value. */
export interface StagedChange {
  readonly ref: string;
  /** `value` by default, set with the component's `set<Key>` action. */
  readonly key?: string;
  readonly value: unknown;
}

/** A change that went on, with the value it replaced. */
export interface AppliedChange {
  readonly ref: string;
  readonly key: string;
  readonly before: unknown;
  readonly value: unknown;
}

export interface Staged {
  /** The changes that went on, each with the value it replaced. */
  readonly applied: readonly AppliedChange[];
  /**
   * Puts back what each control had, last change first, and resolves with
   * the changes it didn't put back: a private field's, whose value before
   * reads `"[redacted]"`, one refused, and one someone changed after it
   * went on, which keeps their edit. Runs once, and stops listening.
   */
  revert(): Promise<AppliedChange[]>;
  /**
   * Keeps the values, as when the person accepts the preview, and stops
   * listening for later edits. `revert()` then puts nothing back. The
   * first decision wins: once `revert()` began, this does nothing, and the
   * rollback keeps hearing edits until it ends (#205).
   */
  accept(): void;
}

const REDACTED = '[redacted]';

const setterOf = (key: string) =>
  `set${key.charAt(0).toUpperCase()}${key.slice(1)}`;

/** Sources that are the page's own changes, not a person's. */
const BY_PAGE = new Set(['agent', 'programmatic']);

const idOf = (change: { ref: string; key: string }) =>
  `${change.ref}\u0000${change.key}`;

/** The components on the page, without the list's markers. */
const onPage = (list: AgentComponent[] | { error: string }) =>
  Array.isArray(list)
    ? list.filter(
        (component) =>
          !component.offPage &&
          component.component !== 'more' &&
          component.component !== 'closed',
      )
    : [];

/**
 * Puts values on the page's controls through the agent bridge, and returns
 * how to take them back. A change whose control isn't found, or doesn't take
 * its key's action, or that the step refused, is skipped. A field someone
 * changes once staging began is theirs: the stage neither puts a value on it
 * nor takes one back.
 *
 * ```ts
 * const staged = await stageChanges(agent, [
 *   { ref: 'Volume', value: 80 },
 *   { ref: 'Theme', value: 'dark' },
 * ]);
 * // The person said no.
 * await staged.revert();
 * ```
 */
export async function stageChanges(
  agent: Agent,
  changes: readonly StagedChange[],
): Promise<Staged> {
  const guarded = guardedActs.get(agent.act);
  // The fields someone changed since staging began: the stage leaves them.
  const changedSince = new Set<string>();
  // While the stage's own step runs, its change and what it sets off (a
  // field that resets another) aren't edits; a person's input still is.
  let isStepping = false;
  const stopListening = agent.subscribe((observed) => {
    if (isStepping && BY_PAGE.has(observed.source)) return;
    changedSince.add(idOf(observed));
  });
  // One step, given up if someone changed its field first, including while
  // it waited on `allow`: the bridge's guard runs once `allow` answers.
  const write = async (id: string, steps: AgentStep[]) => {
    const isFresh = () => !changedSince.has(id);
    if (!isFresh()) return false;
    try {
      if (!guarded) {
        isStepping = true;
        return (await agent.act({ steps })).ok;
      }
      const result = await guarded(steps, () => {
        isStepping = isFresh();
        return isStepping;
      });
      return result.ok;
    } finally {
      isStepping = false;
    }
  };
  const components = onPage(agent.snapshot());
  // A long page's snapshot stops at its limit: past it, look the ref up.
  const find = async (ref: string) => {
    const match = (list: AgentComponent[]) =>
      list.find((component) => component.ref === ref) ??
      list.find((component) => component.label === ref);
    return (
      match(components) ??
      match(onPage(await agent.query({ within: ref }))) ??
      match(onPage(await agent.query({ text: ref })))
    );
  };
  const applied: AppliedChange[] = [];
  for (const change of changes) {
    const component = await find(change.ref);
    const key = change.key ?? 'value';
    const action = setterOf(key);
    if (!component || !component.actions.includes(action)) continue;
    const isDone = await write(idOf({ ref: component.ref, key }), [
      { ref: component.ref, action, args: [change.value] },
    ]);
    if (isDone) {
      applied.push({
        ref: component.ref,
        key,
        before: component[key],
        value: change.value,
      });
    }
  }
  let isSettled = false;
  return {
    applied,
    async revert() {
      if (isSettled) return [];
      isSettled = true;
      const failed: AppliedChange[] = [];
      try {
        for (const change of [...applied].reverse()) {
          const { ref, key, before } = change;
          const id = idOf(change);
          // A private value reads "[redacted]", which would land in the
          // field.
          const isDone =
            before !== REDACTED &&
            (await write(id, [{ ref, action: setterOf(key), args: [before] }]));
          if (!isDone) failed.push(change);
        }
      } finally {
        stopListening();
      }
      return failed;
    },
    accept() {
      // A rollback still running needs the listener to keep later edits.
      if (isSettled) return;
      isSettled = true;
      stopListening();
    },
  };
}
