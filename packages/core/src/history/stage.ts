/**
 * Trying values on the page and taking them back (issue #112): an agent's
 * suggestion shown on the real controls while a person looks at it, or a
 * preset previewed. The values go through the agent bridge like any agent
 * step, so `allow` decides and a controlled component can refuse, and
 * `revert()` puts back what each control had.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/history/stage.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

import type { Agent, AgentComponent } from '../agent';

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
   * the changes it couldn't, like a private field's, whose value before
   * reads `"[redacted]"`. Runs once.
   */
  revert(): Promise<AppliedChange[]>;
}

const REDACTED = '[redacted]';

const setterOf = (key: string) =>
  `set${key.charAt(0).toUpperCase()}${key.slice(1)}`;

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
 * its key's action, or that the step refused, is skipped.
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
    const result = await agent.act({
      steps: [{ ref: component.ref, action, args: [change.value] }],
    });
    if (result.ok) {
      applied.push({
        ref: component.ref,
        key,
        before: component[key],
        value: change.value,
      });
    }
  }
  let isReverted = false;
  return {
    applied,
    async revert() {
      if (isReverted) return [];
      isReverted = true;
      const failed: AppliedChange[] = [];
      for (const change of [...applied].reverse()) {
        const { ref, key, before } = change;
        // A private value reads "[redacted]", which would land in the field.
        const isDone =
          before !== REDACTED &&
          (
            await agent.act({
              steps: [{ ref, action: setterOf(key), args: [before] }],
            })
          ).ok;
        if (!isDone) failed.push(change);
      }
      return failed;
    },
  };
}
