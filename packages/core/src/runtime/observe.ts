/**
 * Every committed change, for the agent bridge's `subscribe()` (agent
 * bridge spec, Runtime changes 5): an instance reports each change to one
 * of its own bindables, with the value before and the change's details,
 * after its change callback ran and unless it was cancelled. A composed
 * definition's bindables report through their composer's, so a change
 * reports once. A `<key>Commit` event with details (Slider's `valueCommit`,
 * Splitter's `layoutCommit`) reports the commit of `key` too, so the bridge
 * can report an interaction's steps once, as UI SDK does.
 *
 * Observers live on `globalThis` under `Symbol.for('@uniaria/changes/v1')`,
 * so every copy of UniAria on the page reports to the same ones; with none,
 * a change costs one lookup.
 */

import type { ChangeDetails } from './change';
import type { Instance } from './instance';

/** One change to an instance's bindable, or the commit of its changes. */
export interface ObservedChange {
  readonly instance: Instance;
  /** The bindable: `value`, `isOpen`, `isSelected`. */
  readonly key: string;
  readonly value: unknown;
  readonly previous: unknown;
  readonly details: ChangeDetails;
  /**
   * The component reported its `<key>Commit` event (Slider's
   * `valueCommit`): the interaction that changed the bindable in steps
   * ended. `value` and `previous` are both the value now, so an observer
   * that reads only changes finds nothing changed.
   */
  readonly isCommit?: boolean;
  /**
   * Runs `read` with the bindable reading `value` instead of its own, and
   * the instance's `getState()` computed afresh from it: what the public
   * state was before the change (`readWith(previous, …)`) or after it,
   * which a controlled bindable's props don't hold yet.
   */
  readonly readWith: <T>(value: unknown, read: () => T) => T;
}

type Observer = (change: ObservedChange) => void;

const KEY = Symbol.for('@uniaria/changes/v1');

interface Holder {
  [KEY]?: Set<Observer>;
}

const observers = (): Set<Observer> =>
  ((globalThis as Holder)[KEY] ??= new Set());

/** Calls `observer` with every change until the returned function runs. */
export function observeChanges(observer: Observer): () => void {
  const all = observers();
  all.add(observer);
  return () => {
    all.delete(observer);
  };
}

/** Reports a change to every observer, if there is one. */
export function reportChange(change: ObservedChange): void {
  const all = (globalThis as Holder)[KEY];
  if (!all?.size) return;
  for (const observer of [...all]) observer(change);
}
