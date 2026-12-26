/**
 * The agent bridge (agent bridge spec): the components on the page, read
 * and driven through their own definitions, so an AI agent operates the UI
 * without a screenshot or a click per control. `snapshot()` lists them,
 * `act()` runs a whole task's steps and stops at the first that fails, and
 * `query()` finds components and list items. Its input, output and messages
 * are UI SDK's, so an agent written for UI SDK drives a UniAria page.
 *
 * A step runs the action its definition's `agent` surface declares, through
 * the same `api` function a person's input calls, with the change source
 * `agent`; a press clicks the button, which UniAria takes as a virtual
 * click. `allow` decides each step, and the page's marks decide what an
 * agent may do alone (`./marks`).
 *
 * Adapted from UI SDK (https://github.com/vercel-labs/ui),
 * packages/core/src/page/agent/agent.ts, at 0.1.0-beta.24.
 * Copyright Vercel, Inc. Licensed under the Apache License, Version 2.0:
 * https://www.apache.org/licenses/LICENSE-2.0
 */

import type { AgentItem, Instance } from '../runtime';
import { withChangeSource } from '../runtime';
import { guardedActs } from './guard';
import {
  buttonsOf,
  describe,
  fieldKey,
  isDisabled,
  isInert,
  itemElements,
  itemsOf,
  leftPage,
  ownButton,
  redact,
  scanPage,
  stateKeys,
  textOrName,
} from './entries';
import type { Entry, Page } from './entries';
import { confirmOf, isMarkedSecret, isOffLimits } from './marks';
import { listenChanges } from './observe';
import {
  brief,
  differs,
  fold,
  isPlain,
  messageOf,
  quoted,
  sameDates,
  sameValue,
  wordsOf,
} from './text';
import { agentTools } from './tools';
import type {
  ActResult,
  ActStep,
  AgentAction,
  AgentChange,
  AgentComponent,
  AgentQuery,
  AgentStep,
  Allow,
  ObservedChange,
} from './types';

/** What `createAgent()` takes. */
export interface AgentOptions {
  /**
   * Whether a step may run, given its component. Return false, or a promise
   * of false, to refuse it. `signal` aborts when the step stops waiting, so
   * a confirm the app shows can close.
   */
  readonly allow?: Allow;
  /** How long a step waits for `allow` before it fails, in ms. 5 minutes by default. */
  readonly timeout?: number;
}

/** The bridge: three methods that are also its tools. */
export interface Agent {
  /** The components on the page now, as agents see them. */
  snapshot(): AgentComponent[];
  /** Runs steps in order, as the agent, and reports what they changed. */
  act(
    input: { steps: AgentStep[] },
    options?: { signal?: AbortSignal },
  ): Promise<ActResult>;
  /** Finds components and list items without listing the page. */
  query(input: AgentQuery): Promise<AgentComponent[] | { error: string }>;
  /**
   * Calls `listener` with every change to a component, a person's or an
   * agent's, until the returned function runs. The same as `observe`: a
   * change an interaction commits, like a slider's drag, comes once, when
   * it commits. A change to a component an agent can't see isn't
   * reported, apart from it opening or closing.
   */
  subscribe(listener: (change: ObservedChange) => void): () => void;
  /** `agentTools`: what the three take, for an agent that finds the bridge. */
  readonly tools: typeof agentTools;
}

// Actions another one covers, which still work as a step's action.
const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  open: ['setOpen'],
  close: ['setOpen'],
  show: ['setOpen'],
  hide: ['setOpen'],
  toggle: ['setOpen', 'setChecked', 'setPressed'],
  select: ['setValue'],
};
const OPEN_AFTER: Readonly<Record<string, boolean>> = {
  open: true,
  show: true,
  close: false,
  hide: false,
};

// Two frames, so the framework has rendered what a call changed. A hidden
// tab runs no frames, so a timer stands in there.
const frames = () =>
  new Promise<void>((resolve) => {
    const document = (globalThis as { document?: Document }).document;
    if (!document || document.hidden) {
      setTimeout(resolve, 32);
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

// How long a held change gets before it counts as refused, in milliseconds,
// and in waits on a page whose frames come late.
const PATIENCE = 1000;
const LEAST_WAITS = 5;

/** Waits while a change is held, up to that; returns whether it waited. */
const whileHeld = async (
  isHeld: () => boolean,
  signal?: AbortSignal,
): Promise<boolean> => {
  const end = Date.now() + PATIENCE;
  let waits = 0;
  while (
    isHeld() &&
    !signal?.aborted &&
    (waits < LEAST_WAITS || Date.now() < end)
  ) {
    await frames();
    waits++;
  }
  return waits > 0;
};

// The most components one `snapshot` or `query` returns.
const LIMIT = 100;

// The last entry of a list cut short, shaped like a component.
const moreOf = (more: number): AgentComponent => ({
  ref: 'more',
  component: 'more',
  more,
  use: 'query',
  actions: [],
});

// The errors of a step that named something the page doesn't have.
const guessed = new WeakSet<Error>();
const wrongGuess = (message: string, cause?: unknown) => {
  const error = new Error(message, cause === undefined ? {} : { cause });
  guessed.add(error);
  return error;
};
// The errors of a step `allow` never answered: sending it again asks again.
const unanswered = new WeakSet<Error>();
// The errors that say a name is nowhere on the page, which closed places
// are then looked through for.
const unfound = new WeakSet<Error>();

// The most closed places one step opens to look for its component.
const REACH = 24;

// The last entry of a list on a page with closed tabs or sections.
const closedOf = (closed: string[]): AgentComponent => ({
  ref: 'closed',
  component: 'closed',
  closed,
  note: 'act finds a component in these by its label and opens the tab or section itself, so one act can hold every step. query with closed: true lists what they hold.',
  actions: [],
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const STEP_SHAPE = '{ "ref": "…", "action": "…", "args": […] }';

/**
 * What is wrong with the shape of an `act` call, checked on every step
 * before the first runs: a step run on half of what was meant can't be
 * taken back.
 */
function malformed(
  input: unknown,
): { step: number; message: string } | undefined {
  const fail = (step: number, message: string) => ({
    step,
    message: `${message} No step ran.`,
  });
  if (!isRecord(input) || !Array.isArray(input.steps) || !input.steps.length) {
    const given = Array.isArray(input)
      ? 'a list on its own'
      : isRecord(input) && ('ref' in input || 'action' in input)
        ? 'a step on its own'
        : quoted(input);
    return fail(0, `act takes { "steps": [${STEP_SHAPE}] }, not ${given}.`);
  }
  const extra = Object.keys(input).find((key) => key !== 'steps');
  if (extra) {
    return fail(0, `act takes "steps" and nothing else, not "${extra}".`);
  }
  for (const [index, step] of (input.steps as unknown[]).entries()) {
    const at = `steps[${index}]`;
    if (!isRecord(step)) {
      return fail(index, `${at} is ${quoted(step)}, not ${STEP_SHAPE}.`);
    }
    const { ref, action, args } = step;
    const unknown = Object.keys(step).find(
      (key) => key !== 'ref' && key !== 'action' && key !== 'args',
    );
    if (unknown) {
      const given = step[unknown];
      return fail(
        index,
        `${at} has "${unknown}", which a step doesn't take: a step is ${STEP_SHAPE}.${args === undefined ? ` A value goes in "args", like "args": ${quoted(Array.isArray(given) ? given : [given])}.` : ''}`,
      );
    }
    if (typeof ref !== 'string' || !ref.trim()) {
      return fail(
        index,
        `${at} needs a ref: a component's ref from snapshot, or its label.`,
      );
    }
    if (typeof action !== 'string' || !action) {
      return fail(index, `${at}, on "${ref}", needs an action, like "press".`);
    }
    if (args !== undefined && !Array.isArray(args)) {
      return fail(
        index,
        `${at} takes "args" as a list, like "args": ${quoted([args])}, not ${quoted(args)}.`,
      );
    }
    if (
      (/^set[A-Z]/.test(action) || action === 'expect') &&
      (args as unknown[] | undefined)?.[0] === undefined
    ) {
      return fail(
        index,
        `${action} on "${ref}" needs ${action === 'expect' ? 'what to check' : 'its value'}, as "args": [value].`,
      );
    }
  }
  return undefined;
}

/** A component's name in messages: `Region (c4)`. */
const nameIn = (entry: Entry) => `${entry.label ?? entry.kind} (${entry.ref})`;

/** A component's ref with what names it: `c3 Admin (Jane Doe)`. */
const described = (entry: Entry) =>
  [entry.ref, entry.label, entry.row && `(${brief(entry.row)})`]
    .filter(Boolean)
    .join(' ');

/** With where it is, to pick between look-alikes: `c3 Push (in Email)`. */
const placed = (entry: Entry) => {
  const section = entry.sections.at(-1);
  return section ? `${described(entry)} (in ${section})` : described(entry);
};

/** The key a `set<Key>` action sets: `setOpen` → `open`. */
const keyOfSetter = (action: string) =>
  action[3]!.toLowerCase() + action.slice(4);

/**
 * The page's components for an AI agent, as three methods that are also its
 * tools, with the same names, input and output as `agentTools`.
 */
export function createAgent(options: AgentOptions = {}): Agent {
  // The page for `act` and `query`, read once until the code next waits or
  // the agent changes something; `isFresh` reads it again now.
  let scanned: Page | undefined;
  const live = (isFresh = false): Page => {
    if (!scanned || isFresh) {
      scanned = scanPage();
      queueMicrotask(() => (scanned = undefined));
    }
    return scanned;
  };
  const listed = () => live().listed;
  const current = (entry: Entry) => live().all.get(entry.instance);

  /** Runs `run` as the agent, in the instance's batch, and reads the page again after. */
  const asAgent = <T>(instance: Instance, run: () => T): T => {
    try {
      return withChangeSource('agent', () => instance.batch(run));
    } finally {
      scanned = undefined;
    }
  };

  const isOpen = (entry: Entry) => entry.reported.open === true;

  /** The open overlay on top, which covers the rest of the page. */
  const above = () =>
    listed()
      .filter((entry) => isOpen(entry) && !isInert(entry))
      .at(-1);

  /** The action a step's action stands for: one it takes, or the one a synonym covers. */
  const resolve = (
    entry: Entry,
    action: string,
    args: readonly unknown[],
  ): { action: string; args: unknown[] } | undefined => {
    const actions = entry.surface?.actions ?? {};
    if (action in actions) return { action, args: [...args] };
    const covered = SYNONYMS[action]?.find((name) => name in actions);
    if (!covered) return undefined;
    if (action === 'select') return { action: covered, args: [...args] };
    const key = keyOfSetter(covered);
    const value =
      action in OPEN_AFTER ? OPEN_AFTER[action] : entry.reported[key] !== true;
    return { action: covered, args: [value] };
  };

  /** Whether a step's action works on a component. */
  const can = (entry: Entry, action: string) =>
    action === 'press' || resolve(entry, action, []) !== undefined;

  /** A closed tooltip on a listed component says what that component says. */
  const echoesTrigger = (entry: Entry, among: readonly Entry[]) => {
    if (entry.kind !== 'tooltip' || isOpen(entry)) return false;
    const trigger = entry.parts.get('trigger');
    return (
      !!trigger &&
      among.some(
        (other) =>
          other !== entry &&
          other.elements.some(
            (element) => element === trigger || trigger.contains(element),
          ),
      )
    );
  };

  /**
   * A component by its ref, or by its label or row text when that names
   * one, by whole words regardless of case and accents. Labels and rows are
   * page text, so an exact label doesn't beat another component whose label
   * or row holds the same words: the step is refused with both refs.
   */
  const find = (
    ref: string,
    action?: string,
    text?: string,
    where?: (entry: Entry) => boolean,
  ): Entry => {
    const page = live();
    const shown = where ? page.listed.filter(where) : page.listed;
    const byRef = shown.find((entry) => entry.ref === ref);
    if (byRef) return byRef;
    const needle = fold(ref);
    const words = wordsOf(ref);
    const tiers = [
      shown.filter(
        (entry) =>
          (entry.label && fold(entry.label) === needle) ||
          (words.trim() &&
            wordsOf(`${entry.label ?? ''} ${entry.row ?? ''}`).includes(words)),
      ),
      // Then by an item it offers, like the radio group with a Pro option.
      shown.filter((entry) =>
        itemsOf(page, entry).some((item) => fold(item.label) === needle),
      ),
      // Then by its kind, like "dialog", or "dialog" for an alert dialog.
      shown.filter((entry) => {
        const kind = fold(entry.kind);
        return kind === needle || kind.endsWith(`-${needle}`);
      }),
    ];
    for (const matched of tiers) {
      const kept = matched.filter((entry) => !echoesTrigger(entry, matched));
      const near = kept.length ? kept : matched;
      if (near.length === 1) return near[0]!;
      // Of the ones that share a name, the one that takes the action.
      const able = action ? near.filter((entry) => can(entry, action)) : [];
      const meant = able.length ? able : near;
      if (meant.length === 1) return meant[0]!;
      // An open overlay is what the agent means while it's open.
      const exact = meant.filter(
        (entry) => entry.label && fold(entry.label) === needle,
      );
      const open = meant.filter(isOpen);
      if (
        open.length === 1 &&
        (!exact.length || exact.length === meant.length)
      ) {
        return open[0]!;
      }
      // A button and the overlays it opens are one button on the page: a
      // press is on the button, and a press with the text of a button
      // inside an overlay is on that overlay.
      const [own, ...others] = meant.filter((entry) => ownButton(entry));
      if (action === 'press' && own && !others.length) {
        const button = ownButton(own)!;
        const overlays = meant.filter((entry) => entry !== own);
        if (overlays.every((entry) => entry.parts.get('trigger') === button)) {
          if (text === undefined || fold(textOrName(button)) === fold(text)) {
            return own;
          }
          if (overlays.length === 1) return overlays[0]!;
        }
      }
      // A label beats the components beside it on its row.
      const [labelled, ...twins] = exact;
      const row = labelled && !twins.length && labelled.rowElement;
      if (
        row &&
        meant.every((other) => other === labelled || other.rowElement === row)
      ) {
        return labelled;
      }
      // A press with a row's name and a button's text is on that button.
      const pressed =
        action === 'press' && text !== undefined
          ? meant.filter((entry) => {
              const button = ownButton(entry);
              return (
                button && wordsOf(textOrName(button)).includes(wordsOf(text))
              );
            })
          : [];
      if (pressed.length === 1) return pressed[0]!;
      if (near.length > 1) {
        throw new Error(
          `"${ref}" names ${near.length} components: ${near.map(placed).join(', ')}. Use a ref${near.some((entry) => entry.sections.length) ? `, or put its section first, like "${near.map((entry) => entry.sections.at(-1)).find(Boolean)} > ${ref}"` : ''}. A page tells them apart with a word in one label the other lacks, like a verb or the row's name.`,
        );
      }
    }
    // A component inside `data-agent-hidden` is named as off-limits, so the
    // agent stops looking, and nothing more about it.
    const offLimits = [...page.all.values()].some(
      (entry) =>
        entry.isOffLimits &&
        (fold(entry.label ?? '') === needle ||
          (words.trim() &&
            wordsOf(`${entry.label ?? ''} ${entry.row ?? ''}`).includes(
              words,
            ))),
    );
    if (offLimits) {
      throw new Error(
        `"${ref}" isn't available to agents here. Ask the person.`,
      );
    }
    const labels = shown.map((entry) => entry.label).filter(Boolean);
    const over = shown.some(isInert) ? above() : undefined;
    const buttons = over ? buttonsOf(over).map(textOrName) : [];
    const none = `No component "${ref}" on the page. Its labels: ${[...new Set(labels)].slice(0, 30).join(', ') || 'none'}.`;
    const cover = over
      ? ` ${nameIn(over)} is open over the rest of the page${buttons.length ? `, with the buttons ${buttons.join(', ')}` : ''}: finish it or close it before a step on what it covers.`
      : '';
    const missing = wrongGuess(`${none}${cover}`);
    unfound.add(missing);
    throw missing;
  };

  /** Whether `find` names one component now. */
  const names = (ref: string, action?: string) => {
    try {
      find(ref, action);
      return true;
    } catch {
      return false;
    }
  };

  /**
   * The one component whose button a press names when the name is no
   * component's, like "Delete" in the dialog that is open: the innermost.
   */
  const holding = (text: string): string | undefined => {
    if (names(text, 'press')) return undefined;
    const holders = listed().filter(
      (entry) =>
        !isInert(entry) &&
        buttonsOf(entry).some(
          (button) => fold(textOrName(button)) === fold(text),
        ),
    );
    const [inner, ...others] = holders.filter(
      (entry) =>
        !holders.some(
          (other) =>
            other !== entry &&
            entry.elements.some((element) =>
              other.elements.some(
                (part) => element !== part && element.contains(part),
              ),
            ),
        ),
    );
    return others.length ? undefined : inner?.ref;
  };

  /**
   * A closed place a component can be behind: an item of a component that
   * reveals others, as a tab does, that isn't chosen, or a closed one that
   * opens, as a collapsible section does.
   */
  interface Place {
    readonly ref: string;
    readonly item: { readonly value: unknown; readonly label: string };
    /** Choosing it closes the one chosen now, as another tab does. */
    readonly isSwap: boolean;
  }

  const places = (known?: ReadonlySet<string>): Place[] => {
    const page = live();
    return page.listed.flatMap((entry): Place[] => {
      if (
        !entry.surface?.reveals ||
        known?.has(entry.ref) ||
        isDisabled(page, entry)
      ) {
        return [];
      }
      const actions = entry.surface.actions ?? {};
      if (!('setValue' in actions)) {
        return 'setOpen' in actions && entry.reported.open === false
          ? [
              {
                ref: entry.ref,
                item: { value: true, label: entry.label ?? entry.kind },
                isSwap: false,
              },
            ]
          : [];
      }
      const value = entry.reported.value;
      const held = Array.isArray(value) ? value : [value];
      return itemsOf(page, entry)
        .filter((item) => !item.isDisabled && !held.includes(item.value))
        .map((item) => ({
          ref: entry.ref,
          item: { value: item.value, label: item.label },
          isSwap: !Array.isArray(value),
        }));
    });
  };

  // What a look behind closed places found, per step: the labels each
  // place holds, by its path, and the way to each.
  const held = new Map<string, string[]>();
  const routes = new Map<string, Place[]>();
  let isSurveyed = false;
  let isPartial = false;
  // The components behind what's closed, while a query reads them.
  let noted: AgentComponent[] | undefined;

  /**
   * Opens a place once `allow` lets it, and returns how it goes back. A
   * place inside `data-agent-confirm` takes a step of its own instead.
   */
  const enter = async (place: Place) => {
    const holder = listed().find((entry) => entry.ref === place.ref);
    const actions = holder?.surface?.actions;
    if (!holder || !actions) return undefined;
    if (confirmOf(holder.elements)) return undefined;
    const isOpening = !('setValue' in actions);
    const action = isOpening ? 'setOpen' : 'setValue';
    const was = isOpening ? false : holder.reported.value;
    const step: AgentAction = {
      ref: holder.ref,
      component: holder.kind,
      ...(holder.label === undefined ? {} : { label: holder.label }),
      action,
      args: [place.item.value],
    };
    if (!(await allowed(step))) return undefined;
    const now = current(holder);
    if (!now) return undefined;
    const set = (value: unknown) =>
      asAgent(holder.instance, () =>
        actions[action]!.run(holder.instance.api, [value]),
      );
    const key = isOpening ? 'open' : 'value';
    const isShut = () => {
      const fresh = current(holder);
      return !fresh || sameValue(fresh.reported[key], was);
    };
    set(place.item.value);
    await frames();
    await whileHeld(isShut, callerSignal);
    if (isShut()) return undefined;
    return async () => {
      set(isOpening ? false : was);
      await frames();
    };
  };

  /**
   * Every way to what `look` finds through closed places, and the places
   * each brings, depth first, at most `REACH` places in all.
   */
  const behind = async (
    look: () => boolean,
    known?: ReadonlySet<string>,
    left = { tries: REACH },
    trail: string[] = [],
  ): Promise<Place[][]> => {
    const ways: Place[][] = [];
    const before = new Set(listed().map((entry) => entry.ref));
    const closed = places(known);
    for (const isSwap of [false, true]) {
      for (const place of closed.filter((each) => each.isSwap === isSwap)) {
        if (left.tries-- <= 0 || callerSignal?.aborted) {
          isPartial = true;
          break;
        }
        const back = await enter(place);
        if (!back) {
          isPartial = true;
          continue;
        }
        try {
          const path = [...trail, place.item.label];
          const page = live();
          const brought = page.listed.filter(
            (entry) => !before.has(entry.ref) && !isInert(entry),
          );
          isPartial ||= !brought.length;
          held.set(
            path.join(' > '),
            brought.flatMap((entry) => entry.label ?? []),
          );
          routes.set(path.join(' > '), [
            ...(routes.get(trail.join(' > ')) ?? []),
            place,
          ]);
          noted?.push(
            ...brought.map((entry) => ({
              ...describe(page, entry),
              offPage: true,
              section: (entry.sections.length ? entry.sections : path).join(
                ' > ',
              ),
            })),
          );
          if (look()) {
            ways.push([place]);
          } else if (!known) {
            const inner = await behind(look, before, left, path);
            ways.push(...inner.map((way) => [place, ...way]));
          }
        } finally {
          await back();
        }
      }
      if (ways.length) break;
    }
    isSurveyed ||= !known && !ways.length;
    return ways;
  };

  /** The labels behind what's closed, for a step that named nothing. */
  const outline = async () => {
    if (!isSurveyed) {
      // A look nobody answers leaves the outline at what it had read.
      await behind(() => false).catch(() => undefined);
    }
    const lines = [...held]
      .filter(([, labels]) => labels.length)
      .map(
        ([place, labels]) =>
          `${place}: ${labels.slice(0, 8).join(', ')}${labels.length > 8 ? ` and ${labels.length - 8} more` : ''}`,
      );
    return lines.length ? ` Behind what is closed: ${lines.join('. ')}.` : '';
  };

  /**
   * A name with where it is before it, like "Billing > Auto renew": every
   * word of the place is in the labelled regions around the component, or
   * in the label or kind of a component around it.
   */
  const scoped = (ref: string) => {
    const parts = ref.split('>').map((name) => name.trim());
    const name = parts.pop()!;
    const words = wordsOf(parts.join(' ')).trim().split(' ');
    if (!name || !words[0]) return undefined;
    return {
      name,
      place: parts.join(' > '),
      within: (found: Entry) => {
        const around = wordsOf(found.sections.join(' '));
        if (words.every((word) => around.includes(` ${word} `))) return true;
        const kind = fold(parts.join(' '));
        return listed().some(
          (entry) =>
            entry !== found &&
            (fold(entry.kind) === kind ||
              fold(entry.kind).endsWith(`-${kind}`) ||
              words.every((word) =>
                wordsOf(entry.label ?? '').includes(` ${word} `),
              )) &&
            entry.elements.some((element) =>
              found.elements.some(
                (part) => element !== part && element.contains(part),
              ),
            ),
        );
      },
    };
  };

  /**
   * `find`, then by its place when the name has one, then behind closed
   * places, where the one way to the component opens again. A name two
   * places share is refused, not guessed.
   */
  const reveal = async (
    ref: string,
    action?: string,
    text?: string,
  ): Promise<Entry> => {
    const scope = scoped(ref);
    // A name with its place matches a whole label, never words in a row.
    const whole =
      scope && ((found: Entry) => fold(found.label ?? '') === fold(ref));
    try {
      return find(ref, action, text, whole);
    } catch (missing) {
      if (!unfound.has(missing as Error)) throw missing;
      const name = scope?.name ?? ref;
      if (scope) {
        try {
          return find(name, action, text, scope.within);
        } catch (outside) {
          if (!unfound.has(outside as Error)) throw outside;
        }
      }
      const fresh = (found: Entry) =>
        !isInert(found) && (scope?.within(found) ?? true);
      const [way, ...others] = await behind(() => {
        try {
          find(name, action, text, fresh);
          return true;
        } catch {
          return false;
        }
      });
      const namedWay = (each: Place[]) =>
        each.map((place) => place.item.label).join(' > ');
      if (others.length) {
        throw new Error(
          `"${name}" is in ${others.length + 1} closed sections: ${[way!, ...others].map(namedWay).join(', ')}. Put the one you mean first, like "${way!.at(-1)!.item.label} > ${name}".`,
          { cause: missing },
        );
      }
      if (!way) {
        if (scope) {
          throw wrongGuess(
            `No "${name}" in a section or tab named like "${scope.place}".`,
            missing,
          );
        }
        throw missing;
      }
      for (const place of way) await enter(place);
      return find(name, action, text, fresh);
    }
  };

  /** Components with one name each say where they are; a row's text is brief after its first. */
  const apart = (components: AgentComponent[]): AgentComponent[] => {
    const nameOfComponent = (component: AgentComponent) =>
      `${component.component}|${component.label}|${component.row}`;
    const all = components.map(nameOfComponent);
    const byRef = new Map(listed().map((entry) => [entry.ref, entry]));
    const offSections = new Map(
      leftPage().map(({ component, sections }) => [component.ref, sections]),
    );
    return components.map((component, at) => {
      const entry = byRef.get(component.ref);
      const previous = byRef.get(components[at - 1]?.ref ?? '');
      const row =
        component.row &&
        entry?.rowElement &&
        entry.rowElement === previous?.rowElement
          ? brief(component.row)
          : component.row;
      const once = row === component.row ? component : { ...component, row };
      const name = nameOfComponent(component);
      const sections = entry?.sections ?? offSections.get(component.ref);
      if (once.section !== undefined || !sections?.length) return once;
      return component.offPage || all.indexOf(name) !== all.lastIndexOf(name)
        ? { ...once, section: sections.join(' > ') }
        : once;
    });
  };

  /** Every component's state now, listed or not, like a closed dialog's. */
  const capture = () => {
    const page = live();
    const shown = new Set(page.listed.map((entry) => entry.ref));
    const states = new Map<string, Readonly<Record<string, unknown>>>();
    const namesByRef = new Map<
      string,
      { component: string; label?: string; row?: string }
    >();
    for (const entry of page.all.values()) {
      states.set(entry.ref, entry.reported);
      namesByRef.set(entry.ref, {
        component: entry.kind,
        ...(entry.label === undefined ? {} : { label: entry.label }),
        ...(entry.row === undefined ? {} : { row: entry.row }),
      });
    }
    return { shown, states, names: namesByRef };
  };
  type Capture = ReturnType<typeof capture>;

  /** Refs that left, with their labels while they're few. */
  const named = (before: Capture, refs: string[]) =>
    refs.length > 10
      ? [...refs.slice(0, 10), `and ${refs.length - 10} more`]
      : refs.map((ref) => {
          const name = before.names.get(ref);
          const label = [name?.label, name?.row && brief(name.row)]
            .filter(Boolean)
            .join(', ');
          return label ? `${ref} ${label}` : ref;
        });

  /**
   * Each field's value, so an agent checks its work without calling
   * `snapshot`: the fields the steps acted on or changed first, `LIMIT` in
   * all, then how many more there were.
   */
  const values = (before: Capture, touched: Set<string>) => {
    const fields: {
      ref: string;
      label: string;
      section?: string;
      value: unknown;
      isFirst: boolean;
    }[] = [];
    for (const entry of listed()) {
      const key = fieldKey(stateKeys(entry));
      if (!key || isOpen(entry)) continue;
      const was = before.states.get(entry.ref);
      fields.push({
        ref: entry.ref,
        label: entry.label ?? entry.kind,
        ...(entry.sections.length ? { section: entry.sections.at(-1)! } : {}),
        value: redact(entry, entry.reported[key] ?? null),
        isFirst:
          touched.has(entry.ref) ||
          !was ||
          differs(was[key], entry.reported[key]),
      });
    }
    for (const { component, sections } of leftPage()) {
      const key = fieldKey(Object.keys(component));
      if (!key) continue;
      fields.push({
        ref: component.ref,
        label: component.label ?? component.component,
        ...(sections.length ? { section: sections.at(-1)! } : {}),
        value: component[key],
        isFirst: touched.has(component.ref),
      });
    }
    const kept = new Set(fields.filter((field) => field.isFirst));
    for (const field of fields) if (kept.size < LIMIT) kept.add(field);
    const out: Record<string, unknown> = {};
    for (const field of fields) {
      if (!kept.has(field)) continue;
      const isAlike = fields.some(
        (other) => other !== field && other.label === field.label,
      );
      const name =
        isAlike && field.section
          ? `${field.section} > ${field.label}`
          : field.label;
      out[`${field.ref} ${name}`] = field.value;
    }
    if (fields.length > kept.size) out.more = fields.length - kept.size;
    return out;
  };

  /** What changed since `before`: values, what came onto the page and what left it. */
  const since = (before: Capture, skip?: string, listAppeared = true) => {
    const changes: AgentChange[] = [];
    const after = listed();
    for (const entry of after) {
      const was = before.states.get(entry.ref);
      if (!was) continue;
      for (const key of stateKeys(entry)) {
        if (differs(was[key], entry.reported[key])) {
          changes.push({
            component: entry.kind,
            ...(entry.label === undefined ? {} : { label: entry.label }),
            key,
            value: redact(entry, entry.reported[key], key),
          });
        }
      }
      const name = before.names.get(entry.ref);
      if (name && entry.row !== name.row) {
        changes.push({
          component: entry.kind,
          ...(entry.label === undefined ? {} : { label: entry.label }),
          key: 'row',
          value: entry.row,
        });
      }
    }
    const shownAfter = new Set(after.map((entry) => entry.ref));
    for (const ref of before.shown) {
      if (shownAfter.has(ref)) continue;
      const name = before.names.get(ref);
      // An overlay that closed and left the page, like a confirm dialog.
      if (before.states.get(ref)?.open === true && name) {
        changes.push({ ...name, key: 'open', value: false });
      }
    }
    const page = live();
    return {
      after,
      changes,
      appeared: listAppeared
        ? apart(
            after
              .filter(
                (entry) =>
                  entry.ref !== skip &&
                  !before.shown.has(entry.ref) &&
                  // What a modal covers can't be reached until it closes.
                  !isInert(entry),
              )
              .map((entry) => describe(page, entry)),
          )
        : [],
      gone: named(
        before,
        [...before.shown].filter((ref) => !shownAfter.has(ref)),
      ),
    };
  };

  // `registerTools`' own `allow`, and the signal of the running call.
  let callerAllow: Allow | undefined;
  let callerSignal: AbortSignal | undefined;
  // History's guard: false once a newer change took the key it puts back.
  let callerGuard: (() => boolean) | undefined;
  // The check that last refused a step, so a refusal by `registerTools`'
  // own isn't reported as the person's.
  let refusedBy: Allow | undefined;

  /**
   * The answer of `allow` and then `registerTools`' own, or a failed step
   * when they take longer than `timeout`: calls run one at a time, and a
   * confirm nobody answers would hold every later one.
   */
  const allowed = async (step: AgentAction): Promise<boolean> => {
    const checks = [options.allow, callerAllow].filter(
      (check): check is Allow => !!check,
    );
    if (!checks.length) return true;
    const controller = new AbortController();
    const wait = options.timeout ?? 300_000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'late'>((resolveLate) => {
      timer = setTimeout(() => resolveLate('late'), wait);
    });
    const cancelled = new Promise<'cancelled'>((resolveCancelled) => {
      if (callerSignal?.aborted) resolveCancelled('cancelled');
      callerSignal?.addEventListener(
        'abort',
        () => resolveCancelled('cancelled'),
        { once: true },
      );
    });
    const answer = async () => {
      for (const check of checks) {
        if (controller.signal.aborted) return false;
        if (!(await check(step, { signal: controller.signal }))) {
          refusedBy = check;
          return false;
        }
      }
      return true;
    };
    try {
      const outcome = await Promise.race([answer(), late, cancelled]);
      if (typeof outcome === 'boolean') return outcome;
      controller.abort();
      if (outcome === 'cancelled') {
        throw new Error(`${step.action} on ${step.ref} was cancelled.`);
      }
      const silent = new Error(
        `No answer to ${step.action} on ${step.ref} in ${wait < 1000 ? `${wait} ms` : `${Math.round(wait / 1000)} seconds`}, so it didn't run. The page asks before an agent's step and nobody answered: tell the person what you could and couldn't do before trying again.`,
      );
      unanswered.add(silent);
      throw silent;
    } finally {
      clearTimeout(timer);
    }
  };

  /**
   * The click for a press: the button by its text, or the component
   * itself. A closed overlay opens first, since its buttons aren't on the
   * page yet, once `beforeOpen` lets it.
   */
  const pressing = async (
    entry: Entry,
    text: string | undefined,
    beforeOpen: () => Promise<unknown>,
  ) => {
    const setOpen = entry.surface?.actions?.setOpen;
    const now = () => current(entry) ?? entry;
    const match = () => {
      const fresh = now();
      const buttons = buttonsOf(fresh);
      if (text === undefined) {
        return {
          buttons,
          button:
            ownButton(fresh) ??
            (setOpen ? fresh.parts.get('trigger') : undefined),
        };
      }
      // Exact text first, then whole words, like "Delete" for "Delete
      // project", then a button whose words the text holds in order from
      // its first, like "Mark paid" for "Mark as paid". Two that match the
      // same way are refused, not guessed.
      const own = ownButton(fresh);
      const all = own && !buttons.includes(own) ? [own, ...buttons] : buttons;
      const needle = fold(text);
      const words = wordsOf(text);
      const asked = words.trim().split(' ');
      const exact = all.filter((button) => fold(textOrName(button)) === needle);
      const near = all.filter(
        (button) => words.trim() && wordsOf(textOrName(button)).includes(words),
      );
      const loose = all.filter((button) => {
        const [first, ...rest] = wordsOf(textOrName(button)).trim().split(' ');
        let at = 0;
        return (
          rest.length > 0 &&
          first === asked[0] &&
          rest.every((word) => (at = asked.indexOf(word, at + 1)) > 0)
        );
      });
      const matches = exact.length ? exact : near.length ? near : loose;
      if (matches.length > 1) {
        throw new Error(
          `"${text}" names ${matches.length} buttons in ${entry.ref}. Use the whole text of one.`,
        );
      }
      return { buttons: all, button: matches[0] };
    };
    let found = match();
    let isOpened = false;
    const close = async () => {
      if (!setOpen) return;
      asAgent(entry.instance, () => setOpen.run(entry.instance.api, [false]));
      await frames();
    };
    if (
      !found.button &&
      text !== undefined &&
      setOpen &&
      !isOpen(entry) &&
      !isDisabled(live(), entry)
    ) {
      await beforeOpen();
      isOpened = true;
      asAgent(entry.instance, () => setOpen.run(entry.instance.api, [true]));
      try {
        for (let tries = 0; tries < 60 && !(found = match()).button; tries++) {
          await frames();
        }
      } finally {
        if (!found.button) await close();
      }
    }
    const { buttons, button } = found;
    if (!button) {
      throw wrongGuess(
        `No button "${text}" in ${entry.ref}. Buttons: ${buttons.map(textOrName).join(', ') || 'none'}.`,
      );
    }
    const refuseDisabled = async () => {
      if (
        !button.matches(':disabled') &&
        button.getAttribute('aria-disabled') !== 'true'
      ) {
        return;
      }
      if (isOpened) await close();
      throw new Error(
        `"${textOrName(button)}" in ${entry.ref} is disabled now.`,
      );
    };
    await refuseDisabled();
    return {
      click: () => (button as HTMLElement).click(),
      button,
      pressed: `Pressed "${textOrName(button)}"`,
      isOpened,
      close,
      refuseDisabled,
    };
  };

  /** A list's item by its value or label; throws for two with one label. */
  const itemNamed = (
    entry: Entry,
    items: readonly AgentItem[],
    value: unknown,
  ): AgentItem | undefined => {
    if (typeof value !== 'string') {
      return items.find((item) => item.value === String(value));
    }
    const keyed = items.find((item) => item.value === value);
    if (keyed) return keyed;
    const found = items.filter((item) => fold(item.label) === fold(value));
    if (found.length > 1) {
      throw new Error(
        `"${value}" names ${found.length} items in ${nameIn(entry)}: ${found.map((item) => item.value).join(', ')}. Use a value.`,
      );
    }
    return found[0];
  };

  /**
   * Whether a press names items of a component that has a `press` of its
   * own, such as a toast by its title. Any other text is a button's.
   */
  const pressesItems = (entry: Entry, args: readonly unknown[]): boolean => {
    if (!entry.surface?.actions?.press) return false;
    const items = itemsOf(live(), entry);
    const named = Array.isArray(args[0]) ? args[0] : args.slice(0, 1);
    return (
      named.length > 0 &&
      named.every((value) => itemNamed(entry, items, value) !== undefined)
    );
  };

  /**
   * A step's arguments, checked against the kinds the action declares and
   * converted: a number from text, an item's key from its label, a list
   * from one item where the component holds a list.
   */
  const convert = (
    entry: Entry,
    action: string,
    args: unknown[],
  ): { args: unknown[]; keys: string[] } => {
    const kinds = entry.surface?.actions?.[action]?.args ?? [];
    const name = nameIn(entry);
    const keys: string[] = [];
    const out = [...args];
    const items = () => itemsOf(live(), entry);
    const refuse = (value: unknown, expected?: string) => {
      const given = JSON.stringify(value) ?? 'nothing';
      return new Error(
        `${action} on ${name} takes ${expected ? `${expected}, not` : 'no'} ${given}.`,
      );
    };
    const toKey = (value: unknown): string => {
      const list = items();
      const item = itemNamed(entry, list, value);
      if (!item) {
        if (entry.surface?.isClosed || typeof value !== 'string') {
          throw wrongGuess(
            `No item ${typeof value === 'string' ? `"${value}"` : JSON.stringify(value)} in ${name}. ${
              entry.isSecret
                ? 'Its items are private.'
                : `Its items: ${
                    list
                      .slice(0, 20)
                      .map((each) => each.label)
                      .join(', ') || 'none'
                  }${list.length > 20 ? ', …' : ''}.`
            }`,
          );
        }
        return value;
      }
      if (item.isDisabled) {
        throw new Error(
          `${entry.isSecret ? 'That item' : `"${item.label}"`} in ${name} is disabled now.`,
        );
      }
      keys.push(item.value);
      return item.value;
    };
    kinds.forEach((kind, at) => {
      const value = out[at];
      switch (kind) {
        case 'boolean':
          if (typeof value !== 'boolean') throw refuse(value, 'true or false');
          return;
        case 'number': {
          // A range slider's value is a list: one number for each thumb.
          const held = entry.reported.value;
          const count = Array.isArray(held) ? held.length : 0;
          const expected =
            count === 1
              ? 'a list of one number'
              : count
                ? `a list of ${count} numbers, one for each thumb`
                : 'a number';
          if (count && (!Array.isArray(value) || value.length !== count)) {
            throw refuse(value, expected);
          }
          // A number a field can hold empty, like a number field's, takes
          // `null`, as its `clear` does; history puts one back this way.
          if (!count && value === null && entry.surface?.actions?.clear) {
            return;
          }
          const toNumber = (raw: unknown): number => {
            const number =
              typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
            if (typeof number !== 'number' || !Number.isFinite(number)) {
              throw refuse(value, expected);
            }
            const { min, max } = entry.reported;
            const isLow = typeof min === 'number' && Number.isFinite(min);
            const isHigh = typeof max === 'number' && Number.isFinite(max);
            if (
              (isLow && number < (min as number)) ||
              (isHigh && number > (max as number))
            ) {
              throw new Error(
                `${action} on ${name} takes ${count ? 'numbers' : 'a number'} ${isLow && isHigh ? `from ${min} to ${max}` : isLow ? `of ${min} or more` : `of ${max} or less`}, not ${number}.`,
              );
            }
            return number;
          };
          // In any order: the thumbs keep theirs, so the goal is the list
          // the slider keeps, and the checks after compare with it.
          out[at] = count
            ? (value as readonly unknown[]).map(toNumber).sort((a, b) => a - b)
            : toNumber(value);
          return;
        }
        case 'text': {
          if (typeof value !== 'string') {
            throw new Error(
              `${action} on ${name} takes text, not ${JSON.stringify(value) ?? 'nothing'}.`,
            );
          }
          const input = entry.parts.get('input') as
            HTMLInputElement | undefined;
          const most = input?.maxLength ?? -1;
          if (most >= 0 && value.length > most) {
            throw new Error(
              `${action} on ${name} takes at most ${most} characters, not ${value.length}.`,
            );
          }
          return;
        }
        case 'item':
        case 'items': {
          const isList =
            kind === 'items' || Array.isArray(entry.reported.value);
          if (!isList) {
            if (Array.isArray(value)) {
              throw wrongGuess(
                `${action} on ${name} takes one item, not a list.`,
              );
            }
            out[at] = value === null ? null : toKey(value);
            return;
          }
          const list = Array.isArray(value) ? value : [value];
          out[at] = list.map(toKey);
          return;
        }
      }
    });
    return { args: out, keys };
  };

  /** Runs one step as the agent, once `allow` lets it, and waits for the page to render it. */
  const perform = async (
    stepRef: string,
    stepAction: string,
    stepArgs: unknown[],
  ): Promise<{ ref: string; result: unknown }> => {
    let ref = stepRef;
    let action = stepAction;
    let args = stepArgs;
    const holder =
      action === 'press' && !args.length ? holding(ref) : undefined;
    if (holder) {
      args = [ref];
      ref = holder;
    }
    const entry = await reveal(
      ref,
      action,
      action === 'press' && typeof args[0] === 'string' ? args[0] : undefined,
    );
    const page = live();
    // A check changes nothing: the value, its item's label or the row text
    // is what the step says, or the steps after it don't run.
    if (action === 'expect') {
      const key = fieldKey(stateKeys(entry));
      const held = key ? (entry.reported[key] ?? null) : undefined;
      if (redact(entry, held) !== held) {
        throw new Error(
          `${nameIn(entry)} is private, so expect can't check it.`,
        );
      }
      const shown = itemsOf(page, entry).find(
        (item) => item.value === held,
      )?.label;
      const words = typeof args[0] === 'string' ? wordsOf(args[0]) : '';
      const isOnRow =
        !!words.trim() &&
        wordsOf(`${entry.label ?? ''} ${entry.row ?? ''}`).includes(words);
      const fits =
        !!key &&
        (sameValue(held, args[0]) ||
          (shown !== undefined && sameValue(shown, args[0])));
      if (!fits && !isOnRow) {
        const now = words && entry.row ? entry.row : key ? held : entry.row;
        throw new Error(
          `${nameIn(entry)} is ${JSON.stringify(now ?? null)}, not ${JSON.stringify(args[0])}.`,
        );
      }
      return { ref: entry.ref, result: null };
    }
    // What an open modal covers is out of a person's reach.
    if (isInert(entry)) {
      const over = above();
      throw new Error(
        `${nameIn(entry)} is behind ${over ? `${nameIn(over)}, which is open` : 'what is open'}. Finish that or close it first.`,
      );
    }
    const { actions } = describe(page, entry);
    const isDisabledNow = isDisabled(page, entry);
    // A click is a press, and so is a value that names a button on a
    // component that only has buttons.
    if (
      action === 'click' ||
      (action === 'setValue' &&
        typeof args[0] === 'string' &&
        actions.includes('press') &&
        !can(entry, action))
    ) {
      action = 'press';
    }
    // A step is asked about before anything it does, and again when
    // finding its target changed what `allow` would see.
    const asked = new Set<string>();
    const ask = async (
      askArgs: unknown[],
      targets: readonly Element[],
      what: string,
    ) => {
      const confirm = confirmOf(targets);
      const key = JSON.stringify([askArgs, confirm]);
      if (asked.has(key)) return false;
      const step: AgentAction = {
        ref: entry.ref,
        component: entry.kind,
        ...(entry.label === undefined ? {} : { label: entry.label }),
        action,
        args: askArgs,
        ...(confirm ? { confirm } : {}),
      };
      if (confirm && !options.allow && !callerAllow) {
        throw new Error(
          `Needs a person: "${confirm}". Ask them to ${what} themselves.`,
        );
      }
      if (!(await allowed(step))) {
        throw new Error(
          confirm && refusedBy === options.allow
            ? `The person said no to "${confirm}".`
            : `The app refused ${action} on ${entry.ref}.`,
        );
      }
      asked.add(key);
      return true;
    };
    let press: Awaited<ReturnType<typeof pressing>> | undefined;
    let run: () => unknown;
    let keys: string[] = [];
    let goal: { key: string; value: unknown } | undefined;
    if (action === 'press' && !pressesItems(entry, args)) {
      if (!actions.includes('press')) {
        throw new Error(`${entry.kind} ${entry.ref} has nothing to press now.`);
      }
      const text = args[0] as string | undefined;
      press = await pressing(entry, text, () =>
        ask(args, entry.elements, `press "${text}"`),
      );
      run = press.click;
    } else {
      const resolved = resolve(entry, action, args);
      if (!resolved || isDisabledNow) {
        throw new Error(
          `${entry.kind} ${entry.ref} takes no ${action} now. It takes: ${actions.join(', ') || 'nothing'}.${actions.includes('press') ? pressable(entry) : ''}`,
        );
      }
      action = resolved.action;
      const converted = convert(entry, action, resolved.args);
      args = converted.args;
      keys = converted.keys;
      const spec = entry.surface!.actions![action]!;
      // A set whose value stays as it was, and isn't what the step asked
      // for, didn't take; a clear is a set to nothing.
      if (/^set[A-Z]/.test(action)) {
        goal = { key: keyOfSetter(action), value: args[0] };
      } else if (action === 'clear') {
        goal = { key: fieldKey(stateKeys(entry)) ?? 'value', value: null };
      }
      const api = entry.instance.api;
      run = () => spec.run(api, args);
    }
    // Replacing or clearing a value also asks about the items it takes out,
    // so dropping a marked selection needs a person as adding it does.
    const targets = () => {
      if (press) return [press.button, ...entry.elements];
      const held = entry.reported.value;
      const out =
        action === 'setValue' || action === 'clear'
          ? [...(Array.isArray(held) ? held : [held])]
              .filter((value) => value != null)
              .map(String)
          : [];
      return [
        ...entry.elements,
        ...itemElements(live(), entry, [...keys, ...out]),
      ];
    };
    const askToRun = () =>
      press
        ? ask(args, [press.button], `press "${textOrName(press.button)}"`)
        : ask(args, targets(), 'make this change');
    try {
      // What `allow` saw can change while it decides, which asks again.
      let isAsking = await askToRun();
      for (let times = 1; isAsking; times++) {
        if (times === 3) {
          throw new Error(
            `${entry.ref} kept changing while it was being approved.`,
          );
        }
        isAsking = await askToRun();
      }
      if (isOffLimits(targets())) {
        throw new Error(`${entry.ref} isn't available to agents now.`);
      }
      const now = current(entry);
      if (!press && (!now || isDisabled(live(), now))) {
        throw new Error(`${entry.kind} ${entry.ref} is disabled now.`);
      }
    } catch (refused) {
      // An overlay the press opened to find its button closes again.
      if (press?.isOpened) await press.close();
      throw refused;
    }
    // The button can turn disabled while the person decides.
    await press?.refuseDisabled();
    if (callerGuard && !callerGuard()) {
      throw new Error(`Putting back ${entry.ref} gave way to a newer change.`);
    }
    const isSecret =
      entry.isSecret || (!!press && isMarkedSecret([press.button]));
    const before = (current(entry) ?? entry).reported;
    const was = goal ? before[goal.key] : undefined;
    // A put-back (undo, a staged change) restores the exact value, so
    // `"Acme"` isn't already `"acme"`; an agent's own set matches loosely.
    const isExact = callerGuard !== undefined;
    const isAt = (value: unknown) =>
      isExact ? !differs(value, goal!.value) : sameValue(value, goal!.value);
    /** The answer to a set of what is there already. */
    const already = () => {
      const { key } = goal!;
      const held =
        key === 'open'
          ? was
            ? 'open'
            : 'closed'
          : `${key === 'value' || key === 'checked' ? '' : `${key} `}${JSON.stringify(redact(entry, was, key) ?? null)}`;
      return {
        ref: entry.ref,
        result: `${nameIn(entry)} is already ${held}, so nothing changed.`,
      };
    };
    // A set already at its goal, like a clear of an empty field, did as asked.
    if (goal && goal.key in before && isAt(was) && !isSecret) return already();
    let result: unknown;
    try {
      result = asAgent(entry.instance, run);
    } catch (error) {
      if (!isSecret) throw error;
      throw new Error(`${action} on ${nameIn(entry)} failed: [redacted]`, {
        cause: error,
      });
    }
    await frames();
    if (press) {
      await frames();
      const after = current(entry);
      const isClosed = after?.reported.open === false;
      const pressed = press.isOpened
        ? `${press.pressed}, after opening ${entry.ref}`
        : press.pressed;
      return {
        ref: entry.ref,
        result: `${pressed}${isClosed && entry.reported.open !== undefined ? `. ${entry.ref} is closed now.` : '.'}`,
      };
    }
    const reported = () => (current(entry) ?? entry).reported;
    // Dates sent in another order (#509) or a time sent with its seconds
    // (#514), which the component says it holds, are there already. Where
    // the difference counts, as in a list of tags, the value would have
    // changed, or the component would have answered false.
    if (
      goal &&
      !isSecret &&
      result === true &&
      !differs(was, reported()[goal.key]) &&
      sameDates(was, goal.value)
    ) {
      return already();
    }
    // A parent can take a controlled value after work of its own, so one
    // that stays gets about a second before it didn't take.
    const stays = () => {
      if (!goal || isSecret || !current(entry)) return false;
      const now = reported()[goal.key];
      return (
        goal.key in reported() &&
        isPlain(goal.value) &&
        !differs(was, now) &&
        !isAt(now)
      );
    };
    if ((await whileHeld(stays, callerSignal)) && !stays()) await frames();
    if (stays()) {
      const held = reported()[goal!.key];
      throw new Error(
        `${action} on ${nameIn(entry)} didn't take${isPlain(held) ? `: it is still ${JSON.stringify(redact(entry, held) ?? null)}` : ''}.`,
      );
    }
    // A number the component moved, like one snapped to its step, isn't
    // the one asked for; nor is a list of them, like a range slider's.
    const isNumbers = (value: unknown): value is readonly number[] | number =>
      typeof value === 'number' ||
      (Array.isArray(value) &&
        value.length > 0 &&
        value.every((each) => typeof each === 'number'));
    const isMoved = (now: number, asked: number) =>
      Math.abs(now - asked) > 1e-9 * Math.max(1, Math.abs(asked));
    if (goal && !isSecret && isNumbers(goal.value)) {
      const now = reported()[goal.key];
      const asked = goal.value;
      if (
        isNumbers(now) &&
        (typeof asked === 'number'
          ? typeof now === 'number' && isMoved(now, asked)
          : Array.isArray(now) &&
            now.length === asked.length &&
            now.some((each, at) => isMoved(each, asked[at]!)))
      ) {
        const { step, min } = reported();
        // A list on its steps that moved was moved by the gap its thumbs
        // keep, which the snapshot doesn't hold.
        const isOffStep =
          typeof step === 'number' &&
          step > 0 &&
          [asked].flat().some((value) => {
            const along = (value - (typeof min === 'number' ? min : 0)) / step;
            return Math.abs(along - Math.round(along)) > 1e-9;
          });
        const why =
          typeof asked !== 'number' && !isOffStep
            ? ': its thumbs stay at least a set distance apart'
            : typeof step === 'number'
              ? `: it moves in steps of ${step}`
              : '';
        throw new Error(
          `${action} on ${nameIn(entry)} took ${JSON.stringify(now)}, not ${JSON.stringify(goal.value)}${why}. It is ${JSON.stringify(now)} now.`,
        );
      }
    }
    // Any other action that answers false, like an increment at the max,
    // moved nothing.
    if (!goal && result === false && !isSecret) {
      const key = stateKeys(entry).find((name) => name !== 'open');
      throw new Error(
        `${action} on ${nameIn(entry)} changed nothing${key ? `: it is still ${JSON.stringify(redact(entry, before[key], key) ?? null)}` : ''}.`,
      );
    }
    return { ref: entry.ref, result: null };
  };

  /** The buttons a press can name, when they're on the page. */
  const pressable = (entry: Entry) => {
    const texts = buttonsOf(entry).map(textOrName).filter(Boolean);
    if (texts.length)
      return ` press takes a button's text: ${texts.join(', ')}.`;
    return entry.surface?.actions?.setOpen
      ? ' press takes the text of a button inside it, and opens it first to find the button.'
      : '';
  };

  const act = async (input: unknown): Promise<ActResult> => {
    const invalid = malformed(input);
    const steps = invalid ? [] : (input as { steps: AgentStep[] }).steps;
    scanned = undefined;
    const before = capture();
    const log: ActStep[] = [];
    const touched = new Set<string>();
    let error: { step: number; message: string } | undefined = invalid;
    for (const [index, step] of steps.entries()) {
      if (callerSignal?.aborted) {
        error = {
          step: index,
          message: `${step.action} on ${step.ref} was cancelled.`,
        };
        break;
      }
      // What an earlier step's look found is stale once the page moved on.
      held.clear();
      routes.clear();
      isSurveyed = false;
      isPartial = false;
      try {
        const prior = capture();
        const { ref, result } = await perform(
          step.ref,
          step.action,
          step.args ?? [],
        );
        touched.add(ref);
        const { changes, gone } = since(prior, ref, false);
        log.push({
          step: index,
          ref,
          ...(result !== null && result !== true ? { result } : {}),
          ...(changes.length ? { changes } : {}),
          ...(gone.length ? { gone } : {}),
        });
      } catch (thrown) {
        const rest = steps.length - index - 1;
        const closed = guessed.has(thrown as Error) ? await outline() : '';
        error = {
          step: index,
          message: `${messageOf(thrown)}${closed}${index ? ' The steps before this one stay done.' : ''}${rest && !callerSignal?.aborted && !unanswered.has(thrown as Error) ? ` Send it again with the ${rest === 1 ? 'step' : `${rest} steps`} after it, ${rest + 1} steps in one call.` : ''}`,
        };
        break;
      }
    }
    const { after, appeared } = since(before);
    const page = live();
    // The components the steps acted on that are still open, with what they show now.
    const open = after
      .filter((entry) => touched.has(entry.ref) && isOpen(entry))
      .map((entry) => describe(page, entry));
    return {
      ok: !error,
      ...(error ? { error } : {}),
      steps: log,
      ...(open.length ? { open } : {}),
      appeared,
      values: values(before, touched),
    };
  };

  /** What `act` returns for a call cancelled before its turn. */
  const cancelledAct = (input: unknown): ActResult => {
    const invalid = malformed(input);
    const [step] = invalid ? [] : (input as { steps: AgentStep[] }).steps;
    return {
      ok: false,
      error: invalid ?? {
        step: 0,
        message: `${step!.action} on ${step!.ref} was cancelled.`,
      },
      steps: [],
      appeared: [],
      values: {},
    };
  };

  /** Components that match, then how many more there were. */
  const capped = (found: AgentComponent[]) =>
    found.length > LIMIT
      ? [...found.slice(0, LIMIT), moreOf(found.length - LIMIT)]
      : found;

  /** A list's items that match text, by label or value. */
  const matching = (items: readonly AgentItem[], text?: string) => {
    const needle = text && fold(text);
    return needle
      ? items.filter(
          (item) =>
            fold(item.label).includes(needle) ||
            fold(item.value).includes(needle),
        )
      : items;
  };

  /** A component with only its items that match, 50 at most after `from`. */
  const withItems = (
    component: AgentComponent,
    items: readonly AgentItem[],
    from = 0,
  ): AgentComponent => {
    const { more: _more, ...rest } = component;
    const left = items.length - from - 50;
    return {
      ...rest,
      items: items
        .slice(from, from + 50)
        .map(({ value, label }) => ({ value, label })),
      ...(left > 0 ? { more: left } : {}),
    };
  };

  const query = async ({
    text,
    within,
    kind,
    closed,
    from,
  }: AgentQuery): Promise<AgentComponent[] | { error: string }> => {
    if (!text && !within && !kind && !closed) {
      return {
        error:
          'query takes text, within, kind or closed. snapshot lists what is on the page.',
      };
    }
    if (
      from !== undefined &&
      (!within || !Number.isInteger(from) || from < 0)
    ) {
      return {
        error:
          'from goes with within and counts the items to skip, like { "within": "Country", "from": 50 }.',
      };
    }
    scanned = undefined;
    const page = live();
    // One list's items, from its data, even while it's closed.
    if (within) {
      try {
        const entry = find(within);
        // A private list's labels stay out, matched or shown.
        const items = itemsOf(page, entry).map((item) =>
          entry.isSecret ? { ...item, label: '[redacted]' } : item,
        );
        return [withItems(describe(page, entry), matching(items, text), from)];
      } catch (missing) {
        return { error: messageOf(missing) };
      }
    }
    const words = text ? wordsOf(text) : undefined;
    const isNamed = (component: AgentComponent) =>
      !words ||
      (!!words.trim() &&
        wordsOf(`${component.label ?? ''} ${component.row ?? ''}`).includes(
          words,
        ));
    const isOfKind = (component: AgentComponent) =>
      !kind ||
      component.component === kind ||
      component.component.endsWith(`-${kind}`);
    // What closed places hold, read by opening each and going back.
    const behindClosed: AgentComponent[] = [];
    if (closed) {
      noted = behindClosed;
      held.clear();
      routes.clear();
      try {
        await behind(() => false);
      } catch (stopped) {
        return { error: `${messageOf(stopped)} What is closed wasn't read.` };
      } finally {
        noted = undefined;
      }
    }
    const found: AgentComponent[] = [];
    for (const entry of live().listed) {
      const component = describe(page, entry);
      if (
        kind &&
        component.component !== kind &&
        !component.component.endsWith(`-${kind}`)
      ) {
        continue;
      }
      if (
        !words ||
        (!!words.trim() &&
          wordsOf(`${component.label ?? ''} ${component.row ?? ''}`).includes(
            words,
          ))
      ) {
        found.push(component);
      } else if (text && !entry.isSecret) {
        // A list whose items match, from its data, without opening it.
        const items = matching(itemsOf(page, entry), text);
        if (items.length) found.push(withItems(component, items));
      }
    }
    const read = new Set(behindClosed.map((component) => component.ref));
    for (const component of [
      ...behindClosed,
      ...leftPage()
        .map((off) => off.component)
        .filter((component) => !read.has(component.ref)),
    ]) {
      if (isOfKind(component) && isNamed(component)) found.push(component);
    }
    return capped(apart(found));
  };

  // One `act` or `query` at a time, in call order: while a step waits on
  // `allow`, another call can't run, so an agent can't press its own confirm.
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const next = queue.then(run);
    queue = next.catch(() => undefined);
    return next;
  };

  /** A call cancelled while it waits for its turn settles at once and never runs. */
  const askingToo = <T>(
    allow: Allow | undefined,
    signal: AbortSignal | undefined,
    run: () => Promise<T>,
    cancelled?: () => T,
    guard?: () => boolean,
  ) =>
    new Promise<T>((resolveCall, rejectCall) => {
      const stop = () => {
        try {
          resolveCall(cancelled!());
        } catch (error) {
          rejectCall(error);
        }
      };
      if (cancelled && signal?.aborted) {
        stop();
        return;
      }
      if (cancelled) signal?.addEventListener('abort', stop, { once: true });
      void inTurn(async () => {
        signal?.removeEventListener('abort', stop);
        if (cancelled && signal?.aborted) return;
        callerAllow = allow;
        callerSignal = signal;
        callerGuard = guard;
        try {
          resolveCall(await run());
        } catch (error) {
          rejectCall(error);
        } finally {
          callerAllow = undefined;
          callerSignal = undefined;
          callerGuard = undefined;
        }
      });
    });

  const agent: Agent = {
    snapshot() {
      scanned = undefined;
      const page = live();
      const shown = page.listed
        .filter((entry) => !echoesTrigger(entry, page.listed))
        .map((entry) => describe(page, entry));
      const all = apart([
        ...shown,
        ...leftPage().map(({ component }) => component),
      ]);
      const closed = places().map((place) => place.item.label);
      const last = closed.length ? [closedOf(closed)] : [];
      if (all.length <= LIMIT) return [...all, ...last];
      // Open overlays stay, since they're in front of the person.
      const open = new Set(all.filter((component) => component.open === true));
      const rest = all
        .filter((component) => !open.has(component))
        .slice(0, LIMIT - open.size);
      const kept = new Set([...open, ...rest]);
      return [
        ...all.filter((component) => kept.has(component)),
        moreOf(all.length - kept.size),
        ...last,
      ];
    },
    act: (input, callOptions) =>
      askingToo(
        undefined,
        callOptions?.signal,
        () => act(input),
        () => cancelledAct(input),
      ),
    query: (input) => inTurn(() => query(input ?? {})),
    subscribe: (listener) =>
      listenChanges(
        (change, entry, page) => {
          if (change.key === 'open' || page.listed.includes(entry)) {
            listener(change);
          }
        },
        { read: live },
      ),
    tools: agentTools,
  };
  guardedActs.set(agent.act, (steps, guard) =>
    askingToo(undefined, undefined, () => act({ steps }), undefined, guard),
  );
  allowing.set(agent, {
    act: (input, allow, signal) =>
      askingToo(
        allow,
        signal,
        () => act(input),
        () => cancelledAct(input),
      ),
    query: (input, allow, signal) =>
      askingToo(allow, signal, () => query(input ?? {})),
  });
  return agent;
}

/** Each agent's `act` and `query` with a second `allow`, for `registerTools`. */
export const allowing = new WeakMap<
  Agent,
  {
    act(
      input: { steps: AgentStep[] },
      allow: Allow,
      signal?: AbortSignal,
    ): Promise<ActResult>;
    query(
      input: AgentQuery,
      allow: Allow,
      signal?: AbortSignal,
    ): Promise<AgentComponent[] | { error: string }>;
  }
>();
