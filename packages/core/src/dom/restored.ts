/**
 * What the browser puts back in a native control after Back, when that comes
 * after the component started (#583).
 *
 * Chromium loads a page that isn't in the back/forward cache again, and
 * restores the values of its form controls a few milliseconds after
 * `DOMContentLoaded`, with no `input` or `change` event. A module script has
 * started the page's components by then. The form would send a value that the
 * component neither shows nor holds, and the component's next write would
 * erase it.
 *
 * So a component that starts before that reads its control once more, two
 * nested timeouts after `DOMContentLoaded`: one, or a frame, is too early
 * (measured, #585). It takes what it finds as it did when it started
 * (`edited.ts`, #518). Only a page that somebody came back to has anything to
 * restore, so in any other nothing listens and nothing waits.
 *
 * Between the two, a hover, focus or a render makes a component write its old
 * value over what came back. So the first of them to write has all controls
 * noted before: one radio's write unchecks another. A watcher does it, since
 * watchers run before the binder.
 *
 * What the browser puts back and what a person changed before the components
 * started are asked for one field after another (`askInTurn()`), all in one
 * task (#595): fields of one React state object would each write over the last
 * one's change, and a field that waited longer would show its old value to a
 * person who acts on it.
 */

import type { InteractionContext } from './types';
import { elementEffect, partElement } from './types';

export interface RestoredOptions<Held> {
  /** What the native control holds: plain data, compared as JSON. */
  held(): Held;
  /**
   * What the component writes to it, as plain data too: a change after
   * `DOMContentLoaded` wins over what the control held.
   */
  value(): unknown;
  /** Whether the page's code holds the value, and not a UniAria form. */
  hasOwner(): boolean;
  /** Takes what the control held as the person's change, with no event. */
  take(held: Held): void;
  /** Writes the component's value to the control again. */
  write(): void;
  /** Whether a person's `input` or `change` there is one of this value. */
  owns?(control: Element): boolean;
}

interface Follower {
  /** Remembers what the control and the component hold now. */
  note(): void;
  /** Notes what came back, before a component writes. */
  see(): void;
  /** Asks for what came back, unless its control is among the `touched`. */
  read(touched: readonly Element[]): void;
}

/** A window's state: shared by copies of UniAria. */
interface Shared {
  /** The controls to read; none is added once they have been read. */
  followers?: Set<Follower> | null;
  /** Whether the controls were noted in this run of the page's code. */
  isSeen?: boolean;
  /**
   * The controls a person changed, told by their events. Only between the end
   * of parsing, when the values can be back, and the read.
   */
  touched?: Element[] | null;
  /** The fields whose turn hasn't come: each asks its owner. */
  readonly line: (() => void)[];
  /** While they ask: a callback can start another page's fields. */
  isAsking?: boolean;
  /** While what the browser put back is being taken. */
  isRestoring?: boolean;
}

/**
 * How many microtasks an owner has to answer. React and Vue render in the
 * first one (measured, #595); one that refuses never answers.
 */
const ANSWERS = 10;

const KEY = Symbol.for('@uniaria/restored');
type Holder = Window & { [KEY]?: Shared };

const sharedOf = (view: Window): Shared =>
  ((view as Holder)[KEY] ??= { line: [] });

/** Runs one field's part: a consumer's error leaves the others alone. */
function attempt<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch (error) {
    setTimeout(() => {
      throw error;
    });
    return undefined;
  }
}

const CHANGES = ['input', 'change'];

/**
 * Runs `ask` as the listener of a `change`: React renders what a person
 * changed in a microtask, and anything else in a task of its own. Nobody else
 * hears it: the element is in no document.
 */
function asPerson(document: Document, ask: () => void): void {
  const target = document.createElement('i');
  target.addEventListener('change', ask, { once: true });
  target.dispatchEvent(new Event('change'));
}

/** Lets the fields in line ask, each once the one before has its answer. */
function runLine(view: Window): void {
  const shared = sharedOf(view);
  if (shared.isAsking) return;
  shared.isAsking = true;
  const next = () => {
    const ask = shared.line.shift();
    if (!ask) {
      shared.isAsking = false;
      return;
    }
    asPerson(view.document, ask);
    let left = ANSWERS;
    const wait = () => (left-- > 0 ? queueMicrotask(wait) : next());
    wait();
  };
  // Not at once: a custom element can start before its owner is defined, in
  // the same task, and would ask as if it had none.
  queueMicrotask(next);
}

/** How the window's page was loaded. A window without a layout (jsdom) can't tell. */
const navigationOf = (view: Window) =>
  view.performance?.getEntriesByType?.('navigation')[0] as
    PerformanceNavigationTiming | undefined;

/** The window's followers, while the browser may still restore its values. */
function followersOf(view: Window): Set<Follower> | null {
  const shared = sharedOf(view);
  if (shared.followers !== undefined) return shared.followers;
  shared.followers = null;
  const navigation = navigationOf(view);
  if (navigation?.type !== 'back_forward' || navigation.loadEventEnd > 0) {
    return null;
  }
  const followers = (shared.followers = new Set<Follower>());
  // An event tells a person's change from one the page's own code made.
  const onTouch = (event: Event) => {
    shared.touched?.push(event.composedPath()[0] as Element);
  };
  const read = () => {
    if (!shared.followers) return;
    // All of them before the first one asks: one field's change makes its
    // form write the others again, over what the browser had put back.
    for (const each of followers) attempt(() => each.see());
    shared.followers = null;
    view.removeEventListener('pageshow', read);
    for (const type of CHANGES) view.removeEventListener(type, onTouch, true);
    const touched = shared.touched ?? [];
    shared.touched = null;
    for (const each of followers) attempt(() => each.read(touched));
  };
  view.addEventListener('pageshow', read);
  const onParsed = () => {
    shared.touched = [];
    for (const type of CHANGES) view.addEventListener(type, onTouch, true);
    setTimeout(() => setTimeout(read));
  };
  // A module script runs while the page is `interactive`, before the event.
  const { readyState } = view.document;
  if (
    readyState === 'loading' ||
    (readyState === 'interactive' &&
      navigation.domContentLoadedEventStart === 0)
  ) {
    // On the window, after the page's own listeners on the document.
    view.addEventListener(
      'DOMContentLoaded',
      () => {
        for (const each of followers) attempt(() => each.note());
        onParsed();
      },
      { once: true },
    );
  } else onParsed();
  return followers;
}

/** Notes all controls once per run of the page's code, before it writes. */
function seeAll(shared: Shared): void {
  if (!shared.touched || !shared.followers || shared.isSeen) return;
  shared.isSeen = true;
  // The browser puts its values back in a task of its own.
  queueMicrotask(() => {
    shared.isSeen = false;
  });
  for (const each of shared.followers) attempt(() => each.see());
}

/**
 * Notes what came back, for a component about to write something that changes
 * another's control: a radio that joins a group checked unchecks the others.
 */
export function seeRestored(control: Element): void {
  const view = control.ownerDocument.defaultView;
  const shared = (view as Holder | null)?.[KEY];
  if (shared) seeAll(shared);
}

/**
 * Whether nobody has typed in the page yet. Not told by the activation where the
 * browser counts events: a page of the same origin that a person used hands its
 * activation on, as with a Back link of the page's own. `eventCounts` is in
 * Chrome 85, Firefox 89 and Safari 26.2; the activation stands in for it until
 * that Safari is widely available. Where neither tells, somebody may have typed.
 */
function isUntyped(view: Window): boolean {
  const counts = view.performance.eventCounts as
    ReadonlyMap<string, number> | undefined;
  if (counts?.has('input')) return counts.get('input') === 0;
  return view.navigator.userActivation?.hasBeenActive === false;
}

/**
 * Whether text that a control holds as its component starts is what the browser
 * put back: the page was loaded by Back, and its values are still on their way,
 * or nobody has typed in it yet. The second is for scripts that start once
 * the page has loaded, as React's do.
 */
export function isPutBack(control: Element): boolean {
  const view = control.ownerDocument.defaultView;
  return (
    view !== null &&
    navigationOf(view)?.type === 'back_forward' &&
    (followersOf(view) !== null || isUntyped(view))
  );
}

/**
 * Whether what the browser put back is being taken now: a form announces no
 * error it finds then, since several fields can have one.
 */
export const isSettlingRestored = (view: Window | null | undefined): boolean =>
  (view as Holder | null | undefined)?.[KEY]?.isRestoring ?? false;

/**
 * Asks for a change of what `control` holds. Where the page's code holds the
 * value, in the field's turn; else at once. `onDone` runs once an owner had the
 * time to answer.
 */
export type AskInTurn = (
  control: HTMLElement,
  ask: () => void,
  onDone?: () => void,
) => void;

let isEarly = false;
/** Runs `run` as the part of a component that takes such a change. */
export function runEarly(run: () => void): void {
  const before = isEarly;
  isEarly = true;
  try {
    run();
  } finally {
    isEarly = before;
  }
}
/** Whether what happens now is a change from before the component started. */
export const isTakenEarly = (): boolean => isEarly;

const rawOf = (control: HTMLElement): string => {
  const { value, checked, selectedIndex } = control as HTMLInputElement &
    HTMLSelectElement;
  return [value, checked, selectedIndex].join();
};

/**
 * Follows the control `element()` returns until the browser has put its
 * values back. What it holds then, when the component didn't write it, is the
 * person's: the component takes it, unless its own value changed meanwhile.
 *
 * Returns `askInTurn()`, for what the component finds in its control as it
 * starts.
 */
export function followRestored<Held>(
  ctx: InteractionContext,
  element: () => HTMLElement | null,
  {
    held,
    value,
    hasOwner,
    take,
    write,
    owns = (changed) =>
      changed === element() ||
      (partElement(ctx, 'root')?.contains(changed) ?? false),
  }: RestoredOptions<Held>,
): AskInTurn {
  let isGone = false;
  /** What the control itself held as its component stopped. */
  let left: string | undefined;
  /** What it was about to ask as it stopped: it may start again. */
  const missed: (() => unknown)[] = [];
  ctx.effect(() => {
    isGone = false;
    // A reset or the page's code changed it while it was away: that's newer.
    // Read before the binder writes.
    if (seen && noted && rawOf(noted) !== left) seen = undefined;
    for (const ask of missed.splice(0)) ask();
    return () => {
      isGone = true;
    };
  });
  const askInTurn: AskInTurn = (control, ask, onDone) => {
    const view = control.ownerDocument.defaultView;
    const at = element();
    if (!view || !hasOwner()) {
      attempt(() => runEarly(() => ctx.batch(ask)));
      onDone?.();
      return;
    }
    const { line } = sharedOf(view);
    line.push(() => {
      if (!isGone) runEarly(() => ctx.batch(ask));
      // A boundary that suspends again keeps its elements.
      else
        missed.push(() => element() === at && askInTurn(control, ask, onDone));
    });
    // After the time for the answer, which may have stopped the instance.
    if (onDone) line.push(() => ctx.batch(onDone));
    runLine(view);
  };

  let following: Shared | undefined;
  // Its value never changes: reading it comes before the binder writes.
  ctx.watch(
    () => {
      if (following) seeAll(following);
    },
    () => undefined,
  );
  // Kept while it stops and starts on the same control, as React's StrictMode
  // does right after hydration.
  let noted: HTMLElement | undefined;
  let written: string | undefined;
  let before: string | undefined;
  /** What came back, before the component wrote over it. */
  let seen: { readonly held: Held } | undefined;
  elementEffect(ctx, element, (control) => {
    const view = control.ownerDocument.defaultView;
    const followers = view && followersOf(view);
    // Out of the page while the others were read, and back with what it held.
    const wasAway = !followers && seen !== undefined && noted === control;
    if (!view || (!followers && !wasAway)) return;
    const shared = sharedOf(view);
    if (noted !== control) written = seen = undefined;
    noted = control;
    const follower: Follower = {
      note() {
        if (seen) return;
        written = JSON.stringify(held());
        before = JSON.stringify(value());
      },
      see() {
        if (seen || written === undefined) return;
        const now = held();
        if (JSON.stringify(now) !== written) seen = { held: now };
      },
      read(touched) {
        following = undefined;
        if (!seen) return;
        const now = seen.held;
        seen = undefined;
        if (JSON.stringify(value()) !== before || touched.some(owns)) {
          ctx.batch(write);
          return;
        }
        askInTurn(control, () => {
          shared.isRestoring = true;
          try {
            take(now);
          } finally {
            shared.isRestoring = false;
          }
        });
      },
    };
    if (!followers) {
      // Once React and its form have given this start their values: one that
      // is newer than what came back stays.
      queueMicrotask(() => {
        if (!isGone) attempt(() => follower.read([]));
      });
      return;
    }
    // Once the binder has written the value.
    ctx.afterFlush(() => attempt(follower.note));
    // And once its form, which starts later in React, holds the value too.
    queueMicrotask(() => {
      if (following) attempt(follower.note);
    });
    followers.add(follower);
    following = shared;
    return () => {
      seeAll(shared);
      // A person's change after it came back is newer too.
      if (shared.touched?.some(owns)) seen = undefined;
      if (seen) left = rawOf(control);
      following = undefined;
      followers.delete(follower);
    };
  });

  return askInTurn;
}
