/**
 * Every change to a UniAria component on the page, a person's or an
 * agent's, named the way the agent's `snapshot` names the component: for
 * logs, analytics, audit trails and the bridge's `subscribe()`. UI SDK's
 * `observe` (`ui-sdk:page/observe/observe.ts`, `registry.ts:597-650`).
 *
 * Settled by default: a person's steps on a key the component commits,
 * like a slider's drag, report once, at its `<key>Commit` event, with the
 * value from before the first step and the commit's reason and source. A
 * change no person made (code's, an agent's) has no interaction to commit
 * it, so it reports at once, and a commit after it starts from it. `live`
 * reports every step instead, and no commits.
 */

import type { Instance } from '../runtime';
import { observeChanges } from '../runtime/observe';
import { redact, scanPage, stateKeys } from './entries';
import type { Entry, Page } from './entries';
import { differs } from './text';
import type { ObservedChange } from './types';

/** The page, read once until the code next waits. */
let scanned: Page | undefined;
const pageNow = (): Page => {
  if (!scanned) {
    scanned = scanPage();
    queueMicrotask(() => (scanned = undefined));
  }
  return scanned;
};

/**
 * Whether a component commits `key` with a `<key>Commit` event that has
 * details, the only kind the runtime reports: `isOpen` → `openCommit`.
 */
const commits = (instance: Instance, key: string): boolean => {
  const name = key.replace(/^is(?=[A-Z])/, '');
  const event = `${name[0]!.toLowerCase()}${name.slice(1)}Commit`;
  const events: Readonly<Record<string, { hasDetails?: boolean }>> =
    instance.definition.events ?? {};
  return Object.hasOwn(events, event) && events[event]!.hasDetails === true;
};

/** Changes no person made: they have no interaction that commits them. */
const isPersons = (source: string) =>
  source !== 'agent' && source !== 'programmatic';

/**
 * Calls `listener` with each change to a component an agent may see (not
 * `data-agent-hidden`), under the protocol's keys, with the entry it is
 * for, until the returned function runs. `read` gives the page; the
 * bridge passes its own, which it reads again after each step.
 */
export function listenChanges(
  listener: (change: ObservedChange, entry: Entry, page: Page) => void,
  { isLive = false, read = pageNow } = {},
): () => void {
  /** The value before a person's first uncommitted step, by instance and key. */
  const started = new WeakMap<Instance, Map<string, unknown>>();
  return observeChanges(
    ({ instance, key, value, previous, details, isCommit }) => {
      let from = previous;
      if (isCommit) {
        const held = started.get(instance);
        if (isLive || !held?.has(key)) return;
        from = held.get(key);
        held.delete(key);
      } else if (!isLive && commits(instance, key)) {
        const isHeld = isPersons(details.source);
        const held = started.get(instance) ?? new Map<string, unknown>();
        started.set(instance, held);
        // A person's first step keeps the value before it; a change no
        // person made between steps reports now, and the commit starts
        // after it.
        if (held.has(key) !== isHeld) held.set(key, isHeld ? previous : value);
        if (isHeld) return;
      }
      const page = read();
      const entry = page.all.get(instance);
      if (!entry || entry.isOffLimits || !entry.surface?.state) return;
      // A change becomes the protocol's keys it moves: `isSelected` is a
      // switch's `checked` and a toggle button's `pressed`.
      const as = (held: unknown) => ({ ...entry.state, [key]: held });
      for (const name of stateKeys(entry)) {
        const readKey = entry.surface.state[name]!;
        const now = readKey(as(value), instance.api);
        const was = readKey(as(from), instance.api);
        if (!differs(was, now)) continue;
        listener(
          {
            ref: entry.ref,
            component: entry.kind,
            id: instance.id,
            ...(entry.label === undefined ? {} : { label: entry.label }),
            ...(entry.row === undefined ? {} : { row: entry.row }),
            key: name,
            value: redact(entry, now, name),
            previous: redact(entry, was, name),
            reason: details.reason,
            source: details.source,
          },
          entry,
          page,
        );
      }
    },
  );
}

/** What `observe` takes. */
export interface ObserveOptions {
  /**
   * Hears only components with a part inside this element, or the element
   * the function returns, read at each change, so it may mount later.
   */
  within?: Element | (() => Element | null | undefined);
  /**
   * Hears every step of an interaction, like each move of a slider's
   * drag, instead of one change when it commits.
   */
  isLive?: boolean;
}

/**
 * Calls `listener` with every change to a UniAria component on the page,
 * a person's or an agent's, until the returned function runs. Each names
 * the component as the agent's `snapshot` does (`ref`, `component`,
 * `label`), says why it changed and who changed it, and carries the value
 * before it. A change an interaction makes in steps and then commits, like
 * a slider's drag, is reported once, when it commits, with the value from
 * before it began; pass `isLive: true` to hear every step instead. Private
 * values read `"[redacted]"`, and a component inside `data-agent-hidden`
 * isn't reported.
 */
export function observe(
  listener: (change: ObservedChange) => void,
  { within, isLive = false }: ObserveOptions = {},
): () => void {
  return listenChanges(
    (change, entry) => {
      if (within) {
        const root = typeof within === 'function' ? within() : within;
        if (!root || !entry.elements.some((part) => root.contains(part))) {
          return;
        }
      }
      listener(change);
    },
    { isLive },
  );
}

/**
 * The element of a component by the ref `observe` and the agent's
 * `snapshot` give it: its root part, else its outermost part on the page.
 * For pointing at a component, like a highlight around what an agent just
 * changed.
 */
export function elementOf(ref: string): Element | undefined {
  for (const entry of pageNow().all.values()) {
    if (entry.ref !== ref) continue;
    const { elements } = entry;
    return (
      entry.parts.get('root') ??
      elements.find(
        (element) =>
          !elements.some(
            (other) => other !== element && other.contains(element),
          ),
      ) ??
      elements[0]
    );
  }
  return undefined;
}
