/**
 * Pending actions (interaction layer, Pending actions; owner, 2026-12-08,
 * #362, decision D1): what an action event waits for, per key (Menu's
 * items) or for the whole component (Button), from UI SDK's pending
 * actions (`references/ui-sdk/packages/core/src/foundation/kernel/action.ts`).
 *
 * - `track(wait, key)` takes what an action event's `ctx.emit()` returned
 *   and keeps the key pending until it settles. It resolves with whether
 *   the wait resolved, so a component acts on success only (Menu closes).
 * - A rejection ends pending too. It is handled here, so it never surfaces
 *   as an unhandled rejection, and development warns with the reason. No
 *   error state is kept: the handler holds the Promise.
 * - `isPending` (the consumer's prop) keeps the whole component pending
 *   while true, besides any wait.
 * - Once anything has been pending for a second, the live announcer says
 *   `announcement` ("Loading" by default) politely, once, since screen
 *   readers don't read a change to `aria-busy`. Settling first, or the
 *   instance stopping, cancels it; nothing is said on settle; `''` says
 *   nothing (UI SDK).
 *
 * Components refuse what is pending themselves (`isPending(key)`) and write
 * its attributes: `aria-disabled="true"`, `aria-busy="true"`,
 * `data-pending`.
 */

import { announce } from './announcer';
import type { Cell } from '../runtime';
import { warn } from '#dev';
import { partElement } from './types';
import type { InteractionContext } from './types';

/** How long something is pending before it is announced, in ms. */
const ANNOUNCE_DELAY = 1000;

/** The key of the whole component, for `track()` without one. */
const WHOLE = Symbol('whole');

type Key = string | typeof WHOLE;

/** Shared, so a reader sees no change until there is one. */
const NONE: readonly never[] = [];

export interface PendingOptions {
  /** The part whose document the announcement goes to: the root. */
  readonly part: string;
  /** What screen readers hear once pending for a second; `''` says nothing. */
  readonly announcement?: () => string;
  /** The consumer's `isPending`: the whole component is pending while true. */
  readonly isPending?: () => boolean;
}

export interface Pending {
  /**
   * Whether the item `key` is pending, or without a key the whole
   * component: a wait tracked without a key, or the `isPending` option.
   */
  isPending(key?: string): boolean;
  /** The keys pending now, in the order they started; the same array until they change. */
  keys(): readonly string[];
  /** Whether anything is pending. */
  isAnyPending(): boolean;
  /**
   * Keeps `key` (the whole component without one) pending until `wait`
   * settles, and resolves with whether it resolved; `undefined` without a
   * wait.
   */
  track(
    wait: PromiseLike<unknown> | undefined,
    key?: string,
  ): Promise<boolean> | undefined;
}

interface Entry {
  readonly key: Key;
}

export function createPending(
  ctx: InteractionContext,
  options: PendingOptions,
): Pending {
  // Made with the first wait, which most components never have (#457).
  /** One entry per wait, in the order they started. */
  let entries: Cell<readonly Entry[]> | undefined;
  let keys: Cell<readonly string[]> | undefined;

  const update = (next: readonly Entry[]) => {
    (entries ??= ctx.state(NONE)).set(next);
    const pendingKeys: string[] = [];
    for (const entry of next) {
      if (typeof entry.key === 'string' && !pendingKeys.includes(entry.key)) {
        pendingKeys.push(entry.key);
      }
    }
    const current = keys?.get() ?? NONE;
    if (
      pendingKeys.length !== current.length ||
      pendingKeys.some((key, index) => key !== current[index])
    ) {
      (keys ??= ctx.state(NONE)).set(pendingKeys);
    }
  };

  const isPending = (key?: string): boolean => {
    const wanted: Key = key ?? WHOLE;
    if (entries?.get().some((entry) => entry.key === wanted)) return true;
    return key === undefined && options.isPending?.() === true;
  };
  const isAnyPending = () =>
    (entries !== undefined && entries.get().length > 0) ||
    options.isPending?.() === true;

  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Announces it once it has been pending long enough. */
  const follow = (isNow: boolean) => {
    clearTimeout(timer);
    timer = isNow
      ? setTimeout(() => {
          const text = options.announcement?.() ?? 'Loading';
          const element = partElement(ctx, options.part);
          if (!text || !element) return;
          announce(text, {
            politeness: 'polite',
            document: element.ownerDocument,
          });
        }, ANNOUNCE_DELAY)
      : undefined;
  };
  ctx.watch(isAnyPending, follow);
  ctx.effect(() => {
    if (isAnyPending()) follow(true);
    return () => follow(false);
  });

  return {
    isPending,
    keys: () => keys?.get() ?? NONE,
    isAnyPending,
    track(wait, key) {
      if (!wait) return undefined;
      const entry: Entry = { key: key ?? WHOLE };
      ctx.batch(() => update([...(entries?.get() ?? NONE), entry]));
      const settle = (isResolved: boolean) => {
        ctx.batch(() =>
          update(entries!.get().filter((each) => each !== entry)),
        );
        return isResolved;
      };
      return Promise.resolve(wait).then(
        () => settle(true),
        (reason: unknown) => {
          warn(
            `an action's Promise rejected, so it is no longer pending: ${
              reason instanceof Error ? reason.message : String(reason)
            }. Show the error from the handler that returned it.`,
          );
          return settle(false);
        },
      );
    },
  };
}
