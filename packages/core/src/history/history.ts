/**
 * Change history on top of the agent bridge (issue #112): every change a
 * person or an agent makes to the page's components, in order, with a way to
 * step back through them, and to undo only what one source did, such as
 * "undo what the assistant changed".
 *
 * It hears changes through the bridge's `subscribe()` and puts values back
 * through its `act()`, so it wires to no control: a write goes through the
 * same `api` function a person's input calls, `allow` still decides, and a
 * controlled component's change callback can still refuse it, which counts
 * as not put back. A change made after stepping back drops the entries after
 * it, as undo in an editor does. A change someone makes while a write waits
 * on `allow` wins: that key isn't put back. A private value (a password, or
 * inside `data-agent-secret`) reads `"[redacted]"`, so it is never put back.
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/history/history.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

import type { Agent, ObservedChange } from '../agent';
import { guardedActs } from '../agent/guard';
import { pageInstances } from '../dom/registry';

/** One change in the history. */
export interface HistoryEntry {
  readonly id: string;
  /** The component's ref, as in the agent's `snapshot()`. */
  readonly ref: string;
  /** Its label, else its kind, like `"select"`. */
  readonly label: string;
  /** What changed, under the protocol's name: `value`, `checked`, `pressed`. */
  readonly key: string;
  readonly value: unknown;
  /** The value before, which stepping back over the change puts back. */
  readonly previous: unknown;
  /** Who made it: `agent`, or how a person did, like `mouse` or `keyboard`. */
  readonly source: string;
  /** Why, as the change details say: `input`, `press`, `option`, `action`. */
  readonly reason: string;
  /** Undone by `undoSource()`, and left out of the page's state. */
  readonly isReverted?: boolean;
  /**
   * A private field's change, whose `value` or `previous` reads
   * `"[redacted]"`: stepping back never puts it back, and reports it.
   */
  readonly isRedacted?: boolean;
}

/** What `createHistory()` records. */
export interface HistoryOptions {
  /**
   * Hears only the components with a part inside this element, like one
   * panel; a function that returns none hears nothing. The whole page by
   * default.
   */
  readonly within?: Element | (() => Element | null | undefined);
  /** The keys worth an entry. `value`, `checked` and `pressed` by default. */
  readonly keys?: readonly string[];
  /**
   * Folds a run of changes to one component's key, by one source for one
   * reason, into one entry, like the letters of a word typed. A chosen
   * option and an action are always entries of their own. True by default.
   */
  readonly shouldCoalesce?: boolean;
}

/** One value to put back: a component's ref, its key, and the value. */
export interface HistoryStep {
  readonly ref: string;
  readonly key: string;
  readonly value: unknown;
}

export interface History {
  /** Every entry, oldest first. */
  entries(): readonly HistoryEntry[];
  /** How many entries are applied: `entries().length` is now, 0 the start. */
  position(): number;
  /** Calls `listener` whenever the entries or the position change. */
  subscribe(listener: () => void): () => void;
  /**
   * Puts the page back to how it was after `to` entries, or forward again,
   * and resolves with the values it couldn't put back. When none went back,
   * the position stays where it was.
   */
  seek(to: number): Promise<HistoryStep[]>;
  /**
   * Undoes every applied change one source made, like `"agent"`, keeps the
   * rest, and resolves with the values it couldn't put back, whose entries
   * stay applied.
   */
  undoSource(source: string): Promise<HistoryStep[]>;
  /** Forgets every entry, keeping the page as it is. */
  clear(): void;
  /** Stops recording. */
  destroy(): void;
}

/** A private value, as the bridge reports it. */
const REDACTED = '[redacted]';

/** Reasons that are an entry each: a chosen option, a public action. */
const DISTINCT = new Set(['option', 'action']);

const idOf = (change: { ref: string; key: string }) =>
  `${change.ref}\u0000${change.key}`;

/** The action that sets a key, as the bridge names it: `setValue`. */
const setterOf = (key: string) =>
  `set${key.charAt(0).toUpperCase()}${key.slice(1)}`;

const round = (value: unknown): unknown =>
  typeof value === 'number'
    ? Math.round(value * 100) / 100
    : value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).map(([key, inner]) => [key, round(inner)]),
        )
      : value;

const show = (value: unknown): string =>
  Array.isArray(value)
    ? value.join(', ') || 'none'
    : typeof value === 'object' && value !== null
      ? JSON.stringify(round(value)).replace(/"/g, '')
      : String(round(value));

/** A change in words, like "Agent set Region to Frankfurt". */
export function describeEntry(entry: HistoryEntry): string {
  return `${entry.source === 'agent' ? 'Agent' : 'You'} set ${entry.label} to ${show(entry.value)}`;
}

/** A key's value after the first `position` entries, skipping undone ones. */
function valueAt(
  entries: readonly HistoryEntry[],
  position: number,
  id: string,
): unknown {
  let value: unknown;
  let isSeen = false;
  for (const [index, entry] of entries.entries()) {
    if (idOf(entry) !== id) continue;
    if (!isSeen) value = entry.previous;
    isSeen = true;
    if (index >= position) break;
    if (!entry.isReverted) value = entry.value;
  }
  return value;
}

/**
 * Starts recording the page's changes and returns the history.
 *
 * ```ts
 * const history = createHistory(agent, { within: () => panel });
 * history.subscribe(() => render(history.entries(), history.position()));
 * await history.seek(0); // the page as it was when recording started
 * await history.undoSource('agent'); // only what the agent did
 * ```
 */
export function createHistory(
  agent: Agent,
  options: HistoryOptions = {},
): History {
  const act = guardedActs.get(agent.act);
  if (!act) {
    throw new Error(
      'createHistory needs an agent from createAgent, with its own act method.',
    );
  }
  const keys = options.keys ?? ['value', 'checked', 'pressed'];
  let entries: HistoryEntry[] = [];
  let position = 0;
  let count = 0;
  // The keys the running seek or undo puts back, less any changed meanwhile.
  let restoring = new Set<string>();
  const listeners = new Set<() => void>();
  const update = (next: HistoryEntry[], at: number) => {
    entries = next;
    position = at;
    for (const listener of [...listeners]) listener();
  };

  const isWithin = (change: ObservedChange) => {
    const { within } = options;
    if (within === undefined) return true;
    const root = typeof within === 'function' ? within() : within;
    if (!root) return false;
    for (const instance of pageInstances()) {
      if (instance.id !== change.id) continue;
      return (instance.definition.parts as readonly string[]).some((part) => {
        const element = instance.element(part as never) as Node | null;
        return !!element && root.contains(element);
      });
    }
    return false;
  };

  const heard = (observed: ObservedChange) => {
    const id = idOf(observed);
    if (observed.source === 'agent') {
      // The history's own write.
      if (restoring.has(id)) return;
    } else {
      // A person's change is newer than the one being put back: it stays.
      restoring.delete(id);
    }
    if (!keys.includes(observed.key) || !isWithin(observed)) return;
    const entry: HistoryEntry = {
      id: `e${++count}`,
      ref: observed.ref,
      label: observed.label ?? observed.component,
      key: observed.key,
      value: observed.value,
      previous: observed.previous,
      source: observed.source,
      reason: observed.reason,
      ...(observed.value === REDACTED || observed.previous === REDACTED
        ? { isRedacted: true }
        : {}),
    };
    // A change made from the past drops the future it replaces.
    const kept = entries.slice(0, position);
    const last = kept[kept.length - 1];
    if (
      options.shouldCoalesce !== false &&
      last &&
      !last.isReverted &&
      last.ref === entry.ref &&
      last.key === entry.key &&
      last.source === entry.source &&
      last.reason === entry.reason &&
      !DISTINCT.has(entry.reason)
    ) {
      update(
        [
          ...kept.slice(0, -1),
          {
            ...last,
            value: entry.value,
            ...(entry.isRedacted ? { isRedacted: true } : {}),
          },
        ],
        kept.length,
      );
      return;
    }
    update([...kept, entry], kept.length + 1);
  };
  const stop = agent.subscribe(heard);

  // One `act` per key, so one that's refused or gone doesn't stop the rest.
  // Resolves with the ones that didn't go back.
  const restore = async (steps: HistoryStep[]) => {
    restoring = new Set(steps.map(idOf));
    const redacted = new Set(
      entries.filter((entry) => entry.isRedacted).map(idOf),
    );
    const failed: HistoryStep[] = [];
    try {
      for (const step of steps) {
        const id = idOf(step);
        const isDone =
          step.value !== undefined &&
          !redacted.has(id) &&
          restoring.has(id) &&
          (
            await act(
              [
                {
                  ref: step.ref,
                  action: setterOf(step.key),
                  args: [step.value],
                },
              ],
              () => restoring.has(id),
            )
          ).ok;
        if (!isDone) failed.push(step);
      }
    } finally {
      restoring = new Set();
    }
    return failed;
  };

  // One seek or undo at a time, each planned from where the last left the page.
  let turn: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const next = turn.then(run);
    turn = next.catch(() => undefined);
    return next;
  };

  return {
    entries: () => entries,
    position: () => position,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    seek: (to) =>
      inTurn(async () => {
        const target = Math.max(0, Math.min(entries.length, Math.floor(to)));
        if (target === position) return [];
        const from = position;
        const before = entries;
        // Every key the stretch between touched goes to its value there.
        const touched = new Map<string, { ref: string; key: string }>();
        for (const entry of entries.slice(
          Math.min(target, from),
          Math.max(target, from),
        )) {
          touched.set(idOf(entry), { ref: entry.ref, key: entry.key });
        }
        // At the target while it writes, so a change made meanwhile drops
        // the future it replaces.
        update(entries, target);
        const failed = await restore(
          [...touched].map(([id, step]) => ({
            ...step,
            value: valueAt(entries, target, id),
          })),
        );
        // Nothing went back and nothing new was recorded: the page is
        // still where it was.
        if (failed.length === touched.size && entries === before) {
          update(entries, from);
        }
        return failed;
      }),
    undoSource: (source) =>
      inTurn(async () => {
        const undone = new Set<HistoryEntry>();
        const values = new Map<string, unknown>();
        const steps = new Map<string, { ref: string; key: string }>();
        for (const entry of entries.slice(0, position)) {
          const id = idOf(entry);
          if (!values.has(id)) values.set(id, entry.previous);
          if (entry.isReverted) continue;
          if (entry.source === source) {
            undone.add(entry);
            steps.set(id, { ref: entry.ref, key: entry.key });
          } else {
            values.set(id, entry.value);
          }
        }
        if (!steps.size) return [];
        const failed = await restore(
          [...steps].map(([id, step]) => ({ ...step, value: values.get(id) })),
        );
        const stayed = new Set(failed.map(idOf));
        update(
          entries.map((entry) =>
            undone.has(entry) && !stayed.has(idOf(entry))
              ? { ...entry, isReverted: true }
              : entry,
          ),
          position,
        );
        return failed;
      }),
    clear() {
      update([], 0);
    },
    destroy() {
      stop();
      listeners.clear();
    },
  };
}
