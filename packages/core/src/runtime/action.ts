/**
 * Action events (change details spec, Action events; owner, 2026-12-08,
 * #362): an event that reports something a person ran, such as Button's
 * `press` or MenuList's `action`, whose callback can make it wait. It is
 * UI SDK's action (`references/ui-sdk/packages/core/src/foundation/kernel/action.ts`)
 * in UniAria's event model.
 *
 * The callback gets `(detail, details)`. A Promise it returns, or passes to
 * `details.waitUntil()` while it runs, is a wait; `ctx.emit()` returns one
 * Promise for all of them, which `createPending` in `dom/` tracks. A
 * Promise that opening a popup returns isn't a wait (`popupResult()`).
 *
 * DOM-free: the details carry the DOM event as `unknown`, as change details
 * do.
 */

import { changeSource } from './change';
import type { ChangeOptions, ChangeSource } from './change';

/**
 * The second argument of an action event's callback. `EventType` is what
 * `event` holds: `unknown` to the DOM-free runtime, `Event` in the React and
 * Vue adapters' props.
 */
export interface ActionDetails<EventType = unknown> {
  /** Who ran it, as a change's source. */
  readonly source: ChangeSource;
  /** The DOM event behind it, when there is one. */
  readonly event?: EventType;
  /**
   * Keeps the action pending until `promise` settles. Only while the event
   * is reported, as `ExtendableEvent.waitUntil()`: a later call throws.
   */
  waitUntil(promise: PromiseLike<unknown>): void;
}

/** The mark a popup's result carries; part of the contract between copies of UniAria. */
const POPUP_RESULT = Symbol.for('@uniaria/popup-result/v1');

/**
 * Marks a Promise that opening a popup returns, which settles when the popup
 * closes (Dialog's `openForResult()`), so a callback that returns it doesn't
 * make its action pending while the popup is open (UI SDK's
 * `popupResult`). Passed to `waitUntil()`, it still waits. Returns the
 * Promise.
 */
export function popupResult<T extends PromiseLike<unknown>>(promise: T): T {
  Object.defineProperty(promise, POPUP_RESULT, { value: true });
  return promise;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/**
 * One action event being reported: its details, and once its callback has
 * returned, what it waits for.
 */
export interface ActionReport {
  readonly details: ActionDetails;
  /**
   * Ends the report: `waitUntil()` throws from now on. `returned` is what
   * the callback returned, a wait when it is a thenable that isn't a
   * popup's result. Returns one Promise for every wait, or `undefined`.
   */
  finish(returned?: unknown): Promise<unknown> | undefined;
}

/** Starts reporting an action event, with the source and event `change` carries. */
export function createActionReport(change?: ChangeOptions): ActionReport {
  const waits: PromiseLike<unknown>[] = [];
  let isReporting = true;
  const details: ActionDetails = {
    source: changeSource(change),
    ...(change?.event === undefined ? {} : { event: change.event }),
    waitUntil(promise) {
      if (!isReporting) {
        throw new Error(
          '[uniaria] waitUntil() was called after the action event was reported. Call it while the callback or listener runs.',
        );
      }
      if (isThenable(promise)) waits.push(promise);
    },
  };
  return {
    details,
    finish(returned) {
      isReporting = false;
      if (
        isThenable(returned) &&
        (returned as unknown as Record<symbol, unknown>)[POPUP_RESULT] !== true
      ) {
        waits.push(returned);
      }
      if (waits.length === 0) return undefined;
      // Settled once every wait has, so a wait that rejects early doesn't
      // end pending while the others still run; then rejects with the
      // first reason, so a failure is still reported.
      return Promise.allSettled(waits).then((results) => {
        const failure = results.find((result) => result.status === 'rejected');
        if (failure) throw failure.reason;
        return results.map((result) =>
          result.status === 'fulfilled' ? result.value : undefined,
        );
      });
    },
  };
}
